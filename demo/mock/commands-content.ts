/** 内容类命令：创意工坊、资源中心、开发者新闻、版本库。 */
import { delay } from "./bus";
import {
  MINECRAFT_VERSIONS, RESOURCE_SORT_OPTIONS, RESOURCE_SOURCES, RESOURCE_TAGS,
  WORKSHOP_SORT_OPTIONS, WORKSHOP_TAGS, buildShaderpackConfig,
} from "./data-content";
import { INSTALL_PATH } from "./data";
import {
  activeVersionId, game, gameVersions, modPacks, news, pendingChanges, resourceItems,
  settings, versionStorePath, workshopItems, buildModVersionRecords, buildModVersionTargets,
} from "./state";
import { operationRunning, requestOperationCancel, startGameVersionOperation, startModVersionOperation, downloadShaderFile } from "./operations";
import type { ResourceFile, ResourceVersionPack, WorkshopItem } from "../../src/app/types";
import recommendFeed from "../../docs/promo/release-page/recommend.json";

const DAY = 86400;
const NOW_SEC = Math.floor(Date.now() / 1000);

/* ---------- 创意工坊 ---------- */

export async function browseWorkshop(args: { filters?: Record<string, unknown> }): Promise<unknown> {
  const filters = (args.filters ?? {}) as {
    browsesort?: string; days?: number; searchText?: string; page?: number;
    numPerPage?: number; requiredTags?: string[]; excludedTags?: string[];
  };
  await delay(450 + Math.random() * 450);
  const searchText = (filters.searchText ?? "").trim().toLowerCase();
  const requiredTags = filters.requiredTags ?? [];
  const excludedTags = filters.excludedTags ?? [];
  const days = filters.days ?? 7;
  let items = workshopItems.filter((item) => {
    if (searchText && !`${item.title} ${item.shortDescription} ${item.creatorName}`.toLowerCase().includes(searchText)) return false;
    if (requiredTags.length > 0 && !requiredTags.every((tag) => item.tags.includes(tag))) return false;
    if (excludedTags.some((tag) => item.tags.includes(tag))) return false;
    if (filters.browsesort === "trend" && item.timeUpdated < NOW_SEC - days * DAY) return false;
    return true;
  });
  const sort = filters.browsesort ?? "trend";
  items = items.slice().sort((a, b) => {
    switch (sort) {
      case "mostrecent": return b.timeCreated - a.timeCreated;
      case "lastupdated": return b.timeUpdated - a.timeUpdated;
      case "totaluniquesubscribers": return b.subscriptions - a.subscriptions;
      case "toprated": return b.starRating - a.starRating;
      default: return b.subscriptions * (1 + (b.timeUpdated - a.timeUpdated) / (365 * DAY)) - a.subscriptions * (1 + (a.timeUpdated - b.timeUpdated) / (365 * DAY));
    }
  });
  const numPerPage = filters.numPerPage ?? 30;
  const totalCount = items.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / numPerPage));
  const currentPage = Math.min(Math.max(1, filters.page ?? 1), totalPages);
  const start = (currentPage - 1) * numPerPage;
  return {
    items: items.slice(start, start + numPerPage),
    meta: { currentPage, totalPages, totalCount },
    steamUrl: "https://steamcommunity.com/app/108600/workshop/",
  };
}

export async function workshopItemDetail(args: { id?: string; language?: string }): Promise<unknown> {
  await delay(350 + Math.random() * 350);
  const item = workshopItems.find((entry) => entry.id === String(args.id ?? ""));
  if (!item) throw new Error("找不到该创意工坊物品。");
  const language = args.language ?? "zh-CN";
  const sid = (suffix: string) => `ws-${item.id}-${suffix}`;
  const paragraphs: Array<[string, string]> = [
    [
      `${item.title} is a community mod for Project Zomboid, created by ${item.creatorName}. Categories: ${item.tags.join(", ")}.`,
      `${item.title} 是一个 Project Zomboid 社区模组，作者 ${item.creatorName}。分类：${item.tags.join("、")}。`,
    ],
    [
      "Installation: subscribe on the Steam Workshop, then enable the mod in PZ Manager. Requires the latest stable build.",
      "安装方法：在 Steam 创意工坊订阅，然后在 PZ Manager 中启用。需要最新稳定版游戏。",
    ],
    [
      "Please report bugs in the comments section. Compatibility with other mods may vary; load order matters for framework mods.",
      "请在评论区反馈问题。与其他模组的兼容性视具体情况而定；框架类模组请注意加载顺序。",
    ],
  ];
  const wantTranslation = language.startsWith("zh");
  const translationJobs = wantTranslation
    ? [
        { sid: sid("title"), text: item.title },
        ...paragraphs.map(([text], index) => ({ sid: sid(`p${index}`), text })),
      ]
    : [];
  const descriptionHtml = paragraphs
    .map(([text], index) => `<p><span data-sid="${sid(`p${index}`)}" class="i18n-pending">${text}</span></p>`)
    .join("") + `<p><b>File size:</b> ${(Number(item.fileSize) / 1024 / 1024).toFixed(1)} MB · <b>Updated:</b> ${new Date(item.timeUpdated * 1000).toLocaleDateString()}</p>`;
  return {
    id: item.id,
    title: item.title,
    titleSid: sid("title"),
    descriptionHtml,
    previewUrl: item.previewUrl,
    fileUrl: item.fileUrl,
    subscriptions: item.subscriptions,
    timeCreated: item.timeCreated,
    timeUpdated: item.timeUpdated,
    fileSize: item.fileSize,
    tags: item.tags,
    creatorId: item.creatorId,
    translationJobs,
    language,
    __translations: Object.fromEntries([
      [sid("title"), item.title],
      ...paragraphs.map(([, zh], index) => [sid(`p${index}`), zh]),
    ]),
  };
}

