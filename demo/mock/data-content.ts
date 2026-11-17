/** 假数据：创意工坊 / 资源中心 / 开发者新闻 / 光影包配置。 */
import { hashString, seededRandom } from "./bus";
import { resourceIconUrl, workshopPreviewUrl } from "./media";
import type {
  DeveloperNewsItem,
  ResourceItem,
  ShaderpackConfigInfo,
  WorkshopItem,
} from "../../src/app/types";

const NOW_SEC = Math.floor(Date.now() / 1000);
const DAY = 86400;

export const WORKSHOP_SORT_OPTIONS = [
  { value: "trend", label: "最热门（趋势）" },
  { value: "mostrecent", label: "最新发布" },
  { value: "lastupdated", label: "最近更新" },
  { value: "totaluniquesubscribers", label: "订阅最多" },
  { value: "toprated", label: "评分最高" },
];

export const WORKSHOP_TAGS = [
  "Build 40", "Build 41", "Build 42", "Animals", "Audio", "Balance", "Building",
  "Clothing/Armor", "Farming", "Food", "Framework", "Hardmode", "Interface",
  "Items", "Language/Translation", "Literature", "Map", "Military", "Misc",
  "Models", "Multiplayer", "Pop Culture", "QoL", "Realistic", "Silly/Fun",
  "Skills", "Textures", "Traits", "Vehicles", "Weapons", "WIP",
];

type WorkshopSeed = { title: string; tags: string[]; author: string; desc: string };

