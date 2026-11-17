/** 后台流程模拟：版本操作、扫描、光影下载、游戏启动 + 覆盖层会话、静默内存清理。
 *  全部通过事件总线向前端推送，节奏与真实后端一致（started → progress… → completed）。 */
import { delay, emit } from "./bus";
import {
  activeVersionId, appendLog, game, gameVersions, luaMods, memory, memoryUsedPercent,
  modPacks, modVersionDeleted, modVersionExtra, modVersionPatches, pendingChanges,
  recordStartup, setActiveVersionId, settings, shaderpackFiles,
  viewpointShots, workshopBackgroundPool, customBackgrounds, buildModVersionRecords,
  buildModVersionTargets,
} from "./state";
import type { VersionRecord } from "../../src/versioning";
import type { BackgroundEntry, ScannedJarMod } from "../../src/app/types";

let nextOperationId = 1;
let cancelRequested = false;
export function requestOperationCancel(): void {
  cancelRequested = true;
}
export function operationRunning(): boolean {
  return runningOperation;
}
let runningOperation = false;

const GAME_FILE_COUNT = 18510;
const GAME_TOTAL_BYTES = 12_645_000_000;

type ProgressFields = {
  operationId: number;
  operation: string;
  status: string;
  phase: string;
  processedFiles: number;
  totalFiles: number;
  processedBytes: number;
  totalBytes: number;
  currentPath: string | null;
  message: string | null;
  error: string | null;
  step?: number;
  steps?: number;
};

function samplePaths(): string[] {
  return [
    "zombie/network/GameClient.class", "media/lua/shared/Translate/CN/Items_CN.txt",
    "media/textures/World/barn_01.png", "media/scripts/vehicles.txt",
    "zombie/iso/IsoWorld.class", "media/sound/ambient/rain_02.ogg",
    "mods/CraftHelper/42.20/media/lua/client/CraftHelper.lua",
  ];
}

/** 跑一个阶段：按 ticks 推进进度，支持取消。返回 false = 被取消。 */
async function runPhase(
  channel: string,
  base: ProgressFields,
  phase: string,
  ticks: number,
  extra: Record<string, unknown> = {},
): Promise<boolean> {
  const paths = samplePaths();
  for (let tick = 1; tick <= ticks; tick += 1) {
    if (cancelRequested) return false;
    const fraction = tick / ticks;
    emit(channel, {
      ...base,
      ...extra,
      status: "progress",
      phase,
      processedFiles: Math.round(base.totalFiles * fraction),
      processedBytes: Math.round(base.totalBytes * fraction),
      currentPath: paths[tick % paths.length],
    });
    await delay(140 + Math.random() * 120);
  }
  return true;
}

function finish(channel: string, base: ProgressFields, message: string, extra: Record<string, unknown> = {}): void {
  emit(channel, { ...base, ...extra, status: "completed", phase: "done", processedFiles: base.totalFiles, processedBytes: base.totalBytes, currentPath: null, message, error: null });
}

function fail(channel: string, base: ProgressFields, error: string, extra: Record<string, unknown> = {}): void {
  emit(channel, { ...base, ...extra, status: "error", phase: "error", message: null, error });
}

