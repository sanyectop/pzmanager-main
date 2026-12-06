/** 系统 / 设置 / 媒体类命令 + 总路由。 */
import { delay } from "./bus";
import { backgroundBytes, screenshotPng } from "./media";
import { buildShaderpackConfig } from "./data-content";
import { USER_ZOMBOID } from "./data";
import {
  appendLog, customBackgrounds, elevated, feedbackHistory, game, gameOptionEntries,
  lastStartupMs, launchMusicState, logLines, luaMods, memory, memoryUsedPercent,
  persist, previousStartupMs, resetPersisted, savedTasks, setElevated, setLaunchMusicState,
  settings, shaderpackFiles, shaderpackOverrides, steamShots, viewpointShots,
} from "./state";
import { addRandomShot, startWorkshopBackgroundScan } from "./operations";
import { contentCommands, isVersionCommand, runVersionCommand } from "./commands-content";
import { modCommands } from "./commands-mods";
import type { AppSettings, BackgroundEntry } from "../../src/app/types";
import appManifest from "../../package.json";

const NOW_SEC = Math.floor(Date.now() / 1000);

function bumpVersion(version: string): string {
  const parts = version.split(".");
  const last = Number.parseInt(parts[parts.length - 1] ?? "0", 10) || 0;
  parts[parts.length - 1] = String(last + 1);
  return parts.join(".");
}