const WORKSHOP_SEEDS: WorkshopSeed[] = [
  { title: "Brita's Weapon Pack", tags: ["Build 41", "Weapons", "Items", "Models"], author: "Brita", desc: "数百种枪械与近战武器，含自定义动画与音效。" },
  { title: "Arsenal(26) GunFighter", tags: ["Build 41", "Weapons", "Balance"], author: "Arsenal26", desc: "枪械手感重制：弹道、后坐力与换弹动作全面调整。" },
  { title: "Filibusters Rhymes' Used Cars", tags: ["Build 41", "Vehicles", "Models"], author: "FilibusterRhymes", desc: "新增 30 余辆可驾驶车辆，覆盖轿车、皮卡与跑车。" },
  { title: "Vehicle Recycling", tags: ["Build 41", "Build 42", "Vehicles", "QoL"], author: "Tsar", desc: "拆解报废车辆，回收零件与金属材料。" },
  { title: "Better Sorting", tags: ["Build 41", "Build 42", "Interface", "QoL"], author: "Blindside", desc: "容器物品按名称 / 重量 / 类型一键排序。" },
  { title: "Craft Helper", tags: ["Build 41", "Build 42", "Interface", "QoL"], author: "Tsar", desc: "查看物品参与的全部配方，支持反向查询。" },
  { title: "Skill Recovery Journal", tags: ["Build 41", "Skills", "Balance"], author: "Waf", desc: "死亡后通过日志找回部分技能等级。" },
  { title: "Map Symbol Size Slider", tags: ["Build 41", "Build 42", "Interface", "QoL"], author: "nemo", desc: "自由调整地图标记符号大小。" },
  { title: "Immersive Medicine", tags: ["Build 42", "Balance", "Realistic", "WIP"], author: "Geras", desc: "重制医疗系统：伤口处理、药物与恢复过程更真实。" },
  { title: "Rain Wash", tags: ["Build 41", "Build 42", "Realistic", "Textures"], author: "Neko", desc: "雨水会慢慢冲掉血迹与污渍。" },
  { title: "Tidy Up", tags: ["Build 41", "QoL", "Interface"], author: "Chloe", desc: "一键整理容器，自动归类堆叠。" },
  { title: "Simple Character Info", tags: ["Build 41", "Build 42", "Interface"], author: "Alree", desc: "紧凑面板展示特性、心情与技能。" },
  { title: "Mod Options", tags: ["Build 41", "Build 42", "Framework", "Interface"], author: "Alree", desc: "游戏内模组设置菜单框架。" },
  { title: "Tsar's Common Library", tags: ["Build 41", "Build 42", "Framework"], author: "Tsar", desc: "Tsar 系列模组共用前置库。" },
  { title: "FuelAPI", tags: ["Build 41", "Framework", "Vehicles"], author: "Tsar", desc: "燃油系统框架，被多个车辆模组依赖。" },
  { title: "Extra Map Symbols", tags: ["Build 41", "Interface", "QoL"], author: "nemo", desc: "更多地图标记符号：水源、尸潮、安全屋等。" },
  { title: "Riverside Gunstore", tags: ["Build 41", "Map", "Weapons"], author: "MapMaker", desc: "河畔镇新增枪店与周边街区。" },
  { title: "Louisville Quarantine", tags: ["Build 41", "Map", "Hardmode"], author: "MapMaker", desc: "路易斯维尔隔离区扩展地图。" },
  { title: "Bedford Falls", tags: ["Build 41", "Map"], author: "ThrottleKitty", desc: "经典大型地图：贝德福德福尔斯。" },
  { title: "Eerie Country", tags: ["Build 41", "Map", "Hardmode"], author: "EerieTeam", desc: "诡异乡村：高难度大型地图。" },
  { title: "Lake Ivy Township", tags: ["Build 41", "Map"], author: "IvyTeam", desc: "常春藤湖镇：湖泊与度假小镇。" },
  { title: "Muldraugh Fire Department", tags: ["Build 41", "Map", "Military"], author: "MapMaker", desc: "马尔德劳消防局扩展。" },
  { title: "West Point Expansion", tags: ["Build 41", "Map"], author: "MapMaker", desc: "西点镇城区扩展。" },
  { title: "Rosewood VHS", tags: ["Build 41", "Map", "Pop Culture"], author: "VHSTeam", desc: "罗斯伍德录像带店与复古街区。" },
  { title: "March Ridge Expansion", tags: ["Build 41", "Map"], author: "MapMaker", desc: "马奇里奇富人区扩展。" },
  { title: "Dylan's Sensible Loot", tags: ["Build 41", "Balance", "Items"], author: "Dylan", desc: "更合理的战利品分布。" },
  { title: "Brita's Armor Pack", tags: ["Build 41", "Clothing/Armor", "Models"], author: "Brita", desc: "防弹衣、头盔与战术护具。" },
  { title: "Outfits", tags: ["Build 41", "Clothing/Armor", "Models"], author: "FashionTeam", desc: "数十套新服装搭配。" },
  { title: "Hair Styles", tags: ["Build 41", "Clothing/Armor", "Models"], author: "StyleTeam", desc: "新发型与发色。" },
  { title: "Tactical Sheaths", tags: ["Build 41", "Weapons", "Items"], author: "TacticalTeam", desc: "刀鞘与武器挂载系统。" },
  { title: "Gunfighter's Backpacks", tags: ["Build 41", "Items", "Military"], author: "Arsenal26", desc: "战术背包：容量与外观兼顾。" },
  { title: "Military Uniforms", tags: ["Build 41", "Clothing/Armor", "Military"], author: "MilTeam", desc: "军服与徽章系统。" },
  { title: "Medical Supplies+", tags: ["Build 41", "Items", "Balance"], author: "MedTeam", desc: "扩充医疗物资种类。" },
  { title: "Canning Plus", tags: ["Build 41", "Food", "Farming"], author: "FarmTeam", desc: "罐头制作扩展：更多食谱与容器。" },
  { title: "Farming Tweaks", tags: ["Build 41", "Farming", "Balance"], author: "FarmTeam", desc: "种植系统微调：生长周期与产量。" },
  { title: "Fishing Overhaul", tags: ["Build 41", "Skills", "Balance"], author: "FishTeam", desc: "钓鱼重制：鱼种、鱼饵与钓点。" },
  { title: "Trapping Expanded", tags: ["Build 41", "Skills", "Animals"], author: "TrapTeam", desc: "陷阱扩展：新动物与诱饵。" },
  { title: "Fitness Overhaul", tags: ["Build 41", "Skills", "Balance"], author: "FitTeam", desc: "健身系统重制：动作与收益曲线。" },
  { title: "Nutrition Balance", tags: ["Build 41", "Food", "Balance"], author: "NutriTeam", desc: "营养均衡：卡路里与宏量营养素。" },
  { title: "Sleep Better", tags: ["Build 41", "QoL", "Balance"], author: "SleepTeam", desc: "睡眠质量影响精力恢复。" },
  { title: "Moodle Framework", tags: ["Build 41", "Framework", "Interface"], author: "Alree", desc: "自定义心情图标框架。" },
  { title: "UI Overhaul", tags: ["Build 41", "Interface", "Textures"], author: "UITeam", desc: "界面材质与布局全面翻新。" },
  { title: "Controller Support", tags: ["Build 41", "Interface", "QoL"], author: "PadTeam", desc: "完善手柄操作与径向菜单。" },
  { title: "Server Browser+", tags: ["Build 41", "Multiplayer", "Interface"], author: "NetTeam", desc: "服务器浏览器增强：筛选与收藏。" },
  { title: "Admin Tools", tags: ["Build 41", "Multiplayer", "Misc"], author: "NetTeam", desc: "管理员常用指令面板。" },
  { title: "Save Backup", tags: ["Build 41", "Misc", "QoL"], author: "BackupTeam", desc: "存档自动备份与回滚。" },
  { title: "Build 42 Animals", tags: ["Build 42", "Animals", "WIP"], author: "WildTeam", desc: "Build 42 野生动物扩展（测试中）。" },
  { title: "Knox County Radio", tags: ["Build 41", "Audio", "Pop Culture"], author: "RadioTeam", desc: "诺克斯县电台：新增频道与节目。" },
  { title: "Literature Collection", tags: ["Build 41", "Literature", "Items"], author: "BookTeam", desc: "上百本可阅读书籍与技能书。" },
  { title: "Silly Hats", tags: ["Build 41", "Clothing/Armor", "Silly/Fun"], author: "FunTeam", desc: "搞怪帽子合集。" },
];