function newVersionRecord(label: string | null, baseType: "full" | "delta", parentId: string | null): VersionRecord {
  const stamp = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const id = `${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}`;
  const record: VersionRecord = {
    id,
    parentId,
    steamBuildId: "19412230",
    branch: "public",
    baseType,
    createdAt: Math.floor(Date.now() / 1000),
    rootHash: `sha256:${id.replace(/-/g, "")}a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90`,
    metadataHash: `sha256:meta-${id}`,
    fileCount: GAME_FILE_COUNT + Math.floor(Math.random() * 40),
    totalBytes: GAME_TOTAL_BYTES + Math.floor(Math.random() * 20_000_000),
    label: label?.trim() || (baseType === "full" ? `完整备份 ${id}` : `保存变化 ${id}`),
    changeLog: baseType === "delta" ? {
      from: parentId ?? "", to: id, fromBuildId: "19412230", toBuildId: "19412230",
      added: [{ path: "mods/MyLocalMod/42.20/media/lua/shared/NewFeature.lua", size: 4210, sha256: "sha256:new", delta: "+4.1 KB" }],
      removed: [],
      modified: [{ path: "media/scripts/items.txt", oldSize: 300_000, newSize: 301_204, oldSha256: "sha256:old", newSha256: "sha256:new2", delta: "+1.2 KB" }],
    } : null,
    modVersions: settings.versionIncludeMods
      ? luaMods.filter((mod) => mod.enabled && mod.workshopId).slice(0, 5).map((mod) => ({
          key: `workshop-${mod.workshopId}-${mod.id}`, modId: mod.id, name: mod.name,
          source: "workshop", workshopId: mod.workshopId, versionId: `mv-${mod.id}-1`, rootPath: mod.path,
        }))
      : [],
  };
  return record;
}

/** 游戏版本操作入口。返回 operationId；进度走 version-progress 事件。 */
export async function startGameVersionOperation(command: string, args: Record<string, unknown>): Promise<number> {
  if (runningOperation) throw new Error("已有版本操作正在进行。");
  runningOperation = true;
  cancelRequested = false;
  const operationId = nextOperationId++;
  const base: ProgressFields = {
    operationId, operation: command, status: "started", phase: "preparing",
    processedFiles: 0, totalFiles: GAME_FILE_COUNT, processedBytes: 0, totalBytes: GAME_TOTAL_BYTES,
    currentPath: null, message: null, error: null,
  };
  emit("version-progress", base);
  void (async () => {
    try {
      await delay(300);
      const includeMods = Boolean(args.includeMods);
      const steps = command === "start_version_snapshot" ? (includeMods ? 3 : 2)
        : command === "start_version_capture" ? (includeMods ? 3 : 2)
        : command === "start_version_restore" ? 3 : 1;
      const stepExtra = (step: number) => ({ step, steps });
      let ok = true;
      switch (command) {
        case "start_version_snapshot": {
          ok = await runPhase("version-progress", base, "hashing", 12, stepExtra(1));
          if (ok) ok = await runPhase("version-progress", base, "copying", 16, stepExtra(2));
          if (ok && includeMods) ok = await runPhase("version-progress", base, "mods", 6, { ...stepExtra(3), totalFiles: 240, totalBytes: 60_000_000 });
          if (ok) {
            const record = newVersionRecord((args.label as string | null) ?? null, "full", null);
            gameVersions.push(record);
            setActiveVersionId(record.id);
            finish("version-progress", base, `已完整保存「${record.label}」。`, stepExtra(steps));
          }
          break;
        }
        case "start_version_capture": {
          ok = await runPhase("version-progress", base, "scanning", 8, stepExtra(1));
          if (ok) ok = await runPhase("version-progress", base, "delta", 10, { ...stepExtra(2), totalFiles: 128, totalBytes: 42_000_000 });
          if (ok && includeMods) ok = await runPhase("version-progress", base, "mods", 5, { ...stepExtra(3), totalFiles: 240, totalBytes: 60_000_000 });
          if (ok) {
            const parentId = activeVersionId ?? gameVersions[0]?.id ?? null;
            const record = newVersionRecord(null, "delta", parentId);
            gameVersions.push(record);
            setActiveVersionId(record.id);
            pendingChanges.added = 0; pendingChanges.removed = 0; pendingChanges.modified = 0;
            finish("version-progress", base, `已保存变化「${record.label}」。`, stepExtra(steps));
          }
          break;
        }
        case "start_version_verify": {
          ok = await runPhase("version-progress", base, "hashing", 14, stepExtra(1));
          if (ok) {
            const matched = activeVersionId;
            const record = gameVersions.find((version) => version.id === matched);
            finish("version-progress", base, "校验完成。", stepExtra(1));
            emit("version-verified", {
              matchedVersionId: matched,
              rootHash: record?.rootHash ?? "sha256:unknown",
              message: matched ? "当前目录与该版本完全一致。" : "当前目录与保存过的版本都不一样。",
            });
          }
          break;
        }
        case "start_version_restore": {
          const versionId = String(args.versionId ?? "");
          ok = await runPhase("version-progress", base, "pzopt", 4, stepExtra(1));
          if (ok) ok = await runPhase("version-progress", base, "restoring", 16, stepExtra(2));
          if (ok) ok = await runPhase("version-progress", base, "cleaning", 5, stepExtra(3));
          if (ok) {
            setActiveVersionId(versionId);
            const record = gameVersions.find((version) => version.id === versionId);
            finish("version-progress", base, `已还原到「${record?.label ?? versionId}」。`, stepExtra(3));
          }
          break;
        }
        case "start_version_rebase": {
          const versionId = String(args.versionId ?? "");
          ok = await runPhase("version-progress", base, "rebase", 12, stepExtra(1));
          if (ok) {
            const record = gameVersions.find((version) => version.id === versionId);
            if (record) { record.baseType = "full"; record.parentId = null; record.changeLog = null; }
            finish("version-progress", base, `已把「${record?.label ?? versionId}」转换为独立完整版本。`, stepExtra(1));
          }
          break;
        }
        case "delete_version":
        case "delete_version_through": {
          const versionId = String(args.versionId ?? "");
          ok = await runPhase("version-progress", base, "rebase", 6, stepExtra(1));
          if (ok) ok = await runPhase("version-progress", base, "deleting", 10, { ...stepExtra(2), totalFiles: 4000, totalBytes: 2_000_000_000 });
          if (ok) {
            const removeIds = new Set<string>([versionId]);
            if (command === "delete_version_through") {
              let grew = true;
              while (grew) {
                grew = false;
                for (const version of gameVersions) {
                  if (version.parentId && removeIds.has(version.parentId) && !removeIds.has(version.id)) {
                    removeIds.add(version.id);
                    grew = true;
                  }
                }
              }
            }
            for (let i = gameVersions.length - 1; i >= 0; i -= 1) {
              if (removeIds.has(gameVersions[i].id)) gameVersions.splice(i, 1);
            }
            if (activeVersionId && removeIds.has(activeVersionId)) setActiveVersionId(null);
            finish("version-progress", base, "版本已删除。", stepExtra(2));
          }
          break;
        }
        default:
          fail("version-progress", base, `未知操作：${command}`);
          runningOperation = false;
          return;
      }
      if (!ok) fail("version-progress", base, "操作已取消。");
    } catch (error) {
      fail("version-progress", base, error instanceof Error ? error.message : String(error));
    } finally {
      runningOperation = false;
      cancelRequested = false;
    }
  })();
  return operationId;
}