const detailTranslationCache = new Map<string, Record<string, string>>();
export function cacheDetailTranslations(id: string, table: Record<string, string>): void {
  detailTranslationCache.set(id, table);
}

/* ---------- 资源中心 ---------- */

const resourceGameVersions = new Map<string, string[]>();
for (const item of resourceItems) {
  const start = item.id.length % 6;
  resourceGameVersions.set(item.id, MINECRAFT_VERSIONS.slice(start, start + 8).map((entry) => entry.value));
}

export async function fetchShaderResources(args: { query?: Record<string, unknown> }): Promise<unknown> {
  const query = (args.query ?? {}) as {
    searchQuery?: string; gameVersion?: string; selectedTag?: string; sortBy?: string;
    downloadSource?: string; page?: number; pageSize?: number;
  };
  await delay(400 + Math.random() * 400);
  const source = query.downloadSource ?? "Modrinth";
  const search = (query.searchQuery ?? "").trim().toLowerCase();
  const gameVersion = query.gameVersion ?? "All";
  const tag = query.selectedTag ?? "All";
  let items = resourceItems.filter((item) => {
    if (item.source !== source) return false;
    if (search && !`${item.name} ${item.description} ${item.author}`.toLowerCase().includes(search)) return false;
    if (gameVersion !== "All" && !(resourceGameVersions.get(item.id) ?? []).includes(gameVersion)) return false;
    if (tag !== "All" && !item.tags.includes(tag)) return false;
    return true;
  });
  const sortBy = query.sortBy ?? "relevance";
  items = items.slice().sort((a, b) => {
    switch (sortBy) {
      case "A-Z": return a.name.localeCompare(b.name);
      case "updated":
      case "Latest update": return b.lastUpdated.localeCompare(a.lastUpdated);
      case "newest":
      case "Creation date": return a.id.localeCompare(b.id);
      case "follows": return (b.downloads % 9973) - (a.downloads % 9973);
      default: return b.downloads - a.downloads;
    }
  });
  const pageSize = query.pageSize ?? 20;
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(Math.max(1, query.page ?? 1), totalPages);
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), total, page, pageSize };
}

export async function fetchShaderResourceFiles(args: { resourceId?: string; downloadSource?: string }): Promise<ResourceVersionPack[]> {
  await delay(300 + Math.random() * 300);
  const item = resourceItems.find((entry) => entry.id === String(args.resourceId ?? ""));
  if (!item) throw new Error("找不到该资源。");
  const versions = resourceGameVersions.get(item.id) ?? ["1.21.1"];
  const groups: Array<{ name: string; versions: string[] }> = [
    { name: "1.21.x", versions: versions.filter((v) => v.startsWith("1.21")) },
    { name: "1.20.x", versions: versions.filter((v) => v.startsWith("1.20")) },
    { name: "1.19.x 及更早", versions: versions.filter((v) => !v.startsWith("1.21") && !v.startsWith("1.20")) },
  ].filter((group) => group.versions.length > 0);
  const baseName = item.name.replace(/[^A-Za-z0-9]+/g, "-").toLowerCase();
  return groups.map((group, groupIndex) => ({
    name: group.name,
    items: group.versions.slice(0, 3).map((version, fileIndex): ResourceFile => ({
      resourceId: item.id,
      name: `${item.name} v${5 - groupIndex}.${2 - fileIndex}`,
      releaseType: fileIndex === 0 ? "Release" : "Beta",
      downloads: Math.floor(item.downloads / (groupIndex + 1) / (fileIndex + 2)),
      fileDate: new Date((NOW_SEC - (groupIndex * 30 + fileIndex * 9) * DAY) * 1000).toISOString(),
      downloadUrl: `https://cdn.example.invalid/${baseName}/${version}/${baseName}-v${5 - groupIndex}.${2 - fileIndex}.zip`,
      fallbackDownloadUrls: [],
      fileName: `${baseName}-v${5 - groupIndex}.${2 - fileIndex}-${version}.zip`,
      gameVersions: [version],
      loaders: ["Iris", "OptiFine"],
    })),
  }));
}

