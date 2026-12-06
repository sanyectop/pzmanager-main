/** 演示外层页面：启动器当前壁纸模糊铺满桌面。
 *  启动器（固定 840×560）与游戏窗口都是可任意拖动的悬浮窗：
 *  - 启动器窗口：iframe 内标题栏拖动区 → mock 转发 drag-start → 外层捕获层跟随鼠标；
 *  - 游戏窗口：直接拖 Win11 标题栏（pointer capture）。
 *  壁纸 / 覆盖层状态由 iframe 里的 mock 后端通过 postMessage 同步；四季轮转复用真实
 *  SeasonalWallpaper 组件渲染，保证和窗口内看到的完全一致。 */
import React, { useEffect, useRef, useState } from "react";
import ReactDOM from "react-dom/client";
import "../../src/App.css";
import "./outer.css";
import { SeasonalWallpaper, loadSeasonFeatures } from "../../src/SeasonalWallpaper";
import {
  DEFAULT_SEASON_FEATURES,
  DEFAULT_WALLPAPER_EFFECT,
  normalizeWallpaperEffectSettings,
  wallpaperEffectAt,
  type SeasonFeatures,
} from "../../src/builtinWallpaper";
import { GameWindow, progressFor, type GameViewState } from "./GameWindow";

type WallpaperMessage = {
  source: "pz-demo-window";
  type: "wallpaper";
  backgroundPath: string | null;
  wallpaperEffect: unknown;
  backgroundUrl: string | null;
  overlayColor?: string;
  memoryMb?: number;
};

type WindowMessage = { source: "pz-demo-window"; type: "window"; action: "minimize" | "close" | "maximize" };
type GameMessage = { source: "pz-demo-window"; type: "game"; kind: string; payload: Record<string, unknown> };
type DragMessage = { source: "pz-demo-window"; type: "launcher-drag-start" | "launcher-drag-move" | "launcher-drag-end"; sx: number; sy: number };
type DblclickMessage = { source: "pz-demo-window"; type: "launcher-dblclick" };

type GameModel = GameViewState & { active: boolean; minimized: boolean };

const INITIAL_GAME: GameModel = {
  active: false, minimized: false, maximized: false,
  phase: "", message: "", zb: null, progress: 0, adviceTotal: 1174,
  entered: false, startupMs: null, crashed: null, console: [], view: "overlay",
};

const BOOT_LINES = [
  "[overlay] pz_overlay v1.7.261114 已加载（pid=24680）。",
  "[overlay] 等待 opengl32.dll 加载…",
  "LOG  : General      f:0, t:0> GameVersion: 42.13.2 (public)",
  "LOG  : General      f:0, t:0> OpenGL: NVIDIA GeForce RTX 3060/PCIe/SSE2",
  "LOG  : General      f:0, t:0> ZomboidFileSystem.loadMods() start",
];

const FLAVOR_LINES = [
  "LOG  : Lua          f:0, t:{t}> Loading mod: {mod}",
  "LOG  : General      f:0, t:{t}> texture: World/{tex}.png",
  "LOG  : Lua          f:0, t:{t}> registerLuaInterface: {mod}",
  "LOG  : General      f:0, t:{t}> chunk streaming: {n} chunks resident",
];
const MOD_NAMES = ["CraftHelper", "BetterSorting", "RainWash", "VehicleRecycling", "SkillRecoveryJournal", "TsarsCommonLibrary"];
const TEX_NAMES = ["barn_01", "street_wet", "house_02", "tree_autumn", "car_sedan"];

const LAUNCHER_W = 840;
const LAUNCHER_H = 560;
const LAUNCHER_MAX_W = 1120;
const LAUNCHER_MAX_H = 720;
const GAME_W = 880;
const GAME_H = 480;
const GAME_MAX_W = 1080;
const GAME_MAX_H = 620;

type Pos = { x: number; y: number };

