/** 检测 / 模组 / 启动流程命令。 */
import { delay } from "./bus";
import { modPosterPng } from "./media";
import {
  appendLog, detection, game, jarMods, luaMods, memory, modPresets, settings,
} from "./state";
import { launchGame, startJarScan, startOverlaySession, stopGame } from "./operations";
import type { LuaModEntry, ModPreset } from "../../src/app/types";

function enabledLuaIds(): string[] {
  return luaMods.filter((mod) => mod.enabled).map((mod) => mod.id);
}

function snapshotPreset(name: string): ModPreset {
  return {
    id: `preset-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name,
    luaModIds: enabledLuaIds(),
    jarMods: jarMods.map((mod) => ({
      modDir: mod.modRoot,
      modId: mod.id,
      workshopId: mod.workshopId,
      packageName: mod.packageName,
      enabled: mod.decision === true,
    })),
  };
}

function reorderLuaMods(): void {
  const enabled = luaMods.filter((mod) => mod.enabled);
  enabled.forEach((mod, index) => { mod.loadOrder = index; });
  luaMods.filter((mod) => !mod.enabled).forEach((mod) => { mod.loadOrder = null; });
}

export const modCommands: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  detect_project_zomboid: async () => {
    await delay(500 + Math.random() * 400);
    const customEnabled = Boolean(settings.customGamePathEnabled);
    return {
      ...detection,
      installPath:
        customEnabled && settings.customGamePath ? settings.customGamePath : detection.installPath,
      steamInstallPath: detection.installPath,
      customGamePath: settings.customGamePath ?? null,
      customGamePathEnabled: customEnabled,
    };
  },

  list_lua_mods: async () => {
    await delay(200 + Math.random() * 200);
    return luaMods;
  },

  set_lua_mods_enabled: async (args) => {
    await delay(150);
    const ids = ((args.modIds as string[]) ?? []).map((id) => id.toLowerCase());
    const enabled = Boolean(args.enabled);
    const changed: string[] = [];
    const added: string[] = [];
    for (const mod of luaMods) {
      if (!ids.includes(mod.id.toLowerCase())) continue;
      if (mod.enabled !== enabled) {
        mod.enabled = enabled;
        changed.push(mod.id);
        if (enabled) added.push(mod.id);
      }
    }
    reorderLuaMods();
    const enabledSet = new Set(enabledLuaIds().map((id) => id.toLowerCase()));
    const missingRequires: string[] = [];
    const dependents: string[] = [];
    for (const mod of luaMods) {
      if (!ids.includes(mod.id.toLowerCase())) continue;
      if (enabled) {
        for (const requirement of mod.requires) {
          if (!enabledSet.has(requirement.toLowerCase())) missingRequires.push(requirement);
        }
      }
    }
    if (!enabled) {
      for (const mod of luaMods) {
        if (mod.enabled && mod.requires.some((requirement) => ids.includes(requirement.toLowerCase()))) {
          dependents.push(mod.id);
        }
      }
    }
    return { enabled, changed, added, missingRequires, dependents, skipped: [] };
  },

  save_lua_mod_order: async (args) => {
    await delay(150);
    const modIds = (args.modIds as string[]) ?? [];
    modIds.forEach((id, index) => {
      const mod = luaMods.find((entry) => entry.id.toLowerCase() === id.toLowerCase());
      if (mod) mod.loadOrder = index;
    });
    appendLog("info", `已保存 Lua 模组加载顺序（${modIds.length} 个）。`);
    return modIds;
  },

  auto_sort_lua_mods: async (args) => {
    await delay(300);
    const backupName = (args.backupName as string | null) ?? null;
    let backupPreset: string | null = null;
    if (backupName) {
      const preset = snapshotPreset(backupName);
      modPresets.push(preset);
      backupPreset = preset.name;
    }
    const enabled = luaMods.filter((mod) => mod.enabled);
    const before = enabled.map((mod) => mod.id);
    const depth = (mod: LuaModEntry, seen: Set<string> = new Set()): number => {
      if (seen.has(mod.id)) return 0;
      seen.add(mod.id);
      let value = mod.isLoader || mod.loadFirst ? -10 : 0;
      for (const requirement of mod.requires) {
        const parent = luaMods.find((entry) => entry.id.toLowerCase() === requirement.toLowerCase());
        if (parent) value = Math.max(value, depth(parent, seen) + 1);
      }
      return value;
    };
    enabled.sort((a, b) => depth(a) - depth(b) || (a.loadOrder ?? 0) - (b.loadOrder ?? 0));
    enabled.forEach((mod, index) => { mod.loadOrder = index; });
    const after = enabled.map((mod) => mod.id);
    const moved = before.filter((id, index) => after[index] !== id).length;
    return { backupPreset, moved, total: enabled.length };
  },

  apply_jar_mod_file_state: async () => {
    await delay(120);
    return 0;
  },

  start_zombie_buddy_jar_scan: async (args) => {
    await delay(100);
    void args.refreshCache;
    return startJarScan(jarMods);
  },

  set_zombie_buddy_mods_decisions: async (args) => {
    await delay(250);
    const updates = (args.updates as Array<Record<string, unknown>>) ?? [];
    let updated = 0;
    const luaModsEnabled: string[] = [];
    for (const update of updates) {
      const jar = jarMods.find((mod) => mod.id === update.modId);
      if (!jar) continue;
      jar.decision = Boolean(update.decision);
      updated += 1;
      if (update.decision) {
        const luaId = String(update.luaModId ?? jar.infoId);
        const lua = luaMods.find((mod) => mod.id.toLowerCase() === luaId.toLowerCase());
        if (lua && !lua.enabled) {
          lua.enabled = true;
          luaModsEnabled.push(lua.id);
        }
      }
    }
    reorderLuaMods();
    return { updated, luaModsEnabled };
  },

  find_jar_mods_with_injection_item: async (args) => {
    await delay(250);
    const item = String(args.item ?? "").toLowerCase();
    if (!item) return [];
    return jarMods
      .map((jar) => {
        const matched = [
          ...jar.classReferences.filter((entry) => entry.toLowerCase().includes(item)),
          ...jar.patchClasses.filter((entry) => entry.toLowerCase().includes(item)),
          ...jar.luaClasses.filter((entry) => entry.toLowerCase().includes(item)),
          ...jar.patchMethods.filter((entry) => entry.methodName.toLowerCase().includes(item)).map((entry) => entry.methodName),
        ];
        return { jar, matched };
      })
      .filter((entry) => entry.matched.length > 0)
      .map(({ jar, matched }) => ({
        id: jar.id, infoId: jar.infoId, workshopId: jar.workshopId, jarPath: jar.jarPath,
        disabled: jar.disabled, decision: jar.decision, matched,
      }));
  },

  check_mod_compatibility: async () => {
    await delay(400 + Math.random() * 400);
    const scanned = jarMods.filter((mod) => !mod.disabled).length;
    if (Math.random() < 0.15) {
      const suspect = jarMods.find((mod) => !mod.disabled && mod.decision === true) ?? jarMods[0];
      return {
        issues: [{
          modId: suspect.id, name: suspect.id, workshopId: suspect.workshopId,
          modInfoPath: suspect.modInfoPath, jarPath: suspect.jarPath,
          missingClasses: ["zombie.network.GameClient"],
        }],
        scanned, durationMs: 620, cacheHit: false,
      };
    }
    return { issues: [], scanned, durationMs: 320, cacheHit: true };
  },

  disable_mods_for_launch: async (args) => {
    await delay(200);
    const paths = ((args.modInfoPaths as string[]) ?? []).map((path) => path.toLowerCase());
    let count = 0;
    for (const jar of jarMods) {
      if (paths.includes(jar.modInfoPath.toLowerCase()) && !jar.disabled) {
        jar.disabled = true;
        count += 1;
      }
    }
    return count;
  },

  list_mod_presets: async () => {
    await delay(120);
    return modPresets;
  },

  save_mod_preset: async (args) => {
    await delay(180);
    const name = String(args.name ?? "").trim();
    if (!name) throw new Error("预设名称不能为空。");
    const existing = modPresets.findIndex((preset) => preset.name === name);
    const preset = snapshotPreset(name);
    if (existing >= 0) {
      preset.id = modPresets[existing].id;
      modPresets.splice(existing, 1, preset);
    } else {
      modPresets.push(preset);
    }
    return preset;
  },

  apply_mod_preset: async (args) => {
    await delay(300);
    const preset = modPresets.find((entry) => entry.id === String(args.id ?? ""));
    if (!preset) throw new Error("找不到该预设。");
    const wanted = new Set(preset.luaModIds.map((id) => id.toLowerCase()));
    let luaEnabled = 0;
    const luaSkipped: string[] = [];
    for (const mod of luaMods) {
      const shouldEnable = wanted.has(mod.id.toLowerCase());
      if (shouldEnable && !mod.enabled) {
        mod.enabled = true;
        luaEnabled += 1;
      }
      if (shouldEnable && mod.requires.some((requirement) => !wanted.has(requirement.toLowerCase()))) {
        luaSkipped.push(mod.id);
      }
    }
    let jarChanged = 0;
    for (const entry of preset.jarMods) {
      const jar = jarMods.find((mod) => mod.id === entry.modId);
      if (jar && jar.decision !== entry.enabled) {
        jar.decision = entry.enabled;
        jarChanged += 1;
      }
    }
    reorderLuaMods();
    return { luaEnabled, luaSkipped, jarChanged };
  },

  delete_mod_preset: async (args) => {
    await delay(120);
    const index = modPresets.findIndex((preset) => preset.id === String(args.id ?? ""));
    if (index >= 0) modPresets.splice(index, 1);
  },

  read_lua_mod_poster: async (args) => {
    const path = String(args.path ?? "");
    const mod = luaMods.find((entry) => entry.posterPath === path);
    return modPosterPng(path, mod?.name ?? path.split("\\").pop() ?? "Mod");
  },

  read_jar_mod_poster: async (args) => {
    const path = String(args.path ?? "");
    const jar = jarMods.find((entry) => entry.posterPath === path);
    return modPosterPng(path, jar?.id ?? path.split("\\").pop() ?? "Mod");
  },

  /* ---------- 启动 / 进程 ---------- */

  launch_project_zomboid: async (args) => {
    await delay(300);
    if (game.running) throw new Error("游戏已在运行。");
    const memoryMb = Number(args.memoryMb ?? 0);
    if (memoryMb < 1024 || memoryMb > memory.totalMb) throw new Error("内存限制超出可用范围。");
    return launchGame((args.launchSource as string | null) ?? null);
  },

  start_overlay_session: async (args) => {
    await delay(150);
    const dllPath = String(args.dllPath ?? "").trim();
    if (!dllPath) throw new Error("覆盖层 DLL 路径为空。");
    return startOverlaySession();
  },

  inject_overlay: async (args) => {
    await delay(600);
    if (!game.running) throw new Error("没有找到正在运行的游戏进程。");
    const dllPath = String(args.dllPath ?? "").trim();
    if (!dllPath) throw new Error("覆盖层 DLL 路径为空。");
    return `已向 ${game.processName}（PID ${game.pid}）注入覆盖层 DLL：${dllPath}`;
  },

  check_game_process: async () => ({
    running: game.running,
    pid: game.pid,
    processName: game.processName,
    windowReady: game.windowReady,
  }),

  steam_process_running: async () => true,

  stop_game_process: async () => {
    await delay(250);
    return stopGame();
  },

  install_zombie_buddy: async () => {
    await delay(900);
    return { changed: false, alreadyInstalled: true, backupPath: null };
  },

  install_pz_optimization: async (args) => {
    await delay(1400);
    void args.force;
    const target = detection.pzOptimization;
    if (target.installed) {
      return { changed: false, alreadyInstalled: true, sourcePath: target.sourcePath ?? "", installedRevision: target.installedRevision };
    }
    target.installed = true;
    target.installedRevision = target.availableRevision;
    appendLog("info", `已安装 PZ Optimization（${target.installedRevision}）。`);
    return { changed: true, alreadyInstalled: false, sourcePath: target.sourcePath ?? "", installedRevision: target.installedRevision };
  },

  uninstall_pz_optimization: async () => {
    await delay(1000);
    detection.pzOptimization.installed = false;
    detection.pzOptimization.installedRevision = null;
    return { changed: true, message: "已卸载 PZ Optimization，游戏类文件已还原。" };
  },

  configure_viewpoint_three_d: async () => {
    await delay(1100);
    detection.viewpoint3d.ready = true;
    return { changed: true, alreadyInstalled: false, backupPath: null };
  },
};