/** 模组版本操作（含整合包）。进度走 mod-version-progress。 */
export async function startModVersionOperation(command: string, args: Record<string, unknown>): Promise<number> {
  if (runningOperation) throw new Error("已有版本操作正在进行。");
  runningOperation = true;
  cancelRequested = false;
  const operationId = nextOperationId++;
  const rootPath = (args.rootPath as string | undefined) ?? null;
  const target = rootPath ? buildModVersionTargets().find((entry) => entry.rootPath === rootPath) ?? null : null;
  const extra = { rootKey: target?.key ?? null, rootPath };
  const base: ProgressFields = {
    operationId, operation: command, status: "started", phase: "preparing",
    processedFiles: 0, totalFiles: target ? 120 : 600, processedBytes: 0, totalBytes: target ? 8_000_000 : 120_000_000,
    currentPath: null, message: null, error: null,
  };
  emit("mod-version-progress", { ...base, ...extra });
  void (async () => {
    try {
      await delay(250);
      let ok = true;
      if (command === "start_mod_version_save_all" || command === "start_mod_version_restore_pack") {
        ok = await runPhase("mod-version-progress", base, "mods", 14, { ...extra, step: 1, steps: 1 });
        if (ok) {
          if (command === "start_mod_version_save_all") {
            const stamp = Math.floor(Date.now() / 1000);
            modPacks.push({
              id: `pack-${stamp}`,
              label: ((args.label as string | null) ?? null)?.trim() || `一键保存全部模组 ${new Date().toLocaleString()}`,
              createdAt: stamp,
              kind: "all",
              mods: buildModVersionTargets().filter((entry) => entry.versionCount > 0).slice(0, 6).map((entry) => ({
                key: entry.key, modId: entry.modId, name: entry.name, source: entry.source,
                workshopId: entry.workshopId, versionId: entry.latestVersionId ?? "", rootPath: entry.rootPath,
              })),
            });
          }
          finish("mod-version-progress", base, command === "start_mod_version_save_all" ? "已保存全部模组版本。" : "整合包已还原。", { ...extra, step: 1, steps: 1 });
        }
      } else if (command === "start_mod_version_save_changes") {
        ok = await runPhase("mod-version-progress", base, "delta", 10, { ...extra, step: 1, steps: 1 });
        if (ok) {
          const stamp = Math.floor(Date.now() / 1000);
          modPacks.push({
            id: `pack-${stamp}`, label: `模组变更记录 ${new Date().toLocaleString()}`, createdAt: stamp, kind: "changes",
            mods: buildModVersionTargets().filter((entry) => entry.versionCount > 0).slice(0, 2).map((entry) => ({
              key: entry.key, modId: entry.modId, name: entry.name, source: entry.source,
              workshopId: entry.workshopId, versionId: entry.latestVersionId ?? "", rootPath: entry.rootPath,
            })),
          });
          finish("mod-version-progress", base, "已保存模组变更。", { ...extra, step: 1, steps: 1 });
        }
      } else if (command === "start_mod_version_verify") {
        ok = await runPhase("mod-version-progress", base, "hashing", 8, { ...extra, step: 1, steps: 1 });
        if (ok) finish("mod-version-progress", base, "模组目录校验完成。", { ...extra, step: 1, steps: 1 });
      } else if (command === "delete_mod_version" || command === "delete_mod_version_through") {
        ok = await runPhase("mod-version-progress", base, "deleting", 8, { ...extra, step: 1, steps: 1 });
        if (ok) {
          if (rootPath) {
            const versionId = String(args.versionId ?? "");
            const deleted = modVersionDeleted.get(rootPath) ?? new Set<string>();
            deleted.add(versionId);
            if (command === "delete_mod_version_through") {
              const records = buildModVersionRecords(buildModVersionTargets().find((entry) => entry.rootPath === rootPath)!);
              let grew = true;
              while (grew) {
                grew = false;
                for (const record of records) {
                  if (record.parentId && deleted.has(record.parentId) && !deleted.has(record.id)) {
                    deleted.add(record.id);
                    grew = true;
                  }
                }
              }
            }
            modVersionDeleted.set(rootPath, deleted);
          }
          finish("mod-version-progress", base, "模组版本已删除。", { ...extra, step: 1, steps: 1 });
        }
      } else if (command === "start_mod_version_rebase") {
        ok = await runPhase("mod-version-progress", base, "rebase", 8, { ...extra, step: 1, steps: 1 });
        if (ok) {
          if (rootPath) {
            const versionId = String(args.versionId ?? "");
            const patches = modVersionPatches.get(rootPath) ?? new Map<string, Partial<VersionRecord>>();
            patches.set(versionId, { baseType: "full", parentId: null, changeLog: null });
            modVersionPatches.set(rootPath, patches);
          }
          finish("mod-version-progress", base, "已转换为独立完整版本。", { ...extra, step: 1, steps: 1 });
        }
      } else if (command === "start_mod_version_restore") {
        ok = await runPhase("mod-version-progress", base, "restoring", 10, { ...extra, step: 1, steps: 1 });
        if (ok) finish("mod-version-progress", base, "模组版本已还原。", { ...extra, step: 1, steps: 1 });
      } else {
        // snapshot / capture
        const isSnapshot = command === "start_mod_version_snapshot";
        ok = await runPhase("mod-version-progress", base, "hashing", 6, { ...extra, step: 1, steps: 2 });
        if (ok) ok = await runPhase("mod-version-progress", base, isSnapshot ? "copying" : "delta", 8, { ...extra, step: 2, steps: 2 });
        if (ok) {
          if (target) {
            const list = modVersionExtra.get(target.rootPath) ?? [];
            const index = target.versionCount + 1;
            const stamp = Math.floor(Date.now() / 1000);
            list.push({
              id: `mv-${target.modId}-${index}`,
              parentId: isSnapshot ? null : target.latestVersionId,
              steamBuildId: null,
              branch: "public",
              baseType: isSnapshot ? "full" : "delta",
              createdAt: stamp,
              rootHash: `sha256:${target.modId}-${index}-${stamp}`,
              metadataHash: `sha256:meta-${target.modId}-${index}-${stamp}`,
              fileCount: 30 + index * 4,
              totalBytes: 1_500_000 + index * 200_000,
              label: `${target.name} 版本 ${index}`,
              changeLog: isSnapshot ? null : {
                from: target.latestVersionId ?? "", to: `mv-${target.modId}-${index}`, fromBuildId: null, toBuildId: null,
                added: [], removed: [],
                modified: [{ path: "media/lua/shared/Main.lua", oldSize: 20_480, newSize: 21_504, oldSha256: "sha256:old", newSha256: "sha256:new", delta: "+1.0 KB" }],
              },
            });
            modVersionExtra.set(target.rootPath, list);
          }
          finish("mod-version-progress", base, isSnapshot ? "已完整保存模组版本。" : "已保存模组变化。", { ...extra, step: 2, steps: 2 });
        }
      }
      if (!ok) fail("mod-version-progress", base, "操作已取消。", extra);
    } catch (error) {
      fail("mod-version-progress", base, error instanceof Error ? error.message : String(error), extra);
    } finally {
      runningOperation = false;
      cancelRequested = false;
    }
  })();
  return operationId;
}