export function buildWorkshopItems(): WorkshopItem[] {
  return WORKSHOP_SEEDS.map((seed, index) => {
    const rand = seededRandom(hashString(seed.title));
    const id = `${2600000000 + index * 7919 + Math.floor(rand() * 1000)}`;
    const subscriptions = Math.floor(2000 + rand() * 480000);
    const views = subscriptions * (4 + Math.floor(rand() * 8));
    const created = NOW_SEC - Math.floor(120 + rand() * 1600) * DAY;
    const updated = Math.max(created, NOW_SEC - Math.floor(rand() * 90) * DAY);
    return {
      id,
      title: seed.title,
      shortDescription: seed.desc,
      previewUrl: workshopPreviewUrl(id, seed.title),
      subscriptions,
      favorited: Math.floor(subscriptions * (0.1 + rand() * 0.3)),
      views,
      starRating: Math.round((3.2 + rand() * 1.8) * 100) / 100,
      totalVotes: Math.floor(subscriptions * (0.02 + rand() * 0.08)),
      fileSize: `${Math.floor(1024 * 1024 * (0.4 + rand() * 260))}`,
      timeCreated: created,
      timeUpdated: updated,
      numComments: Math.floor(rand() * 2400),
      tags: seed.tags,
      creatorId: `7656119${String(8000000000 + Math.floor(rand() * 999999999)).slice(0, 10)}`,
      creatorName: seed.author,
      fileUrl: `https://steamcommunity.com/sharedfiles/filedetails/?id=${id}`,
    };
  });
}

export const RESOURCE_SOURCES = [
  { value: "CurseForge", label: "CurseForge" },
  { value: "Modrinth", label: "Modrinth" },
];