function Outer() {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const [wallpaper, setWallpaper] = useState<{ backgroundPath: string | null; wallpaperEffect: unknown; backgroundUrl: string | null }>({
    backgroundPath: null,
    wallpaperEffect: DEFAULT_WALLPAPER_EFFECT,
    backgroundUrl: null,
  });
  const [gameConfig, setGameConfig] = useState({ overlayColor: "#FF0000", memoryMb: 8192 });
  const [seasonFeatures, setSeasonFeatures] = useState<SeasonFeatures>(DEFAULT_SEASON_FEATURES);
  const [maximized, setMaximized] = useState(false);
  const [minimized, setMinimized] = useState(false);
  const [closed, setClosed] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);
  const [now] = useState(() => Date.now());
  const [game, setGame] = useState<GameModel>(INITIAL_GAME);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });

  /* 悬浮窗位置 / 层级 / 拖动 */
  const scale = Math.min(1, (viewport.h - 24) / (GAME_H + 16 + LAUNCHER_H), (viewport.w - 24) / GAME_W);
  const [launcherPos, setLauncherPos] = useState<Pos>(() => ({
    x: (window.innerWidth - LAUNCHER_W * scale) / 2,
    y: (window.innerHeight - LAUNCHER_H * scale) / 2,
  }));
  const [gamePos, setGamePos] = useState<Pos>({ x: 40, y: 40 });
  const zRef = useRef(11);
  const [launcherZ, setLauncherZ] = useState(10);
  const [gameZ, setGameZ] = useState(11);
  const [dragging, setDragging] = useState(false);
  const launcherDrag = useRef<{ anchorX: number; anchorY: number } | null>(null);
  const gameDrag = useRef<{ startX: number; startY: number; origin: Pos } | null>(null);
  const gameWasActive = useRef(false);
  const flavorTick = useRef(0);
  const lastLine = useRef("");
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const launcherPosRef = useRef(launcherPos);
  launcherPosRef.current = launcherPos;

  const focusLauncher = () => { zRef.current += 1; setLauncherZ(zRef.current); };
  const focusGame = () => { zRef.current += 1; setGameZ(zRef.current); };

  useEffect(() => {
    let active = true;
    void loadSeasonFeatures().then((features) => {
      if (active) setSeasonFeatures(features);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  /* 游戏窗口首次出现：两窗上下排布居中（之后完全交给用户拖动）。 */
  useEffect(() => {
    if (game.active && !gameWasActive.current) {
      const s = scaleRef.current;
      const totalH = (GAME_H + 16 + LAUNCHER_H) * s;
      const top = Math.max(8, (window.innerHeight - totalH) / 2);
      setGamePos({ x: Math.max(8, (window.innerWidth - GAME_W * s) / 2), y: top });
      setLauncherPos({ x: Math.max(8, (window.innerWidth - LAUNCHER_W * s) / 2), y: top + (GAME_H + 16) * s });
      focusGame();
    }
    gameWasActive.current = game.active;
  }, [game.active]);

  const pushLines = (lines: string[]) => {
    setGame((current) => {
      const next = [...current.console];
      for (const line of lines) {
        if (line === lastLine.current) continue;
        lastLine.current = line;
        next.push(line);
      }
      return { ...current, console: next.slice(-300) };
    });
  };

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data as WallpaperMessage | WindowMessage | GameMessage | DragMessage | DblclickMessage;
      if (!data || data.source !== "pz-demo-window") return;
      if (data.type === "wallpaper") {
        setWallpaper({ backgroundPath: data.backgroundPath, wallpaperEffect: data.wallpaperEffect, backgroundUrl: data.backgroundUrl });
        setGameConfig({ overlayColor: data.overlayColor ?? "#FF0000", memoryMb: data.memoryMb ?? 8192 });
      } else if (data.type === "window") {
        if (data.action === "minimize") setMinimized(true);
        else if (data.action === "close") setClosed(true);
        else if (data.action === "maximize") setMaximized((value) => !value);
      } else if (data.type === "launcher-drag-start") {
        launcherDrag.current = {
          anchorX: data.sx - launcherPosRef.current.x,
          anchorY: data.sy - launcherPosRef.current.y,
        };
        setDragging(true);
        focusLauncher();
      } else if (data.type === "launcher-drag-move") {
        const drag = launcherDrag.current;
        if (drag) setLauncherPos({ x: data.sx - drag.anchorX, y: data.sy - drag.anchorY });
      } else if (data.type === "launcher-drag-end") {
        launcherDrag.current = null;
        setDragging(false);
      } else if (data.type === "launcher-dblclick") {
        setMaximized((value) => !value);
      } else if (data.type === "game") {
        const payload = data.payload ?? {};
        if (data.kind === "overlay-session") {
          const phase = String(payload.phase ?? "");
          const message = String(payload.message ?? "");
          const stopReason = (payload.stopReason as string | null | undefined) ?? null;
          const exitCode = (payload.exitCode as number | null | undefined) ?? null;
          if (phase === "waitingProcess") {
            lastLine.current = "";
            flavorTick.current = 0;
            setGame({
              ...INITIAL_GAME, active: true, phase, message,
              adviceTotal: 900 + Math.floor(Math.random() * 600),
              console: BOOT_LINES,
            });
            return;
          }
          pushLines([`[overlay] ${message}`]);
          if (phase === "finished" || phase === "game-exited" || phase === "error") {
            const isCrash = stopReason !== null && stopReason !== "normalExit" && stopReason !== "launcherStop";
            if (isCrash || phase === "error") {
              setGame((current) => ({
                ...current, phase, message,
                crashed: { reason: stopReason ?? "unknown", exitCode, message },
              }));
            } else if (phase === "finished") {
              pushLines([
                "LOG  : General      f:0, t:999999> Running callbacks for onGameInitComplete",
                "LOG  : General      f:0, t:999999> *** MAIN MENU ***",
              ]);
              setGame((current) => ({ ...current, phase, message, entered: true, progress: 1 }));
            } else {
              setGame((current) => (current.crashed ? current : { ...INITIAL_GAME }));
            }
          } else {
            setGame((current) => ({ ...current, phase, message }));
          }
        } else if (data.kind === "overlay-zb-progress") {
          const zb = {
            zbLines: Number(payload.zbLines ?? 0),
            phase: String(payload.phase ?? "加载中"),
            lastLine: String(payload.lastLine ?? ""),
          };
          flavorTick.current += 1;
          const tick = flavorTick.current;
          const flavor = FLAVOR_LINES[tick % FLAVOR_LINES.length]
            .replace("{t}", String(1731000000 + tick * 137))
            .replace("{mod}", MOD_NAMES[tick % MOD_NAMES.length])
            .replace("{tex}", TEX_NAMES[tick % TEX_NAMES.length])
            .replace("{n}", String(24 + tick * 3));
          pushLines([zb.lastLine, flavor]);
          // 进度只增不减（与真实覆盖层一致）。
          setGame((current) => ({
            ...current,
            zb,
            progress: Math.max(current.progress, progressFor(zb.phase, zb.zbLines)),
          }));
        } else if (data.kind === "startup-timing") {
          const lastMs = (payload.lastMs as number | null | undefined) ?? null;
          setGame((current) => ({ ...current, entered: true, startupMs: lastMs, progress: 1 }));
        }
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage({ source: "pz-demo-outer", type: "maximized", value: maximized }, "*");
  }, [maximized, iframeKey]);

  const seasonal = !wallpaper.backgroundPath || wallpaper.backgroundPath.startsWith("builtin:");
  // 背景固定为「进入启动器首页（加载动画播完）那一刻的首帧」：用真实 pin 模型把时间冻结在 now，
  // 四季权重与昼夜调色不再每秒变化；配合下面的 idSuffix 关闭粒子 canvas，移动端不再逐帧重绘模糊背景。
  const effect = wallpaperEffectAt(
    new Date(now),
    { ...normalizeWallpaperEffectSettings(wallpaper.wallpaperEffect), pinned: true, pinnedAt: now },
    seasonFeatures,
  );

  const gameShown = game.active && !game.minimized && !closed;
  const launcherShown = !closed && !minimized;
  const launcherW = maximized ? LAUNCHER_MAX_W : LAUNCHER_W;
  const launcherH = maximized ? LAUNCHER_MAX_H : LAUNCHER_H;
  const gameW = game.maximized ? GAME_MAX_W : GAME_W;
  const gameH = game.maximized ? GAME_MAX_H : GAME_H;

  const stopGameFromOuter = () => {
    iframeRef.current?.contentWindow?.postMessage({ source: "pz-demo-outer", type: "stop-game" }, "*");
    setGame({ ...INITIAL_GAME });
  };

  /* 启动器窗口拖动：iframe 按住鼠标期间事件留在 iframe 内，由 mock 转发 screen 坐标；
     捕获层只负责 grabbing 光标与指针移出 iframe 时的兜底。 */
  const onCaptureMove = (event: React.MouseEvent) => {
    const drag = launcherDrag.current;
    if (!drag) return;
    setLauncherPos({ x: event.screenX - drag.anchorX, y: event.screenY - drag.anchorY });
  };
  const onCaptureUp = () => {
    launcherDrag.current = null;
    setDragging(false);
  };

  /* 游戏窗口拖动：标题栏 pointer capture。 */
  const gameTitleBarProps = {
    onPointerDown: (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return;
      if ((event.target as HTMLElement).closest("button")) return;
      focusGame();
      gameDrag.current = { startX: event.clientX, startY: event.clientY, origin: gamePos };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: React.PointerEvent<HTMLDivElement>) => {
      const drag = gameDrag.current;
      if (!drag) return;
      setGamePos({ x: drag.origin.x + event.clientX - drag.startX, y: drag.origin.y + event.clientY - drag.startY });
    },
    onPointerUp: (event: React.PointerEvent<HTMLDivElement>) => {
      gameDrag.current = null;
      event.currentTarget.releasePointerCapture(event.pointerId);
    },
  };

  return (
    <div className="demo-stage">
      <div aria-hidden="true" className="demo-bg">
        {seasonal ? (
          <SeasonalWallpaper effect={effect} idSuffix="static" />
        ) : wallpaper.backgroundUrl ? (
          <img alt="" className="demo-bg-img" src={wallpaper.backgroundUrl} />
        ) : null}
      </div>

      {gameShown && (
        <div
          className="demo-float"
          onMouseDown={focusGame}
          style={{ left: gamePos.x, top: gamePos.y, width: gameW, height: gameH, transform: `scale(${scale})`, zIndex: gameZ }}
        >
          <GameWindow
            state={game}
            overlayColor={gameConfig.overlayColor}
            memoryMb={gameConfig.memoryMb}
            titleBarProps={gameTitleBarProps}
            onViewChange={(view) => setGame((current) => ({ ...current, view }))}
            onMinimize={() => setGame((current) => ({ ...current, minimized: true }))}
            onMaximize={() => setGame((current) => ({ ...current, maximized: !current.maximized }))}
            onClose={stopGameFromOuter}
          />
        </div>
      )}

      {launcherShown && (
        <div
          className="demo-float"
          style={{ left: launcherPos.x, top: launcherPos.y, width: launcherW, height: launcherH, transform: `scale(${scale})`, zIndex: launcherZ }}
        >
          <div className={`demo-window${maximized ? " is-maximized" : ""}`}>
            <iframe key={iframeKey} ref={iframeRef} src="./app.html" title="PZManager" />
          </div>
        </div>
      )}

      {dragging && (
        <div className="demo-drag-capture" onMouseMove={onCaptureMove} onMouseUp={onCaptureUp} onMouseLeave={onCaptureUp} />
      )}

      {game.active && game.minimized && !closed && (
        <button
          className="demo-restore demo-restore-game"
          onClick={() => { setGame((current) => ({ ...current, minimized: false })); focusGame(); }}
          type="button"
        >
          Project Zomboid — 游戏窗口已最小化，点击还原
        </button>
      )}
      {minimized && !closed && (
        <button className="demo-restore" onClick={() => { setMinimized(false); focusLauncher(); }} type="button">
          ProjectZomboid Manager — 已最小化（演示），点击还原
        </button>
      )}
      {closed && (
        <div className="demo-closed">
          <div className="demo-closed-card">
            <span className="demo-closed-brand">ProjectZomboid</span>
            <span className="demo-closed-suffix">Manager</span>
            <span className="demo-closed-note">窗口已关闭（演示环境）</span>
            <button
              className="demo-closed-reopen"
              onClick={() => { setClosed(false); setMinimized(false); setMaximized(false); setGame({ ...INITIAL_GAME }); setIframeKey((value) => value + 1); }}
              type="button"
            >
              重新启动
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <Outer />
  </React.StrictMode>,
);