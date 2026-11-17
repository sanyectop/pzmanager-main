/** 假数据：模组（Lua / JAR）与游戏设置。形状与 src/app/types.ts 完全一致。 */
import type { LuaModEntry, ScannedJarMod } from "../../src/app/types";

export const STEAM_ID = "76561198012345678";
export const ACCOUNT_NAME = "demo_player";
export const PERSONA_NAME = "叁葉";
export const INSTALL_PATH = "C:\\Program Files (x86)\\Steam\\steamapps\\common\\ProjectZomboid";
export const WORKSHOP_PATH = "C:\\Program Files (x86)\\Steam\\steamapps\\workshop\\content\\108600";
export const USER_ZOMBOID = "C:\\Users\\Demo\\Zomboid";

function workshopModPath(workshopId: string, modDir: string): string {
  return `${WORKSHOP_PATH}\\${workshopId}\\mods\\${modDir}`;
}

type LuaSeed = {
  id: string;
  name: string;
  workshopId: string | null;
  modDir: string;
  enabled: boolean;
  requires?: string[];
  loadAfter?: string[];
  loadBefore?: string[];
  loadFirst?: boolean;
  loadLast?: boolean;
  isLoader?: boolean;
  hasB42?: boolean;
  author: string;
  version: string;
  description: string;
  noPoster?: boolean;
};

const LUA_SEEDS: LuaSeed[] = [
  { id: "TsarsCommonLibrary", name: "Tsar's Common Library", workshopId: "2392709985", modDir: "TsarsCommonLibrary", enabled: true, isLoader: true, loadFirst: true, author: "Tsar", version: "2.4.1", description: "Shared library required by many of Tsar's mods. 多个模组共用的前置库。" },
  { id: "ZombieBuddy", name: "ZombieBuddy", workshopId: "3619862853", modDir: "ZombieBuddy", enabled: true, isLoader: true, loadFirst: true, author: "PZ Manager", version: "1.7.0", description: "Java 模组加载器与覆盖层支持。Loader companion for PZ Manager." },
  { id: "ModOptions", name: "Mod Options", workshopId: "2694448564", modDir: "ModOptions", enabled: true, author: "Alree", version: "1.3.0", description: "In-game configuration menu for mods. 游戏内模组设置菜单。" },
  { id: "BetterSorting", name: "Better Sorting", workshopId: "2685168362", modDir: "BetterSorting", enabled: true, author: "Blindside", version: "1.9.2", description: "Sort container items by name, weight, type and more." },
  { id: "CraftHelper", name: "Craft Helper", workshopId: "2710158931", modDir: "CraftHelper", enabled: true, requires: ["TsarsCommonLibrary"], author: "Tsar", version: "3.1.0", description: "Shows all recipes an item participates in. 一键查看物品相关配方。" },
  { id: "SkillRecoveryJournal", name: "Skill Recovery Journal", workshopId: "2811083601", modDir: "SkillRecoveryJournal", enabled: true, author: "Waf", version: "1.5.4", description: "Recover a portion of skills from your previous life." },
  { id: "VehicleRecycling", name: "Vehicle Recycling", workshopId: "2729427193", modDir: "VehicleRecycling", enabled: true, requires: ["TsarsCommonLibrary"], author: "Tsar", version: "2.2.0", description: "Dismantle vehicles for parts and metal." },
  { id: "MapSymbolSizeSlider", name: "Map Symbol Size Slider", workshopId: "2734705913", modDir: "MapSymbolSizeSlider", enabled: true, author: "nemo", version: "1.2.0", description: "Adjust the size of map symbols." },
  { id: "ImmersiveMedicine", name: "Immersive Medicine", workshopId: "2852608091", modDir: "ImmersiveMedicine", enabled: false, hasB42: true, author: "Geras", version: "0.9.7", description: "Overhauls the medical system with realistic treatments." },
  { id: "RainWash", name: "Rain Wash", workshopId: "2696083206", modDir: "RainWash", enabled: true, author: "Neko", version: "1.1.3", description: "Rain slowly cleans blood and dirt from the world." },
  { id: "SimpleCharacterInfo", name: "Simple Character Info", workshopId: "2763398172", modDir: "SimpleCharacterInfo", enabled: true, loadAfter: ["ModOptions"], author: "Alree", version: "1.0.8", description: "Compact panel showing traits, moodles and skills." },
  { id: "TidyUp", name: "Tidy Up", workshopId: "2804533926", modDir: "TidyUp", enabled: false, author: "Chloe", version: "1.4.0", description: "Automatically organize containers with one click." },
  { id: "FuelAPI", name: "FuelAPI", workshopId: "2688828146", modDir: "FuelAPI", enabled: true, isLoader: true, author: "Tsar", version: "1.6.2", description: "Fuel handling framework used by vehicle mods." },
  { id: "MyLocalMod", name: "我的本地模组", workshopId: null, modDir: "MyLocalMod", enabled: true, author: "Demo", version: "0.1.0", description: "本地开发中的测试模组（演示数据）。", noPoster: true },
];