export const RESOURCE_TAGS: Record<string, string[]> = {
  CurseForge: ["All", "Fantasy", "Realistic", "Vanilla"],
  Modrinth: [
    "All", "cartoon", "cursed", "fantasy", "realistic", "semi-realistic",
    "vanilla-like", "atmosphere", "bloom", "colored-lighting", "foliage",
    "path-tracing", "pbr", "reflections", "shadows", "potato", "low", "medium",
    "high", "screenshot",
  ],
};

export const RESOURCE_SORT_OPTIONS: Record<string, Array<{ value: string; label: string }>> = {
  CurseForge: [
    { value: "Popularity", label: "热度" },
    { value: "A-Z", label: "名称" },
    { value: "Latest update", label: "最近更新" },
    { value: "Creation date", label: "创建时间" },
    { value: "Total downloads", label: "下载量" },
  ],
  Modrinth: [
    { value: "relevance", label: "相关性" },
    { value: "downloads", label: "下载量" },
    { value: "follows", label: "关注量" },
    { value: "updated", label: "最近更新" },
    { value: "newest", label: "最新发布" },
  ],
};

export const MINECRAFT_VERSIONS = [
  "1.21.10", "1.21.8", "1.21.5", "1.21.4", "1.21.1", "1.20.6", "1.20.4",
  "1.20.1", "1.19.4", "1.19.2", "1.18.2", "1.17.1", "1.16.5", "1.15.2",
  "1.14.4", "1.13.2", "1.12.2", "1.11.2", "1.10.2", "1.9.4", "1.8.9", "1.7.10",
].map((value) => ({ value, label: value }));

type ShaderSeed = { name: string; author: string; tags: string[]; desc: string; sources: string[] };

