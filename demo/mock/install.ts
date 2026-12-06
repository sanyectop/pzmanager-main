/** 安装 window.__TAURI_INTERNALS__：让真实前端原样跑在浏览器里。
 *  - invoke：业务命令走 commands.ts，插件命令（event/window/dialog/clipboard/opener/image/app）就地模拟。
 *  - 事件：统一总线；浏览器 resize / 文件拖放映射成 Tauri 事件。
 *  - 窗口按钮：最大化 = 浏览器全屏；最小化 / 关闭用与启动页同风格的演示层模拟。
 */
import { emit, listen, unlisten, transformCallback, unregisterCallback, delay } from "./bus";
import { invokeCommand } from "./commands";
import { startMemoryLoops, stopGame } from "./operations";
import { launchMusicState, settings } from "./state";
import { backgroundBytes } from "./media";

type InvokeArgs = Record<string, unknown>;

/* ---------- 窗口控制模拟 ---------- */

/** 嵌在外层演示页（iframe）里时，窗口动作交给外层页面执行。 */
const embedded = window.parent !== window;
let fakeMaximized = false;

function postToOuter(message: Record<string, unknown>): void {
  window.parent.postMessage({ source: "pz-demo-window", ...message }, "*");
}

function emitResize(): void {
  const scale = window.devicePixelRatio || 1;
  emit("tauri://resize", { width: Math.round(window.innerWidth * scale), height: Math.round(window.innerHeight * scale) });
}

function showClosedScreen(): void {
  if (document.getElementById("demo-closed")) return;
  const overlay = document.createElement("div");
  overlay.id = "demo-closed";
  overlay.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;background:#ffffff;font-family:Inter,-apple-system,'Segoe UI',Helvetica,Arial,sans-serif;";
  overlay.innerHTML =
    `<div style="display:flex;flex-direction:column;align-items:flex-start;color:#4a9ae8;user-select:none">` +
    `<span style="font-size:clamp(2.4rem,6vw,3.6rem);font-weight:700;line-height:1.1">ProjectZomboid</span>` +
    `<span style="font-size:clamp(1.2rem,3vw,1.8rem);font-weight:600">Manager</span>` +
    `<span style="margin-top:18px;font-size:14px;color:#8aa8c4">窗口已关闭（演示环境）</span>` +
    `<button id="demo-reopen" style="margin-top:14px;padding:8px 22px;border:none;border-radius:8px;background:#4a9ae8;color:#fff;font-size:14px;font-weight:600;cursor:pointer">重新启动</button>` +
    `</div>`;
  document.body.appendChild(overlay);
  document.getElementById("demo-reopen")?.addEventListener("click", () => window.location.reload());
}

function minimizeWindow(): void {
  if (document.getElementById("demo-minimized")) return;
  const root = document.getElementById("root");
  if (root) root.style.display = "none";
  const chip = document.createElement("button");
  chip.id = "demo-minimized";
  chip.type = "button";
  chip.textContent = "ProjectZomboid Manager — 已最小化（演示），点击还原";
  chip.style.cssText =
    "position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:10px 16px;border:none;border-radius:10px;" +
    "background:#4a9ae8;color:#fff;font-size:13px;font-weight:600;cursor:pointer;font-family:Inter,'Segoe UI',Arial,sans-serif;";
  chip.addEventListener("click", () => {
    chip.remove();
    if (root) root.style.display = "";
    emitResize();
  });
  document.body.appendChild(chip);
}

async function toggleMaximize(): Promise<void> {
  if (embedded) {
    postToOuter({ type: "window", action: "maximize" });
    return;
  }
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      fakeMaximized = false;
    } else {
      await document.documentElement.requestFullscreen();
      fakeMaximized = true;
    }
  } catch {
    fakeMaximized = !fakeMaximized;
  }
  emitResize();
}

/* ---------- 插件命令 ---------- */

const imageResources = new Map<number, { width: number; height: number }>();
let nextResourceRid = 1;