function basename(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

const systemCommands: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  /* ---------- 设置 ---------- */

  get_app_settings: async () => {
    await delay(120);
    return { ...settings, launchMusic: launchMusicState };
  },
  get_system_memory_mb: async () => memory.totalMb,
  is_launcher_elevated: async () => elevated,
  restart_as_admin: async () => {
    await delay(800);
    setElevated(true);
    appendLog("info", "已以管理员身份重启（演示）。");
  },
  save_window_size: async () => [window.innerWidth, window.innerHeight],
  restore_default_window_size: async () => {
    settings.windowWidth = null;
    settings.windowHeight = null;
  },

  save_developer_mode: async (args) => { settings.developerMode = Boolean(args.enabled); },
  save_native_titlebar: async (args) => { settings.nativeTitlebar = Boolean(args.enabled); },
  save_steam_account_hidden: async (args) => { settings.steamAccountHidden = Boolean(args.hidden); },
  save_up_recommend_hidden: async (args) => { settings.upRecommendHidden = Boolean(args.hidden); },
  save_custom_display_name: async (args) => {
    const name = String(args.name ?? "").trim().slice(0, 32);
    settings.customDisplayName = name || null;
    return settings.customDisplayName;
  },
  save_custom_avatar: async (args) => {
    const sourcePath = String(args.sourcePath ?? "").trim();
    settings.customAvatarPath = sourcePath || null;
    return settings.customAvatarPath;
  },
  read_custom_avatar: async () => screenshotPng("custom-avatar"),
  save_custom_game_path: async (args) => {
    const enabled = Boolean(args.enabled);
    const path = String(args.path ?? "").trim();
    if (enabled && !path) throw new Error("请先选择 Project Zomboid 游戏目录");
    settings.customGamePathEnabled = enabled;
    settings.customGamePath = path || null;
    return { enabled, path: settings.customGamePath ?? "" };
  },
  save_translation_language: async (args) => { settings.translationLanguage = String(args.language ?? "zh-CN"); },
  save_translation_engine: async (args) => { settings.translationEngine = String(args.engine ?? "google"); },
  save_font_contrast: async (args) => { settings.fontContrast = Number(args.value ?? 0); },
  save_blur_strength: async (args) => { settings.blurStrength = Number(args.value ?? 100); },
  save_font_scale: async (args) => { settings.fontScale = Number(args.value ?? 100); },
  save_font_family: async (args) => { settings.fontFamily = String(args.value ?? ""); },
  save_overlay_background_color: async (args) => { settings.overlayBackgroundColor = String(args.value ?? "#FF0000"); },
  save_launch_arguments: async (args) => {
    const list = ((args.arguments as string[]) ?? []).map((entry) => entry.trim()).filter(Boolean);
    settings.launchArguments = list;
    return list;
  },
  save_memory_limit: async (args) => {
    const value = Number(args.memoryMb ?? 0);
    if (value < 1024 || value > memory.totalMb) throw new Error("内存限制超出可用范围。");
    settings.memoryLimitMb = value;
  },
  save_silent_memory_cleanup: async (args) => {
    settings.silentMemoryCleanup = Boolean(args.enabled);
    settings.silentMemoryCleanupThreshold = Number(args.thresholdPercent ?? 80);
  },
  save_clean_memory_on_launch: async (args) => { settings.cleanMemoryOnLaunch = Boolean(args.enabled); },
  save_aggressive_memory_clean: async (args) => { settings.aggressiveMemoryClean = Boolean(args.enabled); },
  save_pause_music_on_launch: async (args) => { settings.pauseMusicOnLaunch = Boolean(args.enabled); },
  save_launch_from_game_files: async (args) => { settings.launchFromGameFiles = Boolean(args.enabled); },
  save_shaderpack_override_enabled: async (args) => { settings.shaderpackOverrideEnabled = Boolean(args.enabled); },
  save_auto_join_settings: async (args) => {
    settings.autoJoinEnabled = Boolean(args.enabled);
    settings.autoJoinTarget = String(args.target ?? "") || null;
    settings.autoJoinPassword = String(args.password ?? "") || null;
  },
  save_mod_loader_scheme: async (args) => { settings.modLoaderScheme = String(args.scheme ?? "zombieBuddy"); },
  save_jar_mod_use_disk_state_on_startup: async (args) => { settings.jarModUseDiskStateOnStartup = Boolean(args.enabled); },
  save_fast_launch: async (args) => {
    await delay(300);
    settings.fastLaunch = Boolean(args.enabled);
    return { backupPath: null, restored: false, warning: null };
  },
  fast_launch_cache_status: async () => ({
    exists: settings.fastLaunch,
    generatedAt: NOW_SEC - 3600,
    modCount: luaMods.filter((mod) => mod.enabled).length,
    modSetHash: "demo-cache-hash",
    matches: true,
  }),
  save_shader_download_settings: async (args) => {
    settings.shaderDownloadUrl = String(args.url ?? "") || null;
    settings.shaderDownloadDirectory = String(args.directory ?? "") || null;
    settings.shaderDownloadThreads = Number(args.threads ?? 4);
  },
  save_steam_relay_settings: async (args) => {
    settings.steamRelayMode = String(args.mode ?? "auto");
    settings.steamRelayBase = String(args.base ?? "") || null;
  },
  save_steam_proxy: async (args) => {
    const proxy = String(args.proxy ?? "").trim();
    if (proxy && !/^(http|https|socks5):\/\/[\w.-]+:\d+$/i.test(proxy)) {
      throw new Error("代理格式不正确，应形如 http://127.0.0.1:7890 或 socks5://127.0.0.1:7890。");
    }
    settings.steamProxy = proxy || null;
  },
  ping_steam_relay: async () => {
    await delay(600 + Math.random() * 500);
    return { ok: true, latencyMs: 18 + Math.floor(Math.random() * 70), error: null };
  },
  detect_steam_proxy: async () => {
    await delay(1500);
    return [
      { proxy: "http://127.0.0.1:7890", latencyMs: 32 },
      { proxy: "http://127.0.0.1:10809", latencyMs: 58 },
    ];
  },
  save_privacy_consent: async (args) => { settings.privacyConsentedVersion = String(args.version ?? ""); },
  clear_privacy_consent: async () => { settings.privacyConsentedVersion = null; },
  set_launch_music_state: async (args) => { setLaunchMusicState(args.state ?? null); },

  /* ---------- 内存 ---------- */

  get_memory_status: async () => ({
    totalMb: memory.totalMb,
    availableMb: memory.availableMb,
    usedPercent: memoryUsedPercent(),
  }),
  clean_memory_now: async () => {
    await delay(1100 + Math.random() * 700);
    const freed = 800 + Math.floor(Math.random() * 1800);
    const before = memoryUsedPercent();
    memory.availableMb = Math.min(memory.totalMb - 512, memory.availableMb + freed);
    appendLog("info", `手动内存清理：释放约 ${freed} MB`);
    return {
      trimmed: 28 + Math.floor(Math.random() * 30), skipped: 2, failed: 0, freedMb: freed,
      usedPercentBefore: before, usedPercentAfter: memoryUsedPercent(),
      elapsedMs: 1100 + Math.floor(Math.random() * 700),
      aggressive: settings.aggressiveMemoryClean,
      emptiedWorkingSets: !game.running,
      flushedFileCache: settings.aggressiveMemoryClean,
      flushedModified: settings.aggressiveMemoryClean,
      purgedStandby: settings.aggressiveMemoryClean,
      protectedRunning: game.running,
    };
  },

  /* ---------- 更新 / 反馈 / 日志 / 任务 ---------- */

  check_launcher_update: async () => {
    await delay(150 + Math.random() * 150);
    const currentVersion = appManifest.version;
    const latestVersion = bumpVersion(currentVersion);
    return {
      currentVersion,
      latestVersion,
      updateAvailable: true,
      unknownVersion: false,
      devBuild: false,
      devBuildId: null,
      pubDate: "2026-11-16",
      notes: "· 版本隔离支持模组整合包一键还原\n· 资源中心新增 CurseForge 光影源\n· 修复覆盖层在双显示器下的闪烁\n· 启动计时精度提升",
      downloadUrl: "https://github.com/sanyectop/pzmanager-main/releases",
      releasePageUrl: "https://pzm.sanyec.top",
    };
  },
  submit_feedback: async (args) => {
    await delay(1200 + Math.random() * 800);
    const description = String(args.description ?? "").trim();
    if (!description) throw new Error("请填写反馈描述。");
    const stamp = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const id = `${stamp.getFullYear()}${pad(stamp.getMonth() + 1)}${pad(stamp.getDate())}-${pad(stamp.getHours())}${pad(stamp.getMinutes())}${pad(stamp.getSeconds())}-${Math.floor(Math.random() * 0xffff).toString(16).padStart(4, "0")}`;
    feedbackHistory.unshift({ id, sentAt: Math.floor(Date.now() / 1000), summary: description.slice(0, 40) });
    persist();
    return { feedbackId: id, uploaded: ["launcher.log", "console.txt"], skipped: ["overlay.log"] };
  },
  list_submitted_feedback: async () => {
    await delay(120);
    return feedbackHistory;
  },
  read_launcher_log: async (args) => {
    await delay(150);
    const limit = Number(args.limit ?? 256 * 1024);
    const content = logLines.join("\n");
    const truncated = content.length > limit;
    return {
      path: "C:\\Users\\Demo\\AppData\\Local\\pzmanager\\launcher.log",
      content: truncated ? content.slice(content.length - limit) : content,
      size: content.length,
      exists: true,
      truncated,
    };
  },
  clear_launcher_log: async () => { logLines.length = 0; },
  open_launcher_log_folder: async () => { await delay(100); },
  log_frontend_message: async (args) => {
    appendLog(String(args.level ?? "info"), String(args.message ?? ""));
  },
  clear_launcher_user_data: async () => {
    await delay(600);
    resetPersisted();
    return { path: "C:\\Users\\Demo\\AppData\\Local\\pzmanager", removedEntries: 9, freedBytes: 4_823_040 };
  },
  load_saved_tasks: async () => {
    await delay(100);
    return savedTasks;
  },
  save_tasks: async (args) => {
    const tasks = (args.tasks as typeof savedTasks) ?? [];
    savedTasks.length = 0;
    savedTasks.push(...tasks);
    persist();
  },
  startup_timing: async () => ({ lastMs: lastStartupMs, previousMs: previousStartupMs }),

  /* ---------- 游戏设置 ---------- */

  read_game_options: async () => {
    await delay(250);
    return {
      path: `${USER_ZOMBOID}\\options.ini`,
      exists: true,
      gameRunning: game.running,
      entries: gameOptionEntries,
    };
  },
  save_game_option: async (args) => {
    await delay(150);
    const key = String(args.key ?? "");
    const value = String(args.value ?? "");
    const entry = gameOptionEntries.find((item) => item.key === key);
    if (entry) entry.value = value;
    else gameOptionEntries.push({ key, value });
  },

  /* ---------- 背景 / 截图 / 光影包 ---------- */

  list_custom_backgrounds: async () => {
    await delay(150);
    return customBackgrounds;
  },
  import_custom_background: async (args) => {
    await delay(400);
    const sourcePath = String(args.sourcePath ?? "");
    const entry: BackgroundEntry = {
      id: `custom-${Date.now()}`,
      name: basename(sourcePath),
      path: sourcePath,
      source: "custom",
      workshopId: null,
      modName: null,
    };
    customBackgrounds.push(entry);
    return entry;
  },
  read_background: async (args) => backgroundBytes(String(args.path ?? "")),
  set_background_path: async (args) => {
    settings.backgroundPath = String(args.path ?? "") || null;
  },
  set_wallpaper_effect: async (args) => {
    settings.wallpaperEffect = args.effect ?? settings.wallpaperEffect;
  },
  start_workshop_background_scan: async () => {
    await delay(100);
    return startWorkshopBackgroundScan();
  },

  list_viewpoint_shots: async () => {
    await delay(180);
    if (Math.random() < 0.3) addRandomShot();
    return viewpointShots;
  },
  list_steam_screenshots: async () => {
    await delay(220);
    return steamShots;
  },
  read_viewpoint_shot: async (args) => screenshotPng(String(args.name ?? "")),
  read_steam_screenshot: async (args) => screenshotPng(String(args.name ?? "")),

  list_viewpoint_shaderpacks: async () => {
    await delay(150);
    return shaderpackFiles;
  },
  import_viewpoint_shaderpack: async (args) => {
    await delay(500);
    const name = basename(String(args.sourcePath ?? ""));
    if (!name.toLowerCase().endsWith(".zip")) throw new Error("只支持导入 ZIP 光影包文件。");
    if (!shaderpackFiles.files.some((file) => file.name === name)) {
      shaderpackFiles.files.push({ name, sizeBytes: 2_000_000 + Math.floor(Math.random() * 20_000_000), modifiedAt: Math.floor(Date.now() / 1000) });
    }
    return name;
  },
  delete_viewpoint_shaderpack: async (args) => {
    await delay(250);
    const name = String(args.name ?? "");
    const index = shaderpackFiles.files.findIndex((file) => file.name === name);
    if (index >= 0) shaderpackFiles.files.splice(index, 1);
    const overrideIndex = shaderpackOverrides.findIndex((entry) => entry.packName === name);
    if (overrideIndex >= 0) shaderpackOverrides.splice(overrideIndex, 1);
  },
  get_shaderpack_overrides: async () => {
    await delay(100);
    return shaderpackOverrides;
  },
  save_shaderpack_override: async (args) => {
    await delay(150);
    const packName = String(args.packName ?? "");
    const entry = {
      packName,
      profile: (args.profile as string | null) ?? null,
      values: (args.values as Record<string, string>) ?? {},
    };
    const index = shaderpackOverrides.findIndex((item) => item.packName === packName);
    if (index >= 0) shaderpackOverrides.splice(index, 1, entry);
    else shaderpackOverrides.push(entry);
  },
  clear_shaderpack_override: async (args) => {
    await delay(120);
    const index = shaderpackOverrides.findIndex((entry) => entry.packName === String(args.packName ?? ""));
    if (index >= 0) shaderpackOverrides.splice(index, 1);
  },
  read_shaderpack_config: async (args) => {
    await delay(350);
    const packName = String(args.packName ?? "");
    const saved = shaderpackOverrides.find((entry) => entry.packName === packName) ?? null;
    return buildShaderpackConfig(packName, (args.lang as string | null) ?? null, saved);
  },
};

const handlers: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  ...systemCommands,
  ...modCommands,
  ...contentCommands,
};

/** 总路由：所有 invoke 命令（插件命令在 install.ts 单独处理）。 */
export async function invokeCommand(command: string, args: Record<string, unknown>): Promise<unknown> {
  if (isVersionCommand(command)) {
    return runVersionCommand(command, args);
  }
  const handler = handlers[command];
  if (!handler) {
    console.warn(`[demo-mock] 未实现的命令：${command}`, args);
    throw new Error(`演示环境未实现命令：${command}`);
  }
  const result = await handler(args);
  if (command.startsWith("save_") || command.startsWith("set_") || command === "clear_privacy_consent") {
    persist();
  }
  return result;
}

export type { AppSettings };