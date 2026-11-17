/** 演示页构建配置：真实前端 + 假后端，产出到 docs/promo/release-page/demo（随官网发布，纯静态）。
 *  用法：npx vite build --config vite.demo.config.ts
 *       本地预览：双击产物目录里的 启动演示.bat（或 npm 无脚本时直接跑上面的 build）
 */
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";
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

export default defineConfig({
  root: demoRoot,
  base: "./",
  publicDir: resolve(here, "public"),
  plugins: [demoRewrite(), react()],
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