/* ---------- 开发者新闻 / 翻译 ---------- */

export async function fetchDeveloperNews(args: { count?: number; language?: string; onlyGid?: string | null }): Promise<unknown> {
  await delay(500 + Math.random() * 500);
  const language = args.language ?? "zh-CN";
  let items = news.items;
  if (args.onlyGid) items = items.filter((item) => item.gid === args.onlyGid);
  items = items.slice(0, args.count ?? 20);
  const wantTranslation = language.startsWith("zh");
  const translationJobs = wantTranslation
    ? items.flatMap((item) => [
        { sid: item.titleSid, text: item.title },
        ...Array.from(item.contentsHtml.matchAll(/data-sid="([^"]+)"[^>]*>([\s\S]*?)<\/span>/g)).map((match) => ({
          sid: match[1], text: match[2],
        })),
      ])
    : [];
  return { appId: 108600, items, language, translationJobs };
}

export async function translateNewsBatch(args: { jobs?: Array<{ sid: string; text: string }>; language?: string }): Promise<Array<{ sid: string; text: string; engine: string }>> {
  await delay(250 + Math.random() * 450);
  const jobs = args.jobs ?? [];
  const language = args.language ?? "zh-CN";
  const engine = settings.translationEngine === "auto" ? "google" : settings.translationEngine ?? "google";
  return jobs.map((job) => {
    const detailKey = job.sid.replace(/-(p\d+|title)$/, "");
    const known = news.translations[job.sid] ?? detailTranslationCache.get(detailKey)?.[job.sid];
    if (language.startsWith("zh")) {
      return { sid: job.sid, text: known ?? `〔演示翻译〕${job.text}`, engine: known ? engine : "google" };
    }
    return { sid: job.sid, text: job.text, engine: "none" };
  });
}

/* ---------- UP 推荐 ---------- */

export async function fetchUpRecommendations(): Promise<unknown> {
  await delay(420 + Math.random() * 380);
  // 演示直接复用官网的 recommend.json，避免演示数据与真实推荐脱节。
  return recommendFeed;
}


/* ---------- 版本库 ---------- */

export function versionStatus(): unknown {
  const pendingTotal = pendingChanges.added + pendingChanges.removed + pendingChanges.modified;
  return {
    gamePath: INSTALL_PATH,
    storePath: versionStorePath(),
    storeExists: true,
    steamBuildId: "19412230",
    branch: "public",
    lastCapturedBuildId: "19412230",
    steamUpdatePending: false,
    versions: gameVersions,
    currentMatch: {
      kind: activeVersionId ? "hash" : "unknown",
      versionId: activeVersionId,
      candidates: [],
      checkedHashes: true,
      message: "",
    },
    pendingChanges: pendingTotal > 0 ? { ...pendingChanges } : null,
    activeVersionId,
    operationRunning: operationRunning(),
  };
}

export function modVersionStatus(rootPath: string): unknown {
  const target = buildModVersionTargets().find((entry) => entry.rootPath === rootPath);
  if (!target) throw new Error("找不到该模组的版本库。");
  const versions = buildModVersionRecords(target);
  return {
    target,
    storePath: `${versionStorePath()}\\mods\\${target.key}`,
    versions,
    currentMatch: {
      kind: target.versionCount > 0 ? "hash" : "none",
      versionId: target.latestVersionId,
      candidates: [],
      checkedHashes: target.versionCount > 0,
      message: "",
    },
    pendingChanges: target.versionCount > 0 ? { added: 0, removed: 0, modified: 2 } : null,
    operationRunning: operationRunning(),
  };
}

const GAME_VERSION_COMMANDS = new Set([
  "start_version_snapshot", "start_version_capture", "start_version_verify",
  "start_version_restore", "start_version_rebase", "delete_version", "delete_version_through",
]);
const MOD_VERSION_COMMANDS = new Set([
  "start_mod_version_snapshot", "start_mod_version_capture", "start_mod_version_verify",
  "start_mod_version_restore", "start_mod_version_rebase", "delete_mod_version", "delete_mod_version_through",
  "start_mod_version_save_all", "start_mod_version_save_changes", "start_mod_version_restore_pack",
]);