const SHADER_SEEDS: ShaderSeed[] = [
  { name: "Complementary Shaders - Reimagined", author: "EminGT", tags: ["realistic", "atmosphere", "pbr", "shadows", "high"], desc: "画面与性能兼顾的全能光影，重制版风格更鲜明。", sources: ["Modrinth", "CurseForge"] },
  { name: "Complementary Shaders - Unbound", author: "EminGT", tags: ["realistic", "atmosphere", "colored-lighting", "high"], desc: "Complementary 的无束缚版本：更自由的色彩与云效。", sources: ["Modrinth", "CurseForge"] },
  { name: "BSL Shaders", author: "CaptTatsu", tags: ["semi-realistic", "bloom", "foliage", "medium"], desc: "柔和泛光与暖色调，经典老牌光影。", sources: ["Modrinth", "CurseForge"] },
  { name: "Sildur's Vibrant Shaders", author: "Sildur", tags: ["fantasy", "bloom", "colored-lighting", "medium"], desc: "高饱和鲜艳风格，从 Potato 到 Extreme 多档位。", sources: ["Modrinth", "CurseForge"] },
  { name: "Chocapic13's Shaders", author: "Chocapic13", tags: ["realistic", "shadows", "atmosphere", "high"], desc: "光影先驱之一，体积光与阴影表现出色。", sources: ["Modrinth", "CurseForge"] },
  { name: "MakeUp - Ultra Fast", author: "Fayer3", tags: ["potato", "low", "vanilla-like"], desc: "极低配置也能流畅运行的轻量光影。", sources: ["Modrinth", "CurseForge"] },
  { name: "Potato Shaders", author: "RRe36", tags: ["potato", "low", "vanilla-like"], desc: "为核显与老显卡准备的极简光影。", sources: ["Modrinth"] },
  { name: "Vanilla Plus Shaders", author: "RRe36", tags: ["vanilla-like", "medium", "shadows"], desc: "保留原版味道的轻度增强。", sources: ["Modrinth", "CurseForge"] },
  { name: "Insanity Shader", author: "EminGT", tags: ["fantasy", "cursed", "colored-lighting"], desc: "浓烈到近乎疯狂的色彩风格。", sources: ["Modrinth"] },
  { name: "Nostalgia Shader", author: "RRe36", tags: ["vanilla-like", "retro", "low"], desc: "复刻早期光影的怀旧质感。", sources: ["Modrinth"] },
  { name: "AstraLex Shaders", author: "LexBoosT", tags: ["fantasy", "atmosphere", "bloom", "high"], desc: "星空与极光见长的梦幻风格。", sources: ["Modrinth", "CurseForge"] },
  { name: "Photon Shaders", author: "SixthSurge", tags: ["realistic", "atmosphere", "pbr", "high"], desc: "物理倾向的大气与光照模型。", sources: ["Modrinth"] },
  { name: "Bliss Shaders", author: "X0nk", tags: ["fantasy", "atmosphere", "colored-lighting", "high"], desc: "宁静梦幻的天空与云海。", sources: ["Modrinth"] },
  { name: "Miniature Shader", author: "RRe36", tags: ["vanilla-like", "low", "cartoon"], desc: "微缩模型般的可爱画风。", sources: ["Modrinth"] },
  { name: "Super Duper Vanilla Shaders", author: "FlameRenderStudios", tags: ["vanilla-like", "medium", "shadows"], desc: "原版增强：阴影、水面与泛光。", sources: ["Modrinth", "CurseForge"] },
  { name: "Rethinking Voxels", author: "Gri573", tags: ["path-tracing", "realistic", "high"], desc: "体素化路径追踪，彩色光照反弹。", sources: ["Modrinth"] },
  { name: "Solas Shaders", author: "Septonious", tags: ["fantasy", "atmosphere", "bloom", "high"], desc: "极光、星云与戏剧化天空。", sources: ["Modrinth"] },
  { name: "Arc Shaders", author: "SpacEagle17", tags: ["semi-realistic", "medium", "foliage"], desc: "轻盈通透的日常风格。", sources: ["Modrinth"] },
  { name: "SEUS Renewed", author: "Sonic Ether", tags: ["Realistic", "Fantasy"], desc: "经典电影级光影的重制版本。", sources: ["CurseForge"] },
  { name: "SEUS PTGI", author: "Sonic Ether", tags: ["Realistic"], desc: "实验性路径追踪全局光照。", sources: ["CurseForge"] },
  { name: "Continuum Shaders", author: "ContinuumTeam", tags: ["Realistic", "Fantasy"], desc: "面向截图与影视级渲染的重量级光影。", sources: ["CurseForge"] },
  { name: "KUDA Shaders", author: "KUDA", tags: ["Realistic", "Vanilla"], desc: "自然光照与柔和阴影。", sources: ["CurseForge"] },
  { name: "Enhanced Default", author: "Bogdan", tags: ["Vanilla"], desc: "原版画面轻度增强，几乎零开销。", sources: ["CurseForge"] },
  { name: "Faithful Shaders", author: "FaithfulTeam", tags: ["Vanilla", "Fantasy"], desc: "忠实原版风格的柔和光影。", sources: ["CurseForge"] },
];

export function buildResourceItems(): ResourceItem[] {
  const items: ResourceItem[] = [];
  for (const seed of SHADER_SEEDS) {
    for (const source of seed.sources) {
      const rand = seededRandom(hashString(`${source}-${seed.name}`));
      const id = `${source === "Modrinth" ? "mr" : "cf"}-${hashString(seed.name).toString(36)}`;
      const tags = seed.tags.filter((tag) =>
        source === "Modrinth" ? tag === tag.toLowerCase() : tag === tag[0].toUpperCase() + tag.slice(1),
      );
      items.push({
        id,
        name: seed.name,
        description: seed.desc,
        iconUrl: resourceIconUrl(id, seed.name),
        iconFallbackUrl: null,
        tags: tags.length > 0 ? tags : source === "Modrinth" ? ["vanilla-like"] : ["Vanilla"],
        lastUpdated: new Date((NOW_SEC - Math.floor(rand() * 200) * DAY) * 1000).toISOString(),
        downloads: Math.floor(10000 + rand() * 9000000),
        source,
        websiteUrl: source === "Modrinth" ? `https://modrinth.com/shader/${id}` : `https://www.curseforge.com/minecraft/shaders/${id}`,
        author: seed.author,
        resourceType: "shader",
      });
    }
  }
  return items;
}

