/** 演示后端的可变状态：设置、版本库、媒体列表、内存与游戏进程。
 *  设置 / 任务 / 反馈历史持久化到 localStorage，其余每次会话重置。 */
import type {
  AppSettings,
  BackgroundEntry,
  FeedbackHistoryEntry,
  LuaModEntry,
  ManagedDirectory,
  ModPreset,
  ScannedJarMod,
  ShaderpackOverrideEntry,
  TaskItem,
} from "../../src/app/types";
import type { ModPackRecord, ModVersionTarget, VersionRecord } from "../../src/versioning";
import { buildJarMods, buildLuaMods, GAME_OPTION_ENTRIES, INSTALL_PATH, USER_ZOMBOID, WORKSHOP_PATH, ACCOUNT_NAME, PERSONA_NAME, STEAM_ID } from "./data";
import { buildNews, buildResourceItems, buildWorkshopItems } from "./data-content";
import { hashString } from "./bus";

const STORAGE_KEY = "pzmanager.demo.v1";
const NOW_SEC = Math.floor(Date.now() / 1000);
const DAY = 86400;

export const DEFAULT_VERSION_STORE = "C:\\Users\\Demo\\.pzmanager\\versions";

export function defaultSettings(): AppSettings {
  return {
    developerMode: false,
    steamAccountHidden: false,
    upRecommendHidden: false,
    customDisplayName: null,
    customAvatarPath: null,
    backgroundPath: null,
    wallpaperEffect: { mode: "auto", dayOfYear: null, timeMinutes: null, pinned: false, pinnedAt: null, autoContrast: true },
    shaderDownloadUrl: null,
    shaderDownloadDirectory: null,
    shaderDownloadThreads: null,
    memoryLimitMb: null,
    translationLanguage: "zh-CN",
    translationEngine: "google",
    fontContrast: null,
    blurStrength: null,
    fontFamily: null,
    fontScale: null,
    windowWidth: null,
    windowHeight: null,
    nativeTitlebar: false,
    launchArguments: ["-agentlib:zbNative", "--"],
    overlayBackgroundColor: null,
    modLoaderScheme: "zombieBuddy",
    fastLaunch: false,
    jarModUseDiskStateOnStartup: false,
    silentMemoryCleanup: false,
    silentMemoryCleanupThreshold: 80,
    cleanMemoryOnLaunch: false,
    pauseMusicOnLaunch: true,
    shaderpackOverrideEnabled: false,
    launchFromGameFiles: false,
    customGamePathEnabled: false,
    customGamePath: null,
    aggressiveMemoryClean: false,
    steamRelayMode: "auto",
    steamRelayBase: null,
    steamProxy: null,
    versionStorePath: null,
    versionParallel: true,
    versionIncludeMods: true,
    privacyConsentedVersion: null,
    versionSystemDriveNoticeDismissed: false,
    autoJoinEnabled: false,
    autoJoinTarget: null,
    autoJoinPassword: null,
  };
}

type Persisted = {
  settings: AppSettings;
  tasks: TaskItem[];
  feedback: FeedbackHistoryEntry[];
  launchMusic: unknown;
};

function loadPersisted(): Persisted {
  const fallback: Persisted = {
    settings: defaultSettings(),
    tasks: [],
    feedback: [
      { id: "20261102-213412-a7f3", sentAt: NOW_SEC - 15 * DAY, summary: "覆盖层在双显示器下偶尔闪一下红边" },
    ],
    launchMusic: null,
  };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Persisted>;
    return {
      settings: { ...defaultSettings(), ...(parsed.settings ?? {}) },
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      feedback: Array.isArray(parsed.feedback) ? parsed.feedback : fallback.feedback,
      launchMusic: parsed.launchMusic ?? null,
    };
  } catch {
    return fallback;
  }
}

const persisted = loadPersisted();

export const settings: AppSettings = persisted.settings;
export let launchMusicState: unknown = persisted.launchMusic;
export function setLaunchMusicState(state: unknown): void {
  launchMusicState = state;
  persist();
}

export const savedTasks: TaskItem[] = persisted.tasks;
export const feedbackHistory: FeedbackHistoryEntry[] = persisted.feedback;

export function persist(): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ settings, tasks: savedTasks, feedback: feedbackHistory, launchMusic: launchMusicState }),
    );
  } catch {
    /* 演示环境存储不可用时静默降级为纯内存 */
  }
}