/* ---------- 扫描 ---------- */

let nextScanId = 1;

export function startJarScan(jarModsList: ScannedJarMod[]): number {
  const scanId = nextScanId++;
  void (async () => {
    emit("jar-mod-scan-update", { scanId, status: "started", scanned: 0, total: jarModsList.length, item: null, error: null });
    await delay(400);
    for (let i = 0; i < jarModsList.length; i += 1) {
      await delay(220 + Math.random() * 260);
      emit("jar-mod-scan-update", { scanId, status: "item", scanned: i + 1, total: jarModsList.length, item: jarModsList[i], error: null });
    }
    await delay(200);
    emit("jar-mod-scan-update", { scanId, status: "completed", scanned: jarModsList.length, total: jarModsList.length, item: null, error: null });
  })();
  return scanId;
}

export function startWorkshopBackgroundScan(): number {
  const scanId = nextScanId++;
  void (async () => {
    const items: BackgroundEntry[] = workshopBackgroundPool.filter(
      (entry) => !customBackgrounds.some((existing) => existing.id === entry.id),
    );
    emit("workshop-background-scan-update", { scanId, status: "started", scanned: 0, total: items.length, item: null, error: null });
    await delay(600);
    for (let i = 0; i < items.length; i += 1) {
      await delay(500 + Math.random() * 500);
      customBackgrounds.push(items[i]);
      emit("workshop-background-scan-update", { scanId, status: "item", scanned: i + 1, total: items.length, item: items[i], error: null });
    }
    await delay(200);
    emit("workshop-background-scan-update", { scanId, status: "completed", scanned: items.length, total: items.length, item: null, error: null });
  })();
  return scanId;
}