/* ---------- 开发者新闻 ---------- */

type NewsSeed = { gid: string; title: string; titleZh: string; daysAgo: number; author: string; feed: string; paragraphs: Array<[string, string]> };

const NEWS_SEEDS: NewsSeed[] = [
  {
    gid: "1763000001", title: "Build 42.13.2 - Stable Release", titleZh: "Build 42.13.2 —— 正式版发布", daysAgo: 2, author: "The Indie Stone", feed: "Project Zomboid News",
    paragraphs: [
      ["Build 42.13.2 is now live on the stable branch. This update focuses on stability fixes reported by the community over the past two weeks.", "Build 42.13.2 现已在稳定分支上线。本次更新集中修复了社区过去两周反馈的稳定性问题。"],
      ["Animal husbandry received another pass: feeding troughs now correctly attract nearby animals, and the new barn structures spawn with sensible loot tables.", "畜牧系统再次打磨：饲料槽现在能正确吸引附近动物，新增谷仓建筑的战利品表也更加合理。"],
      ["As always, please back up your saves before updating, and report any regressions on the bug tracker.", "一如既往，更新前请备份存档，发现问题请到缺陷追踪器反馈。"],
    ],
  },
  {
    gid: "1763000002", title: "Multiplayer Testing Branch Update", titleZh: "多人测试分支更新", daysAgo: 6, author: "The Indie Stone", feed: "Project Zomboid News",
    paragraphs: [
      ["The multiplayer test branch has been updated with the latest Build 42 content. Server owners should update both server and client builds together.", "多人测试分支已同步最新的 Build 42 内容。服主请同时更新服务端与客户端版本。"],
      ["We fixed a desync issue affecting vehicle passengers and improved chunk streaming performance on busy servers.", "修复了影响车辆乘客的不同步问题，并改善了高负载服务器的区块流送性能。"],
    ],
  },
  {
    gid: "1763000003", title: "The Modding Expo - November Highlights", titleZh: "模组博览会 —— 十一月精选", daysAgo: 10, author: "The Indie Stone", feed: "Modding News",
    paragraphs: [
      ["This month we spotlight ten outstanding mods from the workshop, ranging from sprawling new maps to subtle quality-of-life improvements.", "本月我们精选了创意工坊的十个优秀模组，从大型新地图到细致的体验改进都有涵盖。"],
      ["Mod authors can submit their work for the next expo through the community form linked below.", "模组作者可通过下方社区表单提交作品参加下一届博览会。"],
    ],
  },
  {
    gid: "1763000004", title: "Build 42.13.1 - Hotfix Notes", titleZh: "Build 42.13.1 —— 热修复说明", daysAgo: 15, author: "The Indie Stone", feed: "Project Zomboid News",
    paragraphs: [
      ["A small hotfix addressing a crash when loading saves that contained certain crafted items, plus a fix for the new flashlight shadows.", "小型热修复：解决加载含特定制作物品的存档时的崩溃，并修复新手电筒阴影问题。"],
    ],
  },
  {
    gid: "1763000005", title: "Crafting Deep Dive - Blacksmithing", titleZh: "制作系统深潜 —— 锻造", daysAgo: 21, author: "The Indie Stone", feed: "Build 42 Updates",
    paragraphs: [
      ["Blacksmithing is one of the deepest crafting trees in Build 42. In this post we walk through the anvil workflow, tempering, and tool durability.", "锻造是 Build 42 最有深度的制作线之一。本文介绍铁砧流程、淬火与工具耐久机制。"],
      ["Expect further balancing passes as we gather telemetry from the stable branch.", "我们会持续收集稳定分支数据，进行后续平衡调整。"],
    ],
  },
  {
    gid: "1763000006", title: "Community Spotlight - Riverside Stories", titleZh: "社区聚焦 —— 河畔镇故事", daysAgo: 28, author: "The Indie Stone", feed: "Community",
    paragraphs: [
      ["Players shared their most memorable Riverside runs this month. We collected a few of the best stories and screenshots.", "本月玩家分享了最难忘的河畔镇开局。我们收集了其中精彩的故事与截图。"],
    ],
  },
  {
    gid: "1763000007", title: "Audio Update - New Ambient Tracks", titleZh: "音频更新 —— 新环境音乐", daysAgo: 35, author: "The Indie Stone", feed: "Build 42 Updates",
    paragraphs: [
      ["Nine new ambient tracks have been added to the rotation, covering dawn, storms, and the deep night.", "新增九首环境音乐，覆盖黎明、暴风雨与深夜场景。"],
    ],
  },
  {
    gid: "1763000008", title: "Known Issues - Build 42.13", titleZh: "已知问题 —— Build 42.13", daysAgo: 40, author: "The Indie Stone", feed: "Project Zomboid News",
    paragraphs: [
      ["A running list of known issues in the 42.13 line, with workarounds where available. This post is updated as fixes land.", "42.13 系列已知问题清单，附可用的临时解决办法。修复落地后会持续更新。"],
    ],
  },
];