export function buildLuaMods(): LuaModEntry[] {
  return LUA_SEEDS.map((seed, index) => ({
    id: seed.id,
    name: seed.name,
    path: seed.workshopId ? workshopModPath(seed.workshopId, seed.modDir) : `${USER_ZOMBOID}\\mods\\${seed.modDir}`,
    source: seed.workshopId ? "workshop" : "local",
    workshopId: seed.workshopId,
    enabled: seed.enabled,
    loadOrder: seed.enabled ? index : null,
    requires: seed.requires ?? [],
    loadAfter: seed.loadAfter ?? [],
    loadBefore: seed.loadBefore ?? [],
    loadFirst: seed.loadFirst ?? false,
    loadLast: seed.loadLast ?? false,
    hasCommon: true,
    hasB42: seed.hasB42 ?? true,
    isLoader: seed.isLoader ?? false,
    posterPath: seed.noPoster ? null : `${seed.workshopId ? workshopModPath(seed.workshopId, seed.modDir) : `${USER_ZOMBOID}\\mods\\${seed.modDir}`}\\poster.png`,
    author: seed.author,
    version: seed.version,
    description: seed.description,
  }));
}

type JarSeed = {
  id: string;
  infoId: string;
  workshopId: number | null;
  packageName: string;
  description: string;
  patchClasses: string[];
  patchMethods: Array<{ annotation: string; methodName: string }>;
  luaClasses: string[];
  classReferences: string[];
  decision: boolean | null;
  disabled?: boolean;
};