/* ---------- 光影下载 ---------- */

export async function downloadShaderFile(args: { downloadId: string; url: string; fileName: string; directory: string; threads: number }): Promise<string> {
  const totalBytes = 2_000_000 + Math.floor(Math.random() * 40_000_000);
  let downloaded = 0;
  emit("shader-download-progress", { downloadId: args.downloadId, fileName: args.fileName, downloadedBytes: 0, totalBytes });
  while (downloaded < totalBytes) {
    await delay(180);
    downloaded = Math.min(totalBytes, downloaded + Math.floor(totalBytes * (0.05 + Math.random() * 0.12)));
    emit("shader-download-progress", { downloadId: args.downloadId, fileName: args.fileName, downloadedBytes: downloaded, totalBytes });
  }
  const savedPath = `${args.directory || "C:\\Users\\Demo\\Zomboid\\Shaderpacks"}\\${args.fileName}`;
  if (!shaderpackFiles.files.some((file) => file.name === args.fileName)) {
    shaderpackFiles.files.push({ name: args.fileName, sizeBytes: totalBytes, modifiedAt: Math.floor(Date.now() / 1000) });
  }
  appendLog("info", `光影下载完成：${savedPath}`);
  return savedPath;
}

/* ---------- 游戏启动 + 覆盖层会话 ---------- */