export function buildNews(): { items: DeveloperNewsItem[]; translations: Record<string, string> } {
  const translations: Record<string, string> = {};
  const items = NEWS_SEEDS.map((seed) => {
    const titleSid = `news-${seed.gid}-title`;
    translations[titleSid] = seed.titleZh;
    const html = seed.paragraphs
      .map(([en, zh], index) => {
        const sid = `news-${seed.gid}-p${index}`;
        translations[sid] = zh;
        return `<p><span data-sid="${sid}" class="i18n-pending">${en}</span></p>`;
      })
      .join("");
    return {
      gid: seed.gid,
      title: seed.title,
      url: `https://projectzomboid.com/blog/news/${seed.gid}/`,
      date: NOW_SEC - seed.daysAgo * DAY,
      author: seed.author,
      feedLabel: seed.feed,
      contentsHtml: html,
      titleSid,
    };
  });
  return { items, translations };
}

/* ---------- 光影包配置（read_shaderpack_config） ---------- */

const SHADER_OPTION_DEFS = [
  { name: "shadowMapResolution", label: "阴影贴图分辨率", comment: "更高的分辨率让阴影边缘更锐利，但更耗显存。", defaultValue: "2048", slider: true, values: ["512", "1024", "2048", "4096", "8192"] },
  { name: "shadowDistance", label: "阴影距离", comment: "阴影渲染的最大距离。", defaultValue: "128.0", slider: true, values: ["64.0", "96.0", "128.0", "192.0", "256.0"] },
  { name: "volumetricLighting", label: "体积光", comment: "上帝光 / 光柱效果。", defaultValue: "true", slider: false, values: ["true", "false"] },
  { name: "bloom", label: "泛光", comment: "高亮区域的柔光溢出。", defaultValue: "true", slider: false, values: ["true", "false"] },
  { name: "motionBlur", label: "运动模糊", comment: "镜头移动时的拖影。", defaultValue: "false", slider: false, values: ["true", "false"] },
  { name: "waterRefraction", label: "水面折射", comment: "透过水面的折射效果。", defaultValue: "true", slider: false, values: ["true", "false"] },
  { name: "cloudQuality", label: "云质量", comment: "体积云的采样档位。", defaultValue: "Medium", slider: false, values: ["Off", "Low", "Medium", "High", "Ultra"], valueLabels: [{ value: "Off", label: "关闭" }, { value: "Low", label: "低" }, { value: "Medium", label: "中" }, { value: "High", label: "高" }, { value: "Ultra", label: "极致" }] },
  { name: "ambientOcclusion", label: "环境光遮蔽", comment: "缝隙与接触面的软阴影。", defaultValue: "true", slider: false, values: ["true", "false"] },
  { name: "sunPathRotation", label: "太阳轨迹倾角", comment: "太阳运行轨迹的倾斜角度。", defaultValue: "0.0", slider: true, values: ["-40.0", "-20.0", "0.0", "20.0", "40.0"] },
  { name: "colorGrading", label: "调色风格", comment: "整体色调倾向。", defaultValue: "Natural", slider: false, values: ["Natural", "Warm", "Cold", "Vivid"], valueLabels: [{ value: "Natural", label: "自然" }, { value: "Warm", label: "暖色" }, { value: "Cold", label: "冷色" }, { value: "Vivid", label: "鲜艳" }] },
];

