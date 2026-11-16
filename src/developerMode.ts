/** `notice`：需要用户知晓的重要提示（如背景音乐自动播放、操作引导）。
 *  `debug`：只在开发者模式显示的诊断信息（批量逐项确认、内部状态等）。
 *  `success` / `info` / `error` 普通模式均可见：关键操作（启动、保存、下载）
 *  必须有反馈，靠 error 独挑会让「游戏已启动」这类确认在默认配置下永远无声
 *  （历史审查 UI-01）。刷屏风险通过把纯诊断类改标 debug 解决，而不是整体静默。 */
export type NotificationKind = "success" | "error" | "info" | "notice" | "debug";

export function shouldShowNotification(
  kind: NotificationKind,
  developerMode: boolean,
): boolean {
  return developerMode || kind !== "debug";
}

export function conciseNotification(message: string, developerMode: boolean): string {
  if (developerMode) {
    return message;
  }

  const firstLine = message.split(/\r?\n/, 1)[0]?.trim() || message.trim();
  return firstLine.length > 140 ? `${firstLine.slice(0, 137)}...` : firstLine;
}
