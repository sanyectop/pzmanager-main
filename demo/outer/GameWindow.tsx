/** 外层演示页的「游戏窗口」：Win11 窗口样式，内容复刻覆盖层加载界面
 *  （红底 + JVM 内存条 + LOGO + 旋转方框 + 左下控制台行 + 底部进度条，见 overlay-dll/src/ui.rs），
 *  加载完成后切换到假主菜单「游戏已进入」，另可切到完整假控制台视图。 */
import React, { useEffect, useRef } from "react";

export type GameViewState = {
  phase: string;
  message: string;
  zb: { zbLines: number; phase: string; lastLine: string } | null;
  /** 单调递增的加载进度（0–1），只增不减。 */
  progress: number;
  /** advice 总数（注入 xxx/yyy 的分母）。 */
  adviceTotal: number;
  entered: boolean;
  startupMs: number | null;
  crashed: { reason: string; exitCode: number | null; message: string } | null;
  console: string[];
  view: "overlay" | "console";
  maximized: boolean;
};

const STOP_REASON_LABELS: Record<string, string> = {
  normalExit: "正常退出",
  javaCrash: "Java 异常崩溃",
  nativeCrash: "原生崩溃",
  externalTerminate: "被外部结束",
  launcherStop: "启动器结束",
  unknown: "未知原因",
};

/** 与 overlay-core::progress_for 同规则。 */
export function progressFor(phase: string, zbLines: number): number {
  const phaseValue: Record<string, number> = {
    "扫描模组列表": 0.15, "读取 Java 模组清单": 0.25, "读取模组审批记录": 0.35,
    "校验模组来源": 0.45, "校验模组签名": 0.55, "等待模组审批": 0.62,
    "注入游戏类": 0.72, "转换游戏类": 0.82, "注册 Lua 接口": 0.88,
    "初始化完成回调": 0.94, "加载中": 0.5,
  };
  const base = phaseValue[phase] ?? 0.08;
  const creep = Math.min(0.6, (zbLines / 3000) * 0.6);
  return Math.max(base, creep);
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [255, 0, 0];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function inkFor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? "#1a1a1a" : "#ffffff";
}

function trackFor(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c * 0.72);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function CaptionButton({ kind, onClick }: { kind: "min" | "max" | "close"; onClick: () => void }) {
  return (
    <button className={`gw-caption gw-caption-${kind}`} onClick={onClick} type="button" aria-label={kind === "min" ? "最小化游戏窗口" : kind === "max" ? "最大化游戏窗口" : "关闭游戏窗口"}>
      <svg aria-hidden="true" height="10" viewBox="0 0 10 10" width="10">
        {kind === "min" && <path d="M0 5 H10" stroke="currentColor" strokeWidth="1" fill="none" />}
        {kind === "max" && <rect x="0.5" y="0.5" width="9" height="9" stroke="currentColor" strokeWidth="1" fill="none" />}
        {kind === "close" && <path d="M0 0 L10 10 M10 0 L0 10" stroke="currentColor" strokeWidth="1.1" fill="none" />}
      </svg>
    </button>
  );
}