export const contentCommands: Record<string, (args: Record<string, unknown>) => Promise<unknown>> = {
  browse_workshop: browseWorkshop,
  workshop_options: async () => {
    await delay(120);
    return { sortOptions: WORKSHOP_SORT_OPTIONS, tags: WORKSHOP_TAGS };
  },
  fetch_workshop_item_detail: async (args) => {
    const detail = (await workshopItemDetail(args)) as Record<string, unknown> & { __translations?: Record<string, string> };
    if (detail.__translations) {
      cacheDetailTranslations(`ws-${String(args.id ?? "")}`, detail.__translations);
      delete detail.__translations;
    }
    return detail;
  },
  resource_options: async () => {
    await delay(120);
    return { sources: RESOURCE_SOURCES, tags: RESOURCE_TAGS, sortOptions: RESOURCE_SORT_OPTIONS };
  },
  fetch_minecraft_versions: async () => {
    await delay(200);
    return MINECRAFT_VERSIONS;
  },
  fetch_shader_resources: fetchShaderResources,
  fetch_shader_resource_files: fetchShaderResourceFiles,
  download_shader_file: async (args) => downloadShaderFile(args as unknown as { downloadId: string; url: string; fileName: string; directory: string; threads: number }),
  fetch_developer_news: fetchDeveloperNews,
  translate_developer_news_batch: translateNewsBatch,
  fetch_up_recommendations: fetchUpRecommendations,

  get_version_status: async () => {
    await delay(200 + Math.random() * 200);
    return versionStatus();
  },
  get_active_version_label: async () => {
    await delay(80);
    return gameVersions.find((version) => version.id === activeVersionId)?.label ?? null;
  },
  get_version_store_path: async () => versionStorePath(),
  save_version_store_path: async (args) => {
    settings.versionStorePath = String(args.path ?? "").trim() || null;
  },
  rename_version: async (args) => {
    await delay(150);
    const record = gameVersions.find((version) => version.id === String(args.versionId ?? ""));
    if (!record) throw new Error("找不到该版本。");
    const label = String(args.label ?? "").trim();
    if (!label) throw new Error("版本名称不能为空。");
    record.label = label;
    return `已重命名为「${label}」。`;
  },
  save_version_parallel: async (args) => { settings.versionParallel = Boolean(args.enabled); },
  save_version_include_mods: async (args) => { settings.versionIncludeMods = Boolean(args.enabled); },
  save_version_system_drive_notice_dismissed: async (args) => { settings.versionSystemDriveNoticeDismissed = Boolean(args.dismissed); },
  cancel_version_operation: async () => { requestOperationCancel(); },
  is_project_zomboid_running: async () => game.running,

  list_mod_version_targets: async () => {
    await delay(180);
    return buildModVersionTargets();
  },
  list_mod_version_packs: async () => {
    await delay(150);
    return modPacks.slice().sort((a, b) => b.createdAt - a.createdAt);
  },
  get_mod_version_status: async (args) => {
    await delay(200);
    return modVersionStatus(String(args.rootPath ?? ""));
  },
  rename_mod_version_pack: async (args) => {
    await delay(120);
    const pack = modPacks.find((entry) => entry.id === String(args.packId ?? ""));
    if (!pack) throw new Error("找不到该整合包。");
    pack.label = String(args.label ?? "").trim() || pack.label;
    return `已重命名为「${pack.label}」。`;
  },
  delete_mod_version_pack: async (args) => {
    await delay(150);
    const index = modPacks.findIndex((entry) => entry.id === String(args.packId ?? ""));
    if (index < 0) throw new Error("找不到该整合包。");
    const [removed] = modPacks.splice(index, 1);
    return `已删除「${removed.label}」。`;
  },
};

/** 动态版本操作命令统一入口（返回 operationId，进度走事件）。 */
export async function runVersionCommand(command: string, args: Record<string, unknown>): Promise<number> {
  if (GAME_VERSION_COMMANDS.has(command)) return startGameVersionOperation(command, args);
  if (MOD_VERSION_COMMANDS.has(command)) return startModVersionOperation(command, args);
  throw new Error(`未知命令：${command}`);
}

export function isVersionCommand(command: string): boolean {
  return GAME_VERSION_COMMANDS.has(command) || MOD_VERSION_COMMANDS.has(command);
}

export type { WorkshopItem };