const JAR_SEEDS: JarSeed[] = [
  {
    id: "ZombieBuddy", infoId: "ZombieBuddy", workshopId: 3619862853, packageName: "zombiebuddy",
    description: "PZ Manager 的 Java 模组加载器。",
    patchClasses: ["zombie.GameWindow", "zombie.core.opengl.RenderContext"],
    patchMethods: [{ annotation: "@Inject", methodName: "init" }, { annotation: "@Redirect", methodName: "render" }],
    luaClasses: ["ZombieBuddyLua"],
    classReferences: ["zombie.GameWindow", "zombie.Lua.LuaManager", "zombie.network.GameClient"],
    decision: true,
  },
  {
    id: "ServerToolbox", infoId: "ServerToolbox", workshopId: 2915533184, packageName: "servertoolbox",
    description: "多人服务器管理工具集。",
    patchClasses: ["zombie.network.GameServer"],
    patchMethods: [{ annotation: "@Inject", methodName: "sendPacket" }],
    luaClasses: ["ServerToolboxCommands"],
    classReferences: ["zombie.network.GameServer", "zombie.network.packets.Packet", "zombie.characters.IsoPlayer"],
    decision: true,
  },
  {
    id: "PerformanceTweaks", infoId: "PerformanceTweaks", workshopId: 3027719452, packageName: "perftweaks",
    description: "渲染与实体更新性能优化。",
    patchClasses: ["zombie.iso.IsoCell", "zombie.core.opengl.GLShader"],
    patchMethods: [{ annotation: "@Redirect", methodName: "update" }, { annotation: "@Inject", methodName: "draw" }],
    luaClasses: [],
    classReferences: ["zombie.iso.IsoCell", "zombie.iso.IsoObject", "zombie.core.opengl.GLShader"],
    decision: true,
  },
  {
    id: "ChunkLoader", infoId: "ChunkLoader", workshopId: 2873291045, packageName: "chunkloader",
    description: "保持指定区块常加载。",
    patchClasses: ["zombie.iso.IsoChunkMap"],
    patchMethods: [{ annotation: "@Inject", methodName: "updateChunk" }],
    luaClasses: ["ChunkLoaderAPI"],
    classReferences: ["zombie.iso.IsoChunkMap", "zombie.iso.IsoWorld", "zombie.network.GameClient"],
    decision: false,
  },
  {
    id: "AntiCheatPlus", infoId: "AntiCheatPlus", workshopId: 3102258873, packageName: "anticheatplus",
    description: "服务器反作弊校验。",
    patchClasses: ["zombie.network.packets.Packet"],
    patchMethods: [{ annotation: "@Inject", methodName: "process" }],
    luaClasses: [],
    classReferences: ["zombie.network.packets.Packet", "zombie.characters.IsoPlayer", "zombie.inventory.InventoryItem"],
    decision: null,
  },
  {
    id: "Build42FixPack", infoId: "Build42FixPack", workshopId: null, packageName: "b42fixpack",
    description: "本地修复补丁（演示）。",
    patchClasses: ["zombie.characters.IsoGameCharacter"],
    patchMethods: [{ annotation: "@Redirect", methodName: "update" }],
    luaClasses: ["B42FixConfig"],
    classReferences: ["zombie.characters.IsoGameCharacter", "zombie.iso.IsoWorld"],
    decision: null,
    disabled: true,
  },
];

export function buildJarMods(): ScannedJarMod[] {
  return JAR_SEEDS.map((seed) => {
    const root = seed.workshopId
      ? `${WORKSHOP_PATH}\\${seed.workshopId}\\mods\\${seed.id}`
      : `${USER_ZOMBOID}\\mods\\${seed.id}`;
    return {
      id: seed.id,
      infoId: seed.infoId,
      modInfoPath: `${root}\\42.20\\mod.info`,
      modRoot: root,
      disabled: seed.disabled ?? false,
      workshopId: seed.workshopId,
      jarPath: `${root}\\42.20\\${seed.packageName}.jar`,
      posterPath: `${root}\\poster.png`,
      packageName: seed.packageName,
      jarHash: `sha256:${(seed.id.charCodeAt(0) * 2654435761 >>> 0).toString(16).padStart(8, "0")}a1b2c3d4e5f60718293a4b5c6d7e8f90`,
      description: seed.description,
      patchClasses: seed.patchClasses,
      patchMethods: seed.patchMethods,
      luaClasses: seed.luaClasses,
      classReferences: seed.classReferences,
      decision: seed.decision,
    };
  });
}

