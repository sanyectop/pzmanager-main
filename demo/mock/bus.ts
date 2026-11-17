/** 演示用 Tauri 事件总线：模拟 plugin:event|listen / unlisten / emit。 */

type CallbackEntry = { callback: (payload: unknown) => void; once: boolean };

const callbacks = new Map<number, CallbackEntry>();
let nextCallbackId = 1;

type Listener = { eventId: number; event: string; handlerId: number };
const listeners: Listener[] = [];
let nextEventId = 1;

export function transformCallback(callback: (payload: unknown) => void, once = false): number {
  const id = nextCallbackId++;
  callbacks.set(id, { callback, once });
  return id;
}

export function unregisterCallback(id: number): void {
  callbacks.delete(id);
}

export function listen(event: string, handlerId: number): number {
  const eventId = nextEventId++;
  listeners.push({ eventId, event, handlerId });
  return eventId;
}

export function unlisten(event: string, eventId: number): void {
  const index = listeners.findIndex((l) => l.eventId === eventId && l.event === event);
  if (index >= 0) {
    const [removed] = listeners.splice(index, 1);
    callbacks.delete(removed.handlerId);
  }
}

/** 后端 → 前端推送事件（忽略 target 作用域：演示里所有监听器都挂在同一总线上）。 */
export function emit(event: string, payload: unknown): void {
  for (const listener of listeners.slice()) {
    if (listener.event !== event) continue;
    const entry = callbacks.get(listener.handlerId);
    if (!entry) continue;
    if (entry.once) unregisterCallback(listener.handlerId);
    try {
      entry.callback({ event, id: listener.eventId, payload });
    } catch (error) {
      console.error("[demo-mock] listener error", event, error);
    }
  }
}

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** 确定性伪随机（mulberry32）：同一份假数据每次构建都长一样。 */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}