export function GameWindow({
  state, overlayColor, memoryMb, titleBarProps, onViewChange, onMinimize, onMaximize, onClose,
}: {
  state: GameViewState;
  overlayColor: string;
  memoryMb: number;
  titleBarProps?: React.HTMLAttributes<HTMLDivElement>;
  onViewChange: (view: "overlay" | "console") => void;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
}) {
  const consoleRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [state.console.length, state.view]);

  const ink = inkFor(overlayColor);
  const track = trackFor(overlayColor);
  const zb = state.zb;
  const injected = Math.min(state.adviceTotal, Math.round(state.progress * state.adviceTotal));
  const phaseLabel = `注入 ${injected}/${state.adviceTotal}`;
  const usedMb = Math.min(memoryMb, 512 + (zb?.zbLines ?? 0) * 6 + (state.entered ? 2600 : 0));
  const memRatio = Math.min(1, usedMb / Math.max(1, memoryMb));
  const lastLines = state.console.slice(-6);

  return (
    <div className={`gw-window${state.maximized ? " is-maximized" : ""}`}>
      <div className="gw-titlebar" {...titleBarProps}>
        <span className="gw-icon" aria-hidden="true">PZ</span>
        <span className="gw-title">Project Zomboid</span>
        <span className="gw-titlebar-spacer" />
        <button
          className="gw-view-toggle"
          onClick={() => onViewChange(state.view === "overlay" ? "console" : "overlay")}
          type="button"
        >
          {state.view === "overlay" ? "控制台" : "画面"}
        </button>
        <CaptionButton kind="min" onClick={onMinimize} />
        <CaptionButton kind="max" onClick={onMaximize} />
        <CaptionButton kind="close" onClick={onClose} />
      </div>

      <div className="gw-content">
        {state.view === "console" ? (
          <div className="gw-console" ref={consoleRef}>
            {state.console.map((line, index) => (
              <div
                className={`gw-console-line${line.startsWith("[ZB]") ? " is-zb" : line.startsWith("[overlay]") ? " is-overlay" : ""}`}
                key={`${index}-${line.slice(0, 24)}`}
              >
                {line}
              </div>
            ))}
          </div>
        ) : state.crashed ? (
          <div className="gw-crashed">
            <div className="gw-crashed-title">游戏已停止</div>
            <div className="gw-crashed-reason">
              停止原因：{STOP_REASON_LABELS[state.crashed.reason] ?? state.crashed.reason}
              {state.crashed.exitCode !== null && `　退出码：${state.crashed.exitCode}（0x${(state.crashed.exitCode >>> 0).toString(16).toUpperCase().padStart(8, "0")}）`}
            </div>
            <div className="gw-crashed-message">{state.crashed.message}</div>
          </div>
        ) : state.entered ? (
          <div className="gw-menu">
            <div className="gw-menu-badge">
              <span className="gw-menu-dot" />
              游戏已进入
              {state.startupMs !== null && <span className="gw-menu-time">启动用时 {(state.startupMs / 1000).toFixed(1)}s</span>}
            </div>
            <div className="gw-menu-logo">PROJECT ZOMBOID</div>
            <div className="gw-menu-sub">Build 42.13.2 · 演示画面</div>
            <div className="gw-menu-list">
              <button className="gw-menu-item" type="button">继续游戏</button>
              <button className="gw-menu-item" type="button">新游戏</button>
              <button className="gw-menu-item" type="button">加载游戏</button>
              <button className="gw-menu-item" type="button">选项</button>
              <button className="gw-menu-item" type="button">制作人员</button>
              <button className="gw-menu-item" onClick={onClose} type="button">退出</button>
            </div>
          </div>
        ) : (
          <div className="gw-overlay" style={{ background: overlayColor, color: ink }}>
            <div className="gw-overlay-mem">
              <div className="gw-overlay-mem-track" style={{ borderColor: ink, background: track }}>
                <div className="gw-overlay-mem-fill" style={{ background: ink, width: `${Math.round(memRatio * 100)}%` }} />
              </div>
              <div className="gw-overlay-mem-label">JVM Memory&nbsp;&nbsp;{usedMb} / {memoryMb} MB&nbsp;&nbsp;{Math.round(memRatio * 100)}%</div>
            </div>
            <div className="gw-overlay-center">
              <div className="gw-overlay-logo">Project Zomboid</div>
              <div className="gw-overlay-separator" style={{ background: ink }} />
              <div className="gw-overlay-brand">PZManager</div>
              <div className="gw-overlay-spinner-wrap">
                <div className="gw-overlay-spinner" style={{ borderColor: ink }}>
                  <span style={{ background: ink }} /><span style={{ background: ink }} />
                  <span style={{ background: ink }} /><span style={{ background: ink }} />
                </div>
              </div>
            </div>
            <div className="gw-overlay-lines">
              {lastLines.map((line, index) => (
                <div className="gw-overlay-line" key={`${index}-${line.slice(0, 24)}`}>{line}</div>
              ))}
            </div>
            <div className="gw-overlay-progress">
              <div className="gw-overlay-progress-label">{phaseLabel}</div>
              <div className="gw-overlay-progress-track" style={{ background: track }}>
                <div
                  className="gw-overlay-progress-fill"
                  style={{ background: ink, width: `${Math.round(state.progress * 100)}%` }}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}