const SHADER_PROFILES = [
  { name: "Low", label: "低配", tokens: [{ option: "shadowMapResolution", value: "512" }, { option: "shadowDistance", value: "64.0" }, { option: "volumetricLighting", value: "false" }, { option: "cloudQuality", value: "Low" }, { option: "ambientOcclusion", value: "false" }] },
  { name: "Medium", label: "中配", tokens: [{ option: "shadowMapResolution", value: "1024" }, { option: "shadowDistance", value: "96.0" }, { option: "volumetricLighting", value: "true" }, { option: "cloudQuality", value: "Medium" }] },
  { name: "High", label: "高配", tokens: [{ option: "shadowMapResolution", value: "2048" }, { option: "shadowDistance", value: "128.0" }, { option: "volumetricLighting", value: "true" }, { option: "cloudQuality", value: "High" }, { option: "bloom", value: "true" }] },
  { name: "Ultra", label: "极致", tokens: [{ option: "shadowMapResolution", value: "8192" }, { option: "shadowDistance", value: "256.0" }, { option: "volumetricLighting", value: "true" }, { option: "cloudQuality", value: "Ultra" }, { option: "motionBlur", value: "true" }] },
];

export function buildShaderpackConfig(
  packName: string,
  lang: string | null,
  saved: { packName: string; profile: string | null; values: Record<string, string> } | null,
): ShaderpackConfigInfo {
  const packId = packName.replace(/\.zip$/i, "").replace(/[^A-Za-z0-9]+/g, "_").toLowerCase();
  const useZh = (lang ?? "zh_CN").startsWith("zh");
  return {
    packName,
    packId,
    packIdMatched: true,
    lang: useZh ? "zh_CN" : "en_US",
    availableLangs: ["en_US", "zh_CN"],
    screens: [
      {
        name: "screen", label: useZh ? "主菜单" : "Main", columns: 2,
        tokens: [
          { kind: "option", name: "shadowMapResolution" },
          { kind: "option", name: "shadowDistance" },
          { kind: "option", name: "volumetricLighting" },
          { kind: "option", name: "bloom" },
          { kind: "screen", name: "Atmosphere" },
          { kind: "screen", name: "Water" },
          { kind: "option", name: "motionBlur" },
          { kind: "option", name: "ambientOcclusion" },
          { kind: "profile", name: null },
          { kind: "empty", name: null },
        ],
      },
      {
        name: "Atmosphere", label: useZh ? "大气" : "Atmosphere", columns: 2,
        tokens: [
          { kind: "option", name: "cloudQuality" },
          { kind: "option", name: "sunPathRotation" },
          { kind: "option", name: "colorGrading" },
          { kind: "empty", name: null },
        ],
      },
      {
        name: "Water", label: useZh ? "水面" : "Water", columns: 2,
        tokens: [
          { kind: "option", name: "waterRefraction" },
          { kind: "empty", name: null },
        ],
      },
    ],
    profiles: SHADER_PROFILES.map((profile) => ({
      name: profile.name,
      label: useZh ? profile.label : profile.name,
      tokens: profile.tokens,
    })),
    options: SHADER_OPTION_DEFS.map((def) => ({
      name: def.name,
      label: useZh ? def.label : null,
      comment: useZh ? def.comment : null,
      defaultValue: def.defaultValue,
      slider: def.slider,
      values: def.values,
      valueLabels: (def.valueLabels ?? []).map((entry) => ({ value: entry.value, label: useZh ? entry.label : entry.value })),
      liveValue: saved?.values[def.name] ?? null,
    })),
    liveProfile: saved?.profile ?? null,
    saved,
  };
}