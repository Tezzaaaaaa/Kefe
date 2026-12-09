import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
import { defineConfig, loadEnv } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, here, "KEFE_");
  return {
    root: here,
    base: "./",
    plugins: [
      {
        name: "kefe-source-development",
        apply: "serve",
        configureServer(server) {
          // Classic scripts must stay classic. Vite's import analysis otherwise
          // prepends ESM helpers to auto-sync's dynamic import, breaking its <script>.
          const classicPaths = new Set<string>();
          for (const template of ["editor.source.html", "apple-lyrics-standalone.source.html"]) {
            for (const match of readFileSync(resolve(here, template), "utf8").matchAll(/<script\b([^>]*)>/gi)) {
              if (/type=["']module["']/i.test(match[1])) continue;
              const src = /src=["']([^"']+)["']/.exec(match[1])?.[1];
              if (src && !/^(https?:)?\/\//.test(src)) classicPaths.add(new URL(src, "http://vite.local/").pathname);
            }
          }
          server.watcher.on("change", file => {
            if ([...classicPaths].some(path => resolve(here, "." + path) === file)) server.ws.send({ type: "full-reload" });
          });
          server.middlewares.use((req, res, next) => {
            const url = new URL(req.url || "/", "http://vite.local");
            if (classicPaths.has(url.pathname) && (req.method === "GET" || req.method === "HEAD")) {
              res.setHeader("Content-Type", "text/javascript");
              res.setHeader("Cache-Control", "no-cache");
              res.end(req.method === "HEAD" ? undefined : readFileSync(resolve(here, "." + url.pathname)));
              return;
            }
            const sources: Record<string, string> = {
              "/editor.html": "/editor.source.html",
              "/apple-lyrics-standalone.html": "/apple-lyrics-standalone.source.html",
              "/legal/privacy.html": "/legal-src/privacy.html",
              "/legal/terms.html": "/legal-src/terms.html",
            };
            if (sources[url.pathname]) req.url = sources[url.pathname] + url.search;
            next();
          });
        },
        transformIndexHtml: {
          order: "pre",
          handler: () => [{ tag: "script", children: "window.KEFE_DEV = true;", injectTo: "head-prepend" }],
        },
      },
      {
        name: "kefe-public-configuration",
        transformIndexHtml: {
          order: "pre",
          handler: () => [{
            tag: "script",
            // Only this public endpoint is exposed. Provider tokens must stay on the proxy.
            children: `window.KEFE_AUDIO_RECOGNITION_ENDPOINT = ${JSON.stringify(env.KEFE_AUDIO_RECOGNITION_ENDPOINT || "").replace(/</g, "\\u003c")};`,
            injectTo: "head-prepend",
          }],
        },
      },
    ],
    // Prebundle every direct runtime dependency before serving source pages. Vite's
    // late discovery can otherwise invalidate in-flight React module requests when
    // navigating between the landing page and the editor (504 outdated optimize dep).
    optimizeDeps: {
      noDiscovery: true,
      include: [
        ...Object.keys(JSON.parse(readFileSync(resolve(here, "package.json"), "utf8")).dependencies),
        "react-dom/client", "react/jsx-runtime", "react/jsx-dev-runtime",
      ],
    },
    server: {
      host: "0.0.0.0",
      allowedHosts: true,
      proxy: { "/api": { target: env.KEFE_API_PROXY_TARGET || "http://127.0.0.1:3001", changeOrigin: true } },
    },
    preview: { host: "0.0.0.0", allowedHosts: true },
    build: {
      cssCodeSplit: false,
      outDir: "dist-beui",
      emptyOutDir: true,
      rollupOptions: {
        input: {
          index: resolve(here, "index.html"),
          editor: resolve(here, "editor.source.html"),
          launchManifesto: resolve(here, "launch-manifesto.html"),
          standalone: resolve(here, "apple-lyrics-standalone.source.html"),
          privacy: resolve(here, "legal-src/privacy.html"),
          terms: resolve(here, "legal-src/terms.html"),
        },
      },
    },
  };
});