const ZB_PHASES = [
  "扫描模组列表", "读取 Java 模组清单", "读取模组审批记录", "校验模组来源",
  "校验模组签名", "等待模组审批", "注入游戏类", "转换游戏类", "注册 Lua 接口", "初始化完成回调",
];

export function launchGame(launchSource: string | null): string {
  game.crashPlanned = Math.random() < 0.25;
  window.setTimeout(() => {
    game.running = true;
    game.pid = 24680;
    game.processName = "ProjectZomboid64.exe";
  }, 1200);
  appendLog("info", launchSource === "files" ? "从游戏文件启动（离线模式）。" : "已发送 Steam 启动请求。");
  return launchSource === "files" ? "已清理 3 个离线工坊映射。" : "已发送 Steam 启动请求。";
}

export function startOverlaySession(): string {
  if (game.sessionActive) return "覆盖层监听已在运行。";
  game.sessionActive = true;
  const startedAt = Date.now();
  const pid = 24680;
  const processName = "ProjectZomboid64.exe";
  const session = (phase: string, message: string, extra: Record<string, unknown> = {}) => {
    emit("overlay-session", {
      phase, message, pid: phase === "waitingProcess" ? null : pid,
      processName: phase === "waitingProcess" ? null : processName,
      zbLines: 0, elapsedMs: Date.now() - startedAt, ...extra,
    });
  };
  void (async () => {
    session("waitingProcess", "等待游戏进程…");
    await delay(1500);
    session("waitingWindow", `已找到 ${processName}（PID ${pid}），等待游戏窗口出现…`);
    await delay(1700);
    game.windowReady = true;
    session("injecting", "游戏窗口已出现，正在注入覆盖层 DLL…");
    await delay(600);
    session("loading", "覆盖层已开启，正在读取 [ZB] 加载进度…");
    await delay(400);
    session("loading", "覆盖层已画出第一帧（红色已可见），继续读取 [ZB] 进度…", { processName: null });
    let zbLines = 0;
    const crashAt = 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < ZB_PHASES.length; i += 1) {
      if (!game.running) break;
      await delay(650 + Math.random() * 350);
      zbLines += 3 + Math.floor(Math.random() * 14);
      emit("overlay-zb-progress", {
        zbLines, phase: ZB_PHASES[i],
        lastLine: `[ZB] ${ZB_PHASES[i]}… (${zbLines} lines)`,
        elapsedMs: Date.now() - startedAt,
      });
      if (game.crashPlanned && i === crashAt) {
        game.running = false;
        game.windowReady = false;
        game.pid = null;
        game.processName = null;
        game.sessionActive = false;
        session("finished", "游戏进程已退出。 诊断：java.lang.NoClassDefFoundError: zombie/network/GameClient（游戏缺少类 zombie.network.GameClient，常见于模组与当前游戏版本不匹配）", {
          stopReason: "javaCrash", exitCode: 1, zbLines, processName: null,
        });
        appendLog("error", "游戏崩溃：java.lang.NoClassDefFoundError: zombie/network/GameClient");
        return;
      }
    }
    if (!game.running) {
      game.sessionActive = false;
      return;
    }
    await delay(800);
    const elapsed = Date.now() - startedAt;
    session("finished", `检测到主菜单标记（MainMenu），覆盖结束。 [ZB] 共 ${zbLines} 条`, { zbLines });
    recordStartup(elapsed);
    emit("startup-timing", { lastMs: elapsed, previousMs: null });
    if (Math.random() < 0.15) {
      emit("overlay-reject-warning", ["ImmersiveMedicine", "TidyUp"]);
    }
    game.sessionActive = false;
    appendLog("info", `启动完成，用时 ${(elapsed / 1000).toFixed(1)}s`);
  })();
  return "已开始监听：游戏窗口出现后会自动注入覆盖层。";
}