async function dialogOpen(args: InvokeArgs): Promise<string | string[] | null> {
  await delay(350);
  // @tauri-apps/plugin-dialog 把选项放在 { options } 里；直接读顶层会让
  // 所有目录选择都落到默认图片路径。两种形状都兼容。
  const options = (args.options as InvokeArgs | undefined) ?? args;
  const filters = (options.filters as Array<{ extensions?: string[] }> | undefined) ?? [];
  const extensions = filters.flatMap((filter) => filter.extensions ?? []);
  const title = String(options.title ?? args.title ?? "");
  if (options.directory) {
    if (title.includes("Project Zomboid")) {
      return "D:\\Games\\ProjectZomboid";
    }
    return title.includes("备份") ? "D:\\PZManager\\versions" : "D:\\PZManager\\Shaderpacks";
  }
  if (extensions.includes("dll")) {
    return "C:\\Users\\Demo\\pzmanager\\overlay-dll\\target\\x86_64-pc-windows-msvc\\release\\pz_overlay.dll";
  }
  if (extensions.includes("zip")) {
    const paths = [
      "C:\\Users\\Demo\\Downloads\\ComplementaryShaders_v4.7.2.zip",
      "C:\\Users\\Demo\\Downloads\\BSL_v8.2.01.zip",
    ];
    return options.multiple ? paths : paths[0];
  }
  return "C:\\Users\\Demo\\Pictures\\壁纸-演示.jpg";
}

