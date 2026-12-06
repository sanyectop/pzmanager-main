/** 演示页构建配置：真实前端 + 假后端，产出到 docs/promo/release-page/demo（随官网发布，纯静态）。
 *  用法：npx vite build --config vite.demo.config.ts
 *       本地预览：双击产物目录里的 启动演示.bat（或 npm 无脚本时直接跑上面的 build）
 */
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const demoRoot = resolve(here, "demo");
// 演示页随官网一起发布：产物直接输出到 Cloudflare Pages 站点根目录下的 demo/ 子目录，
// 线上访问地址 https://pzm.sanyec.top/demo （由站点根 _redirects 把 /demo 规范化到 /demo/）。
const outDir = resolve(here, "docs/promo/release-page/demo");
const releasePage = resolve(here, "docs/promo/release-page");

/** 把源码里指向 public 资源的绝对路径改写成相对路径（相对 base 部署必需），
 *  并把隐私协议 iframe 指到随包附带的本地 policy.html。 */
function demoRewrite(): Plugin {
  return {
    name: "demo-rewrite",
    enforce: "pre",
    transform(code, id) {
      if (!/\.(ts|tsx)$/.test(id) || id.includes("node_modules")) return null;
      let next = code.replace(/(["'`])\/(backgrounds|fonts|icons|projects|avatars)\//g, "$1./$2/");
      next = next.replace(/(["'`])\/vite\.svg(["'`])/g, "$1./vite.svg$2");
      next = next.replace(/https:\/\/pzm\.sanyec\.top\/policy\.html\?wall=true/g, "./policy.html?wall=true");
      return next === code ? null : { code: next, map: null };
    },
    buildStart() {
      this.emitFile({ type: "asset", fileName: "policy.html", source: readFileSync(resolve(releasePage, "policy.html")) });
      this.emitFile({ type: "asset", fileName: "pzm-logo.png", source: readFileSync(resolve(releasePage, "pzm-logo.png")) });
      this.emitFile({ type: "asset", fileName: "启动演示.bat", source: readFileSync(resolve(demoRoot, "启动演示.bat")) });
    },
  };
}

/** 演示里的推荐广告图：dev 直接读站点 ads/ 目录；build 时把图片一起放进 demo/ads/，
 *  这样在线演示（挂在 /demo/ 下）里的相对路径 ads/0play.jpg 也能加载。 */
function demoRecommendAssets(): Plugin {
  const adsRoot = resolve(releasePage, "ads");
  const imageTypes: Record<string, string> = {
    gif: "image/gif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    svg: "image/svg+xml",
    webp: "image/webp",
  };
  return {
    name: "demo-recommend-assets",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== "GET" && request.method !== "HEAD") {
          next();
          return;
        }
        const pathname = (request.url ?? "").split("?")[0];
        if (!pathname.startsWith("/ads/")) {
          next();
          return;
        }
        const name = pathname.slice("/ads/".length);
        const extension = name.split(".").pop()?.toLowerCase() ?? "";
        if (
          !name ||
          !(extension in imageTypes) ||
          name.includes("..") ||
          name.includes("\\")
        ) {
          next();
          return;
        }
        const file = resolve(adsRoot, name);
        if (!file.startsWith(adsRoot)) {
          next();
          return;
        }
        try {
          const body = readFileSync(file);
          response.statusCode = 200;
          response.setHeader("Content-Type", imageTypes[extension]);
          response.setHeader("Cache-Control", "no-store");
          response.end(request.method === "HEAD" ? undefined : body);
        } catch {
          next();
        }
      });
    },
    buildStart() {
      for (const name of readdirSync(adsRoot)) {
        const extension = name.split(".").pop()?.toLowerCase() ?? "";
        if (!(extension in imageTypes)) continue;
        this.emitFile({
          type: "asset",
          fileName: `ads/${name}`,
          source: readFileSync(resolve(adsRoot, name)),
        });
      }
    },
  };
}

export default defineConfig({
  root: demoRoot,
  base: "./",
  publicDir: resolve(here, "public"),
  plugins: [demoRewrite(), react(), demoRecommendAssets()],
  server: { port: 10010, strictPort: true, host: "127.0.0.1" },
  build: {
    outDir,
    emptyOutDir: true,
    target: "es2022",
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      input: {
        index: resolve(demoRoot, "index.html"),
        app: resolve(demoRoot, "app.html"),
      },
    },
  },
});