/** options.ini 快照条目：值一律是字符串（与后端一致）。 */
export const GAME_OPTION_ENTRIES: Array<{ key: string; value: string }> = [
  { key: "version", value: "42.13.2" },
  { key: "fullScreen", value: "false" },
  { key: "borderless", value: "true" },
  { key: "width", value: "1920" },
  { key: "height", value: "1080" },
  { key: "vsync", value: "true" },
  { key: "frameRate", value: "120" },
  { key: "uncappedFPS", value: "false" },
  { key: "lightFPS", value: "30" },
  { key: "uiRenderFPS", value: "60" },
  { key: "uiRenderOffscreen", value: "true" },
  { key: "lockCursorToWindow", value: "false" },
  { key: "focusloss", value: "1" },
  { key: "maxActiveRagdolls", value: "12" },
  { key: "tieredZombieUpdates", value: "true" },
  { key: "textureCompression", value: "true" },
  { key: "maxTextureSize", value: "2048" },
  { key: "maxVehicleTextureSize", value: "1024" },
  { key: "modelTextureMipmaps", value: "true" },
  { key: "simpleClothingTextures", value: "false" },
  { key: "simpleWeaponTextures", value: "false" },
  { key: "highResPlacedItems", value: "true" },
  { key: "screenFilter", value: "0" },
  { key: "iso_cursor", value: "0" },
  { key: "3DGroundItem", value: "true" },
  { key: "fogQuality", value: "2" },
  { key: "water", value: "2" },
  { key: "puddles", value: "true" },
  { key: "perfPuddles", value: "false" },
  { key: "perfSkybox", value: "true" },
  { key: "bPerfReflections", value: "false" },
  { key: "renderPrecipitation", value: "true" },
  { key: "precipitationSpeedMultiplier", value: "1.0" },
  { key: "renderPrecipIndoors", value: "false" },
  { key: "disableLightningDuringStorms", value: "false" },
  { key: "doVideoEffects", value: "true" },
  { key: "doWindSpriteEffects", value: "true" },
  { key: "doDoorSpriteEffects", value: "true" },
  { key: "corpseShadows", value: "true" },
  { key: "meleeOutline", value: "true" },
  { key: "bloodDecals", value: "2" },
  { key: "zoom", value: "true" },
  { key: "autozoom", value: "false" },
  { key: "zoomLevels2x", value: "1;2;3" },
  { key: "worldMapBrightness", value: "1.0" },
  { key: "mapViewPause", value: "false" },
  { key: "fontSize", value: "3" },
  { key: "codeFontSize", value: "2" },
  { key: "chatFontSize", value: "2" },
  { key: "inventoryFont", value: "0" },
  { key: "tooltipFont", value: "0" },
  { key: "contextMenuFont", value: "0" },
  { key: "enableDyslexicFont", value: "false" },
  { key: "language", value: "CN" },
  { key: "contentTranslationsEnabled", value: "true" },
  { key: "sidebarSize", value: "2" },
  { key: "moodleSize", value: "2" },
  { key: "actionProgressBarSize", value: "2" },
  { key: "inventoryContainerSize", value: "2" },
  { key: "progressBar", value: "true" },
  { key: "doContainerOutline", value: "true" },
  { key: "viewConeOpacity", value: "0.6" },
  { key: "searchModeOverlayEffect", value: "1" },
  { key: "singleContextMenu", value: "false" },
  { key: "clock24Hour", value: "true" },
  { key: "clockFormat", value: "0" },
  { key: "clockSize", value: "2" },
  { key: "autoRevealPrintMediaMapLocations", value: "true" },
  { key: "crosshairTextureIndex", value: "0" },
  { key: "aimTextureIndex", value: "1" },
  { key: "showAimTexture", value: "true" },
  { key: "showReticleTexture", value: "true" },
  { key: "showCursorWhileAiming", value: "false" },
  { key: "reticleMode", value: "0" },
  { key: "reticleCameraZoom", value: "true" },
  { key: "reticleTextureIndex", value: "0" },
  { key: "validTargetReticleTextureIndex", value: "1" },
  { key: "showValidTargetReticleTexture", value: "true" },
  { key: "maxCrosshairOffset", value: "16" },
  { key: "targetColor", value: "255;0;0;200" },
  { key: "noTargetColor", value: "255;255;255;160" },
  { key: "objHighlightColor", value: "255;255;0;180" },
  { key: "goodHighlightColor", value: "0;255;0;180" },
  { key: "badHighlightColor", value: "255;0;0;180" },
  { key: "mpTextColor", value: "255;255;255;255" },
  { key: "worldItemHighlightColor", value: "0;200;255;180" },
  { key: "workstationHighlightColor", value: "255;160;0;180" },
  { key: "colorblindPatterns", value: "false" },
  { key: "chatOpaqueOnFocus", value: "true" },
  { key: "maxChatOpaque", value: "0.9" },
  { key: "minChatOpaque", value: "0.2" },
  { key: "chatFadeTime", value: "8" },
  { key: "showChatTimestamp", value: "true" },
  { key: "showChatTitle", value: "true" },
  { key: "showConnectionInfo", value: "false" },
  { key: "showServerInfo", value: "true" },
  { key: "showYourUsername", value: "true" },
  { key: "showCraftingXP", value: "true" },
  { key: "showItemModInfo", value: "true" },
  { key: "showSurvivalGuide", value: "true" },
  { key: "vehiclesWarningShow", value: "true" },
  { key: "populateServerListOnStart", value: "true" },
  { key: "vehicleStreamerMode", value: "false" },
  { key: "showFirstAnimalZoneInfo", value: "true" },
  { key: "showFirstTimeSearchTutorial", value: "false" },
  { key: "showFirstTimeSneakTutorial", value: "false" },
  { key: "showWelcomeMessage2", value: "false" },
  { key: "shownWelcomeMessageVersion", value: "42" },
  { key: "seenNews", value: "1762000000" },
  { key: "tutorialDone", value: "true" },
  { key: "riversideDone", value: "true" },
  { key: "rosewoodSpawnDone", value: "true" },
  { key: "gotNewBelt", value: "true" },
  { key: "musicVolume", value: "45" },
  { key: "soundVolume", value: "80" },
  { key: "ambientVolume", value: "70" },
  { key: "jumpScareVolume", value: "85" },
  { key: "vehicleEngineVolume", value: "75" },
  { key: "musicLibrary", value: "0" },
  { key: "musicActionStyle", value: "0" },
  { key: "voiceEnable", value: "true" },
  { key: "voiceMode", value: "0" },
  { key: "voiceRecordDeviceName", value: "默认设备" },
  { key: "voiceVolumeMic", value: "80" },
  { key: "voiceVolumePlayers", value: "90" },
  { key: "voiceAGCMode", value: "1" },
  { key: "voiceVADMode", value: "1" },
  { key: "toggleToAim", value: "false" },
  { key: "toggleToRun", value: "true" },
  { key: "toggleToSprint", value: "false" },
  { key: "dblTapJogToSprint", value: "true" },
  { key: "autoDrink", value: "true" },
  { key: "autoProneAtk", value: "true" },
  { key: "autoWalkContainer", value: "true" },
  { key: "dropItemsOnSquareCenter", value: "false" },
  { key: "cycleContainerKey", value: "TAB" },
  { key: "radialMenuKeyToggle", value: "false" },
  { key: "enableLeftJoystickRadialMenu", value: "true" },
  { key: "shoulderButtonContainerSwitch", value: "true" },
  { key: "gamepadBindingPreset", value: "0" },
  { key: "controllerButtonStyle", value: "0" },
  { key: "leaveKeyInIgnition", value: "false" },
  { key: "panCameraWhileAiming", value: "true" },
  { key: "panCameraWhileDriving", value: "true" },
  { key: "reloadDifficulty", value: "1" },
  { key: "reloadRadialInstant", value: "false" },
  { key: "rackProgress", value: "true" },
  { key: "usePhysicsHitReaction", value: "true" },
  { key: "timedActionGameSpeedReset", value: "true" },
  { key: "updateSneakButton", value: "true" },
  { key: "ignoreProneZombieRange", value: "false" },
  { key: "celsius", value: "true" },
  { key: "temperatureDisplayCelsius", value: "true" },
  { key: "measurementsFormat", value: "0" },
  { key: "termsOfServiceVersion", value: "2" },
];