async function writeText(args: InvokeArgs): Promise<void> {
  const text = String(args.text ?? "");
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

async function pluginInvoke(command: string, args: InvokeArgs): Promise<unknown> {
  switch (command) {
    case "plugin:event|listen":
      return listen(String(args.event ?? ""), Number(args.handler ?? 0));
    case "plugin:event|unlisten":
      unlisten(String(args.event ?? ""), Number(args.eventId ?? 0));
      return null;
    case "plugin:event|emit":
    case "plugin:event|emit_to":
      emit(String(args.event ?? ""), args.payload);
      return null;

    case "plugin:window|is_maximized":
      return embedded ? fakeMaximized : Boolean(document.fullscreenElement) || fakeMaximized;
    case "plugin:window|is_minimized":
      return false;
    case "plugin:window|minimize":
      if (embedded) postToOuter({ type: "window", action: "minimize" });
      else minimizeWindow();
      return null;
    case "plugin:window|toggle_maximize":
    case "plugin:window|internal_toggle_maximize":
      await toggleMaximize();
      return null;
    case "plugin:window|close":
    case "plugin:window|destroy":
      if (embedded) postToOuter({ type: "window", action: "close" });
      else showClosedScreen();
      return null;
    case "plugin:window|start_dragging":
      startLauncherDrag(lastPointer.x, lastPointer.y, lastPointer.sx, lastPointer.sy);
      return null;
    case "plugin:window|set_focus":
    case "plugin:window|show":
    case "plugin:window|hide":
      return null;
    case "plugin:window|inner_size":
    case "plugin:window|outer_size":
      return { width: window.innerWidth, height: window.innerHeight };
    case "plugin:window|scale_factor":
      return window.devicePixelRatio || 1;

    case "plugin:app|exit":
      if (embedded) postToOuter({ type: "window", action: "close" });
      else showClosedScreen();
      return null;
    case "plugin:app|version":
      return "1.7.261114";
    case "plugin:app|name":
      return "pzmanager";
    case "plugin:app|tauri_version":
      return "2.9.0";

    case "plugin:dialog|open":
      return dialogOpen(args);
    case "plugin:dialog|save":
      return "C:\\Users\\Demo\\Downloads\\导出.txt";
    case "plugin:dialog|message":
      return null;

    case "plugin:clipboard-manager|write_text":
      await writeText(args);
      return null;
    case "plugin:clipboard-manager|write_image":
    case "plugin:clipboard-manager|clear":
      return null;

    case "plugin:image|new": {
      const rid = nextResourceRid++;
      imageResources.set(rid, { width: Number(args.width ?? 0), height: Number(args.height ?? 0) });
      return rid;
    }
    case "plugin:image|size":
      return imageResources.get(Number(args.rid ?? 0)) ?? { width: 0, height: 0 };
    case "plugin:image|close":
      imageResources.delete(Number(args.rid ?? 0));
      return null;

    case "plugin:opener|open_url": {
      const url = String(args.url ?? "");
      if (url) window.open(url, "_blank", "noopener");
      return null;
    }
    case "plugin:opener|open_path":
    case "plugin:opener|reveal_item_in_dir":
      return null;

    default:
      if (command.startsWith("plugin:webview|")) return null;
      console.warn(`[demo-mock] 未实现的插件命令：${command}`, args);
      return null;
  }
}

/* ---------- 安装 ---------- */

declare global {
  interface Window {
    __TAURI_INTERNALS__?: {
      invoke: (command: string, args?: InvokeArgs, options?: unknown) => Promise<unknown>;
      transformCallback: (callback: (payload: unknown) => void, once?: boolean) => number;
      unregisterCallback: (id: number) => void;
      metadata: { currentWindow: { label: string }; currentWebview: { label: string } };
    };
    __TAURI_EVENT_PLUGIN_INTERNALS__?: {
      unregisterListener: (event: string, eventId: number) => void;
    };
  }
}

// event.js 的 _unlisten 会先调它再 invoke unlisten；真正的清理在 plugin:event|unlisten 里做。
window.__TAURI_EVENT_PLUGIN_INTERNALS__ = {
  unregisterListener: () => undefined,
};

window.__TAURI_INTERNALS__ = {
  invoke: async (command, args) => {
    try {
      if (command.startsWith("plugin:")) {
        return await pluginInvoke(command, args ?? {});
      }
      return await invokeCommand(command, args ?? {});
    } catch (error) {
      // Tauri 的 Err(String) 在前端表现为 rejected promise(string)
      throw error instanceof Error ? error.message : error;
    }
  },
  transformCallback,
  unregisterCallback,
  metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
};

// 浏览器窗口尺寸变化 → tauri://resize（驱动「记住窗口尺寸」与最大化图标同步）
let resizeTimer = 0;
window.addEventListener("resize", () => {
  window.clearTimeout(resizeTimer);
  resizeTimer = window.setTimeout(emitResize, 200);
});
document.addEventListener("fullscreenchange", emitResize);

// 文件拖放 → tauri://drag-drop（光影包 ZIP 导入）
document.addEventListener("dragover", (event) => event.preventDefault());
document.addEventListener("drop", (event) => {
  event.preventDefault();
  const files = Array.from(event.dataTransfer?.files ?? []);
  if (files.length === 0) return;
  const scale = window.devicePixelRatio || 1;
  emit("tauri://drag-drop", {
    type: "drop",
    paths: files.map((file) => `C:\\Users\\Demo\\Downloads\\${file.name}`),
    position: { x: Math.round(event.clientX * scale), y: Math.round(event.clientY * scale) },
  });
});

/* ---------- 标题栏拖动区 → 外层悬浮窗拖动 ----------
 * 桌面端由 Tauri 注入的 drag.js 处理 data-tauri-drag-region；浏览器里把拖动意图转发给外层。
 * 注意：鼠标在 iframe 里按下后，按住期间的 mousemove/mouseup 全部留在 iframe 文档内，
 * 外层捕获层收不到——所以 move/up 也由这里转发，坐标用 screenX/Y（不受窗口移动影响）。 */
const lastPointer = { x: 0, y: 0, sx: 0, sy: 0 };
let launcherDragActive = false;

function startLauncherDrag(clientX: number, clientY: number, screenX: number, screenY: number): void {
  if (!embedded) return;
  launcherDragActive = true;
  postToOuter({ type: "launcher-drag-start", sx: screenX, sy: screenY });
}

document.addEventListener("mousedown", (event) => {
  lastPointer.x = event.clientX;
  lastPointer.y = event.clientY;
  lastPointer.sx = event.screenX;
  lastPointer.sy = event.screenY;
  if (event.button !== 0) return;
  const target = event.target as HTMLElement | null;
  if (!target?.closest?.("[data-tauri-drag-region]")) return;
  if (target.closest("button, input, textarea, select, a, [data-titlebar-control]")) return;
  startLauncherDrag(event.clientX, event.clientY, event.screenX, event.screenY);
}, true);
document.addEventListener("mousemove", (event) => {
  if (!launcherDragActive) return;
  postToOuter({ type: "launcher-drag-move", sx: event.screenX, sy: event.screenY });
}, true);
document.addEventListener("mouseup", () => {
  if (!launcherDragActive) return;
  launcherDragActive = false;
  postToOuter({ type: "launcher-drag-end" });
}, true);
document.addEventListener("dblclick", (event) => {
  if (!embedded) return;
  const target = event.target as HTMLElement | null;
  if (!target?.closest?.("[data-tauri-drag-region]")) return;
  if (target.closest("button, input, textarea, select, a, [data-titlebar-control]")) return;
  postToOuter({ type: "launcher-dblclick" });
}, true);

startMemoryLoops();

/* ---------- 壁纸同步（嵌入外层演示页时） ---------- */

if (embedded) {
  window.addEventListener("message", (event) => {
    const data = event.data as { source?: string; type?: string; value?: boolean } | null;
    if (data?.source !== "pz-demo-outer") return;
    if (data.type === "maximized") {
      fakeMaximized = Boolean(data.value);
    } else if (data.type === "stop-game") {
      try {
        stopGame();
      } catch {
        /* 游戏没在运行：关窗即可 */
      }
    }
  });

  // 游戏窗口（外层 Win11 窗口）需要的实时事件：覆盖层会话 / [ZB] 进度 / 启动计时。
  for (const eventName of ["overlay-session", "overlay-zb-progress", "startup-timing"]) {
    listen(
      eventName,
      transformCallback((event) => {
        postToOuter({ type: "game", kind: eventName, payload: (event as { payload: unknown }).payload });
      }),
    );
  }

  const blobUrls = new Map<string, string>();
  let lastKey = "";
  const broadcastWallpaper = () => {
    const backgroundPath = settings.backgroundPath;
    const key = JSON.stringify([backgroundPath, settings.wallpaperEffect, settings.overlayBackgroundColor, settings.memoryLimitMb]);
    if (key === lastKey) return;
    lastKey = key;
    const extra = {
      overlayColor: settings.overlayBackgroundColor ?? "#FF0000",
      memoryMb: settings.memoryLimitMb ?? 8192,
    };
    const seasonal = !backgroundPath || backgroundPath.startsWith("builtin:");
    if (seasonal) {
      postToOuter({ type: "wallpaper", backgroundPath, wallpaperEffect: settings.wallpaperEffect, backgroundUrl: null, ...extra });
      return;
    }
    const send = (url: string) =>
      postToOuter({ type: "wallpaper", backgroundPath, wallpaperEffect: settings.wallpaperEffect, backgroundUrl: url, ...extra });
    const cached = blobUrls.get(backgroundPath);
    if (cached) {
      send(cached);
      return;
    }
    void backgroundBytes(backgroundPath)
      .then((bytes) => {
        const url = URL.createObjectURL(new Blob([bytes]));
        blobUrls.set(backgroundPath, url);
        send(url);
      })
      .catch(() => undefined);
  };
  broadcastWallpaper();
  window.setInterval(broadcastWallpaper, 1000);
}

/* ---------- 内置壁纸音乐：浏览器自动播放策略兜底 ----------
 * 桌面端 WebView2 允许自动播放；浏览器里首次 play() 会被拒。
 * 前几次用户手势后补点一次「播放背景音乐」按钮（走应用自己的状态机，不会错乱）。
 * 用户手动暂停过（存档 playing=false）则不补放。 */
{
  let kicks = 0;
  const kickMusic = () => {
    if (kicks >= 6) return;
    kicks += 1;
    window.setTimeout(() => {
      const audio = document.querySelector("audio");
      if (audio && !audio.paused) {
        kicks = 99;
        return;
      }
      const saved = launchMusicState as { playing?: boolean } | null;
      if (saved && saved.playing === false) return;
      document.querySelector<HTMLButtonElement>('button[aria-label="播放背景音乐"]')?.click();
    }, 400);
  };
  window.addEventListener("pointerdown", kickMusic, { capture: true });
  window.addEventListener("keydown", kickMusic, { capture: true });
}

console.info(
  "%cPZ Manager 演示环境%c 后端为本地假数据模拟：不读写真实文件、不启动真实游戏。",
  "background:#4a9ae8;color:#fff;padding:2px 8px;border-radius:4px;font-weight:700",
  "color:#4a9ae8",
);