export function stopGame(): string {
  if (!game.running) throw new Error("没有找到正在运行的游戏进程。");
  const name = game.processName ?? "ProjectZomboid64.exe";
  const pid = game.pid ?? 0;
  game.running = false;
  game.windowReady = false;
  game.pid = null;
  game.processName = null;
  game.sessionActive = false;
  emit("overlay-session", {
    phase: "game-exited", message: "游戏进程已退出。", pid: null, processName: null,
    zbLines: 0, elapsedMs: 0, stopReason: "launcherStop", exitCode: 0,
  });
  appendLog("info", `已强制结束 ${name}（PID ${pid}）`);
  return `已强制结束 ${name}（PID ${pid}）`;
}

/* ---------- 静默内存清理 ---------- */

export function startMemoryLoops(): void {
  // 内存占用缓慢爬升 + 随机波动，让「静默清理」有机会触发。
  window.setInterval(() => {
    const drift = Math.round((Math.random() - 0.42) * 260);
    memory.availableMb = Math.min(memory.totalMb - 512, Math.max(1024, memory.availableMb - drift));
  }, 6000);
  window.setInterval(() => {
    if (!settings.silentMemoryCleanup) return;
    const used = memoryUsedPercent();
    if (used < settings.silentMemoryCleanupThreshold) return;
    const freed = 700 + Math.floor(Math.random() * 1600);
    const before = used;
    memory.availableMb = Math.min(memory.totalMb - 512, memory.availableMb + freed);
    emit("memory-cleaned", {
      trimmed: 24 + Math.floor(Math.random() * 30), skipped: 3, failed: 0, freedMb: freed,
      usedPercentBefore: before, usedPercentAfter: memoryUsedPercent(), elapsedMs: 900 + Math.floor(Math.random() * 800),
      aggressive: settings.aggressiveMemoryClean, emptiedWorkingSets: !game.running,
      flushedFileCache: settings.aggressiveMemoryClean, flushedModified: settings.aggressiveMemoryClean,
      purgedStandby: settings.aggressiveMemoryClean, protectedRunning: game.running,
    });
    appendLog("info", `静默内存清理：释放约 ${freed} MB`);
  }, 12_000);
}

/* ---------- 截图目录的随机新增（让「刷新」有变化） ---------- */

export function addRandomShot(): void {
  const stamp = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const name = `pz_${stamp.getFullYear()}-${pad(stamp.getMonth() + 1)}-${pad(stamp.getDate())}_${pad(stamp.getHours())}-${pad(stamp.getMinutes())}-${pad(stamp.getSeconds())}.png`;
  viewpointShots.files.unshift({ name, sizeBytes: 900_000 + Math.floor(Math.random() * 1_400_000), modifiedAt: Math.floor(Date.now() / 1000) });
}