export function resetPersisted(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/* ---------- 模组 ---------- */

export const luaMods: LuaModEntry[] = buildLuaMods();
export const jarMods: ScannedJarMod[] = buildJarMods();
export const modPresets: ModPreset[] = [
  {
    id: "preset-1",
    name: "日常生存",
    luaModIds: luaMods.filter((mod) => mod.enabled).map((mod) => mod.id),
    jarMods: jarMods.map((mod) => ({
      modDir: mod.modRoot,
      modId: mod.id,
      workshopId: mod.workshopId,
      packageName: mod.packageName,
      enabled: mod.decision === true,
    })),
  },
];

/* ---------- 版本库 ---------- */

function hash64(seed: string): string {
  const a = hashString(seed).toString(16).padStart(8, "0");
  const b = hashString(`${seed}-b`).toString(16).padStart(8, "0");
  return `sha256:${a}${b}${a}${b}`;
}

export const versionStorePath = (): string => settings.versionStorePath?.trim() || DEFAULT_VERSION_STORE;

const modVersionRefs = luaMods
  .filter((mod) => mod.enabled && mod.workshopId)
  .slice(0, 5)
  .map((mod) => ({
    key: `workshop-${mod.workshopId}-${mod.id}`,
    modId: mod.id,
    name: mod.name,
    source: "workshop",
    workshopId: mod.workshopId,
    versionId: `mv-${mod.id}-1`,
    rootPath: mod.path,
  }));

export const gameVersions: VersionRecord[] = [
  {
    id: "20261018-101500", parentId: null, steamBuildId: "19234501", branch: "public", baseType: "full",
    createdAt: NOW_SEC - 30 * DAY, rootHash: hash64("v1"), metadataHash: hash64("v1-meta"),
    fileCount: 18432, totalBytes: 12_600_000_000, label: "42.12.0 母版本", changeLog: null,
    modVersions: modVersionRefs,
  },
  {
    id: "20261102-213000", parentId: "20261018-101500", steamBuildId: "19412230", branch: "public", baseType: "delta",
    createdAt: NOW_SEC - 15 * DAY, rootHash: hash64("v2"), metadataHash: hash64("v2-meta"),
    fileCount: 18502, totalBytes: 12_640_000_000, label: "更新 42.13.1",
    changeLog: {
      from: "20261018-101500", to: "20261102-213000", fromBuildId: "19234501", toBuildId: "19412230",
      added: [
        { path: "media/lua/shared/Animals/FeedingTrough.lua", size: 8432, sha256: hash64("a1"), delta: "+8.2 KB" },
        { path: "media/textures/World/barn_01.png", size: 1_204_224, sha256: hash64("a2"), delta: "+1.1 MB" },
      ],
      removed: ["media/lua/client/Debug/OldProfiler.lua"],
      modified: [
        { path: "zombie/network/GameClient.class", oldSize: 214_512, newSize: 216_880, oldSha256: hash64("m1o"), newSha256: hash64("m1n"), delta: "+2.3 KB" },
        { path: "media/scripts/vehicles.txt", oldSize: 402_112, newSize: 405_664, oldSha256: hash64("m2o"), newSha256: hash64("m2n"), delta: "+3.5 KB" },
      ],
    },
    modVersions: modVersionRefs,
  },
  {
    id: "20261110-190200", parentId: "20261018-101500", steamBuildId: "19412230", branch: "public", baseType: "delta",
    createdAt: NOW_SEC - 7 * DAY, rootHash: hash64("v3"), metadataHash: hash64("v3-meta"),
    fileCount: 18510, totalBytes: 12_645_000_000, label: "模组调整后备份",
    changeLog: {
      from: "20261018-101500", to: "20261110-190200", fromBuildId: "19234501", toBuildId: "19412230",
      added: [{ path: "mods/MyLocalMod/42.20/media/lua/shared/MyLocalMod.lua", size: 3204, sha256: hash64("a3"), delta: "+3.1 KB" }],
      removed: [],
      modified: [{ path: "mods/CraftHelper/42.20/media/lua/client/CraftHelper.lua", oldSize: 51_204, newSize: 52_880, oldSha256: hash64("m3o"), newSha256: hash64("m3n"), delta: "+1.6 KB" }],
    },
    modVersions: modVersionRefs,
  },
];

export let activeVersionId: string | null = "20261110-190200";
export function setActiveVersionId(id: string | null): void {
  activeVersionId = id;
}

export const pendingChanges = { added: 3, removed: 1, modified: 12 };

/** 演示会话里新增的模组版本记录（按 rootPath 叠加在基础数据上）。 */
export const modVersionExtra = new Map<string, VersionRecord[]>();
export const modVersionDeleted = new Map<string, Set<string>>();
export const modVersionPatches = new Map<string, Map<string, Partial<VersionRecord>>>();

function applyModVersionPatches(rootPath: string, records: VersionRecord[]): VersionRecord[] {
  const deleted = modVersionDeleted.get(rootPath);
  const patches = modVersionPatches.get(rootPath);
  return records
    .filter((record) => !deleted?.has(record.id))
    .map((record) => (patches?.has(record.id) ? { ...record, ...patches.get(record.id) } : record));
}

export function buildModVersionTargets(): ModVersionTarget[] {
  return luaMods.map((mod) => {
    const key = mod.workshopId ? `workshop-${mod.workshopId}-${mod.id}` : `local-${mod.id}`;
    const baseCount = mod.workshopId ? (hashString(mod.id) % 3) + 1 : 0;
    const extra = modVersionExtra.get(mod.path) ?? [];
    const deleted = modVersionDeleted.get(mod.path);
    let deletedBase = 0;
    let deletedExtra = 0;
    if (deleted) {
      for (let i = 1; i <= baseCount; i += 1) if (deleted.has(`mv-${mod.id}-${i}`)) deletedBase += 1;
      for (const record of extra) if (deleted.has(record.id)) deletedExtra += 1;
    }
    const count = baseCount - deletedBase + extra.length - deletedExtra;
    const visibleExtra = extra.filter((record) => !deleted?.has(record.id));
    const latest = visibleExtra[visibleExtra.length - 1];
    return {
      key,
      rootPath: mod.path,
      name: mod.name,
      modId: mod.id,
      source: mod.source,
      workshopId: mod.workshopId,
      hasStore: count > 0,
      versionCount: count,
      latestVersionId: count > 0 ? latest?.id ?? `mv-${mod.id}-${count}` : null,
      latestLabel: count > 0 ? latest?.label ?? `${mod.name} 版本 ${count}` : null,
      latestCreatedAt: count > 0 ? latest?.createdAt ?? NOW_SEC - (hashString(mod.id) % 20) * DAY : null,
    };
  });
}

export function buildModVersionRecords(target: ModVersionTarget): VersionRecord[] {
  const records: VersionRecord[] = [];
  for (let i = 1; i <= target.versionCount; i += 1) {
    records.push({
      id: `mv-${target.modId}-${i}`,
      parentId: i === 1 ? null : `mv-${target.modId}-1`,
      steamBuildId: null,
      branch: "public",
      baseType: i === 1 ? "full" : "delta",
      createdAt: (target.latestCreatedAt ?? NOW_SEC) - (target.versionCount - i) * 3 * DAY,
      rootHash: hash64(`${target.key}-${i}`),
      metadataHash: hash64(`${target.key}-${i}-meta`),
      fileCount: 24 + i * 6,
      totalBytes: 1_200_000 + i * 350_000,
      label: `${target.name} 版本 ${i}`,
      changeLog: i === 1 ? null : {
        from: `mv-${target.modId}-1`, to: `mv-${target.modId}-${i}`, fromBuildId: null, toBuildId: null,
        added: [], removed: [],
        modified: [{ path: "media/lua/shared/Main.lua", oldSize: 20_480, newSize: 21_504, oldSha256: hash64(`mo-${i}`), newSha256: hash64(`mn-${i}`), delta: "+1.0 KB" }],
      },
    });
  }
  const extra = modVersionExtra.get(target.rootPath) ?? [];
  return applyModVersionPatches(target.rootPath, [...records, ...extra]);
}

export const modPacks: ModPackRecord[] = [
  { id: "pack-1", label: "42.13 开荒整合", createdAt: NOW_SEC - 12 * DAY, kind: "all", mods: modVersionRefs },
  { id: "pack-2", label: "模组变更记录 11/10", createdAt: NOW_SEC - 7 * DAY, kind: "changes", mods: modVersionRefs.slice(0, 2) },
];

/* ---------- 媒体 ---------- */

export const customBackgrounds: BackgroundEntry[] = [
  { id: "custom-1", name: "我的壁纸.jpg", path: "C:\\Users\\Demo\\Pictures\\我的壁纸.jpg", source: "custom", workshopId: null, modName: null },
];

export const workshopBackgroundPool: BackgroundEntry[] = [
  { id: "ws-bg-2710158931", name: "CraftHelper 背景", path: `${WORKSHOP_PATH}\\2710158931\\background.png`, source: "workshop", workshopId: "2710158931", modName: "Craft Helper" },
  { id: "ws-bg-2685168362", name: "BetterSorting 背景", path: `${WORKSHOP_PATH}\\2685168362\\preview.png`, source: "workshop", workshopId: "2685168362", modName: "Better Sorting" },
  { id: "ws-bg-2696083206", name: "RainWash 背景", path: `${WORKSHOP_PATH}\\2696083206\\poster.png`, source: "workshop", workshopId: "2696083206", modName: "Rain Wash" },
];

function shotFiles(prefix: string, count: number): ManagedDirectory["files"] {
  const files: ManagedDirectory["files"] = [];
  for (let i = 0; i < count; i += 1) {
    const day = 16 - i * 2;
    const name = `${prefix}_2026-11-${String(Math.max(1, day)).padStart(2, "0")}_${String(9 + (i % 12)).padStart(2, "0")}-${String((i * 17) % 60).padStart(2, "0")}-0${i % 10}.png`;
    files.push({ name, sizeBytes: 900_000 + ((i * 7919) % 1_400_000), modifiedAt: NOW_SEC - i * 2 * DAY });
  }
  return files;
}

export const viewpointShots: ManagedDirectory = { directory: `${USER_ZOMBOID}\\Screenshots`, files: shotFiles("pz", 8) };
export const steamShots: ManagedDirectory = { directory: `C:\\Program Files (x86)\\Steam\\userdata\\12345678\\760\\remote\\108600\\screenshots`, files: shotFiles("steam", 6) };

export const shaderpackFiles: ManagedDirectory = {
  directory: `${USER_ZOMBOID}\\Shaderpacks`,
  files: [
    { name: "ComplementaryShaders_v4.7.2.zip", sizeBytes: 8_412_160, modifiedAt: NOW_SEC - 20 * DAY },
    { name: "BSL_v8.2.01.zip", sizeBytes: 3_214_336, modifiedAt: NOW_SEC - 45 * DAY },
    { name: "Sildurs Vibrant Shaders v1.31 Extreme.zip", sizeBytes: 1_843_200, modifiedAt: NOW_SEC - 90 * DAY },
  ],
};

export const shaderpackOverrides: ShaderpackOverrideEntry[] = [];

export const gameOptionEntries = GAME_OPTION_ENTRIES.map((entry) => ({ ...entry }));

/* ---------- 内存 / 进程 / 杂项 ---------- */

export const memory = { totalMb: 16384, availableMb: 5230 };
export function memoryUsedPercent(): number {
  return Math.min(99, Math.max(1, Math.round(((memory.totalMb - memory.availableMb) / memory.totalMb) * 100)));
}

export const game = {
  running: false,
  pid: null as number | null,
  processName: null as string | null,
  windowReady: false,
  sessionActive: false,
  crashPlanned: false,
};

export let elevated = false;
export function setElevated(value: boolean): void {
  elevated = value;
}

export let lastStartupMs: number | null = 11_234;
export let previousStartupMs: number | null = 12_876;
export function recordStartup(ms: number): void {
  previousStartupMs = lastStartupMs;
  lastStartupMs = ms;
}

export const logLines: string[] = [
  `[${new Date(Date.now() - 3600_000).toISOString()}] [info] PZ Manager 启动（演示环境）`,
  `[${new Date(Date.now() - 3590_000).toISOString()}] [info] 检测到 Steam 账号：${PERSONA_NAME} (${STEAM_ID})`,
  `[${new Date(Date.now() - 3580_000).toISOString()}] [info] 游戏目录：${INSTALL_PATH}`,
  `[${new Date(Date.now() - 3570_000).toISOString()}] [info] 已加载 ${luaMods.length} 个 Lua 模组，${jarMods.length} 个 Java 模组`,
  `[${new Date(Date.now() - 3560_000).toISOString()}] [info] 覆盖层 DLL 就绪：overlay-dll/target/x86_64-pc-windows-msvc/release/pz_overlay.dll`,
];

export function appendLog(level: string, message: string): void {
  logLines.push(`[${new Date().toISOString()}] [${level}] ${message}`);
  if (logLines.length > 2000) logLines.splice(0, logLines.length - 2000);
}

/* ---------- 内容数据集（构建一次） ---------- */

export const workshopItems = buildWorkshopItems();
export const resourceItems = buildResourceItems();
export const news = buildNews();

export const detection = {
  profile: { steamId: STEAM_ID, accountName: ACCOUNT_NAME, personaName: PERSONA_NAME },
  installPath: INSTALL_PATH,
  steamInstallPath: INSTALL_PATH,
  customGamePath: null as string | null,
  customGamePathEnabled: false,
  workshopPath: WORKSHOP_PATH,
  zombieBuddy: { available: true, installed: true, sourcePath: `${WORKSHOP_PATH}\\3619862853`, missingComponents: [] as string[] },
  pzOptimization: {
    available: true, installed: false,
    sourcePath: `${WORKSHOP_PATH}\\3805285544`,
    installerPath: `${WORKSHOP_PATH}\\3805285544\\install.ps1`,
    installedRevision: null as string | null, availableRevision: "r2026.11.02",
    missingComponents: [] as string[], forceInstallAvailable: false,
  },
  viewpoint3d: {
    ready: true,
    mods: [
      { name: "Viewpoint 3D", workshopId: "3311902457", subscribed: true, sourcePath: `${WORKSHOP_PATH}\\3311902457` },
      { name: "Iris Shaders (PZ)", workshopId: "3311902458", subscribed: true, sourcePath: `${WORKSHOP_PATH}\\3311902458` },
    ],
    missingComponents: [] as string[],
  },
};