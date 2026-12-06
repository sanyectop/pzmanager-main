import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
// @ts-expect-error type error without @types/node package
import { readFileSync } from "node:fs";
const host = process.env.TAURI_DEV_HOST;

/** 开发期把官网的推荐数据与广告图片暴露给启动器：debug 构建的 RECOMMEND_FEED_URL
 *  指向 http://127.0.0.1:10002/recommend.json，JSON 里的相对图片路径（ads/*）
 *  也从这个中间件读取，改完文件刷新页面即可看到，不用先部署公网站点。 */
function recommendFeedPlugin(): Plugin {
  const siteRoot = new URL("./docs/promo/release-page/", import.meta.url);
  const feedFile = new URL("recommend.json", siteRoot);
  const imageTypes: Record<string, string> = {
    gif: "image/gif",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    png: "image/png",
    svg: "image/svg+xml",
    webp: "image/webp",
  };
  return {
    name: "pz-recommend-feed",
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.method !== "GET" && request.method !== "HEAD") {
          next();
          return;
        }
        const pathname = (request.url ?? "").split("?")[0];
        if (pathname === "/recommend.json") {
          try {
            const body = readFileSync(feedFile);
            response.statusCode = 200;
            response.setHeader("Content-Type", "application/json; charset=utf-8");
            response.setHeader("Cache-Control", "no-store");
            response.setHeader("Access-Control-Allow-Origin", "*");
            response.end(request.method === "HEAD" ? undefined : body);
          } catch (error) {
            next(error as Error);
          }
          return;
        }
        if (pathname.startsWith("/ads/")) {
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
          const fileUrl = new URL(`ads/${name}`, siteRoot);
          if (!fileUrl.href.startsWith(siteRoot.href)) {
            next();
            return;
          }
          try {
            const body = readFileSync(fileUrl);
            response.statusCode = 200;
            response.setHeader("Content-Type", imageTypes[extension]);
            response.setHeader("Cache-Control", "no-store");
            response.end(request.method === "HEAD" ? undefined : body);
          } catch {
            next();
          }
          return;
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react(), recommendFeedPlugin()],

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 10002,
    strictPort: true,
    host: host || "127.0.0.1",
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      //    `.webview2-data` 是 WebView2 的用户数据目录（受限环境下会落在项目根），
      //    它内部有大量高频变动的缓存文件，必须排除，否则会拖垮文件监听。
      ignored: ["**/src-tauri/**", "**/.webview2-data/**"],
    },
  },
}));
