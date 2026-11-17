/** 演示图片生成：工坊预览 / 资源图标用内联 SVG，模组海报与截图用 canvas 现画 PNG。
 *  全部本地生成，不依赖任何外网图片。 */
import { hashString, seededRandom } from "./bus";

const PALETTES: Array<[string, string, string]> = [
  ["#1d3557", "#457b9d", "#a8dadc"],
  ["#2b2d42", "#8d99ae", "#edf2f4"],
  ["#3a5a40", "#588157", "#a3b18a"],
  ["#5f0f40", "#9a031e", "#fb8b24"],
  ["#22223b", "#4a4e69", "#c9ada7"],
  ["#003049", "#d62828", "#f77f00"],
  ["#264653", "#2a9d8f", "#e9c46a"],
  ["#3d405b", "#81b29a", "#f2cc8f"],
];

function paletteFor(seed: string): [string, string, string] {
  return PALETTES[hashString(seed) % PALETTES.length];
}

function escapeXml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** 工坊物品预览图（640×360 左右的横版占位图，带模组名）。 */
export function workshopPreviewUrl(id: string, title: string): string {
  const [dark, mid, light] = paletteFor(id);
  const rand = seededRandom(hashString(id));
  const shapes: string[] = [];
  for (let i = 0; i < 14; i += 1) {
    const x = Math.round(rand() * 640);
    const y = Math.round(rand() * 360);
    const w = 20 + Math.round(rand() * 90);
    const h = 20 + Math.round(rand() * 60);
    const opacity = (0.08 + rand() * 0.2).toFixed(2);
    shapes.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${light}" opacity="${opacity}"/>`);
  }
  const label = escapeXml(title.length > 26 ? `${title.slice(0, 25)}…` : title);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">` +
    `<rect width="640" height="360" fill="${dark}"/>` +
    `<rect y="230" width="640" height="130" fill="${mid}" opacity="0.55"/>` +
    shapes.join("") +
    `<rect x="0" y="288" width="640" height="72" fill="${dark}" opacity="0.82"/>` +
    `<text x="24" y="332" font-family="Segoe UI,Arial,sans-serif" font-size="26" font-weight="600" fill="${light}">${label}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** 资源中心光影图标（正方形）。 */
export function resourceIconUrl(id: string, name: string): string {
  const [dark, mid, light] = paletteFor(`icon-${id}`);
  const letter = escapeXml((name.trim()[0] ?? "S").toUpperCase());
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128">` +
    `<rect width="128" height="128" rx="20" fill="${dark}"/>` +
    `<circle cx="92" cy="36" r="26" fill="${mid}" opacity="0.85"/>` +
    `<path d="M0 96 L40 60 L72 88 L104 52 L128 76 L128 128 L0 128 Z" fill="${mid}"/>` +
    `<path d="M0 108 L36 80 L70 104 L102 72 L128 92 L128 128 L0 128 Z" fill="${light}" opacity="0.7"/>` +
    `<text x="20" y="52" font-family="Segoe UI,Arial,sans-serif" font-size="34" font-weight="700" fill="${light}">${letter}</text>` +
    `</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function canvasPng(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Promise<ArrayBuffer> {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(new ArrayBuffer(0));
  draw(ctx);
  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve(new ArrayBuffer(0));
        return;
      }
      void blob.arrayBuffer().then(resolve);
    }, "image/png");
  });
}

/** 模组海报（竖版 300×400，Steam 创意工坊 poster 比例）。 */
export function modPosterPng(seed: string, title: string): Promise<ArrayBuffer> {
  const [dark, mid, light] = paletteFor(`poster-${seed}`);
  const rand = seededRandom(hashString(`poster-${seed}`));
  return canvasPng(300, 400, (ctx) => {
    ctx.fillStyle = dark;
    ctx.fillRect(0, 0, 300, 400);
    for (let i = 0; i < 18; i += 1) {
      ctx.globalAlpha = 0.08 + rand() * 0.18;
      ctx.fillStyle = rand() > 0.5 ? mid : light;
      ctx.fillRect(rand() * 300, rand() * 400, 20 + rand() * 80, 20 + rand() * 80);
    }
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = mid;
    ctx.fillRect(0, 300, 300, 100);
    ctx.globalAlpha = 1;
    ctx.fillStyle = light;
    ctx.font = "600 20px 'Segoe UI', Arial, sans-serif";
    const words = title.split(" ");
    let line = "";
    let y = 334;
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > 264 && line) {
        ctx.fillText(line, 18, y);
        y += 26;
        line = word;
      } else {
        line = next;
      }
    }
    if (line) ctx.fillText(line, 18, y);
  });
}

/** 游戏截图占位（16:10 暗色场景 + 文件名水印）。 */
export function screenshotPng(name: string): Promise<ArrayBuffer> {
  const [dark, mid, light] = paletteFor(`shot-${name}`);
  const rand = seededRandom(hashString(`shot-${name}`));
  return canvasPng(640, 400, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 400);
    sky.addColorStop(0, dark);
    sky.addColorStop(1, mid);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 400);
    // 远景房区剪影
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    for (let i = 0; i < 9; i += 1) {
      const w = 50 + rand() * 70;
      const h = 60 + rand() * 110;
      const x = i * 72 + rand() * 20;
      ctx.fillRect(x, 260 - h, w, h);
      ctx.beginPath();
      ctx.moveTo(x - 6, 260 - h);
      ctx.lineTo(x + w / 2, 260 - h - 24 - rand() * 20);
      ctx.lineTo(x + w + 6, 260 - h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 260, 640, 140);
    // 路面标线
    ctx.fillStyle = light;
    ctx.globalAlpha = 0.4;
    for (let i = 0; i < 8; i += 1) ctx.fillRect(20 + i * 84, 330, 40, 6);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.font = "14px Consolas, monospace";
    ctx.fillText(name, 16, 384);
    ctx.font = "12px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    ctx.fillText("Project Zomboid · 演示截图", 16, 24);
  });
}

const backgroundCache = new Map<string, Promise<ArrayBuffer>>();

/** 自定义 / 工坊背景：按路径哈希取一张内置壁纸的字节，保证同一背景每次一致。 */
export function backgroundBytes(path: string): Promise<ArrayBuffer> {
  const cached = backgroundCache.get(path);
  if (cached) return cached;
  const index = (hashString(path) % 4) + 1;
  const promise = fetch(`./backgrounds/${index}.jpg`).then((response) => {
    if (!response.ok) throw new Error(`背景读取失败：${path}`);
    return response.arrayBuffer();
  });
  backgroundCache.set(path, promise);
  return promise;
}