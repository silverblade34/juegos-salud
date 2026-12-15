import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { fileURLToPath, URL } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Plugin } from "vite";

/** Solo en desarrollo: /dev/portadas renderiza las escenas 3D y las guarda en public/covers */
function coverCapture(): Plugin {
  return {
    name: "cover-capture",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__save-cover", (req, res) => {
        const name = new URL(req.url ?? "", "http://x").searchParams.get("name") ?? "";
        if (req.method !== "POST" || !/^[a-z0-9-]+$/.test(name)) {
          res.statusCode = 400;
          return res.end("bad request");
        }
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => chunks.push(c));
        req.on("end", () => {
          const dir = fileURLToPath(new URL("./public/covers", import.meta.url));
          mkdirSync(dir, { recursive: true });
          writeFileSync(`${dir}/${name}.webp`, Buffer.concat(chunks));
          res.end("ok");
        });
      });
    }
  };
}

export default defineConfig({
  envPrefix: ["VITE_", "NEXT_PUBLIC_"],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
  plugins: [
    react(),
    coverCapture(),
    VitePWA({
      registerType: "prompt",
      includeAssets: ["icons/*.svg", "icons/*.png"],
      manifest: {
        name: "SaludPlay — Juegos para estudiar salud",
        short_name: "SaludPlay",
        description: "Juegos educativos individuales y grupales para estudiantes de ciencias de la salud.",
        lang: "es-PE",
        theme_color: "#0b1220",
        background_color: "#0b1220",
        display: "standalone",
        start_url: "/",
        scope: "/",
        id: "/",
        orientation: "any",
        // Android/Chrome: los links de salas abren la app instalada en vez del navegador
        handle_links: "preferred",
        launch_handler: { client_mode: ["navigate-existing", "auto"] },
        // permite que la web pregunte si la app ya está instalada (getInstalledRelatedApps)
        related_applications: [{ platform: "webapp", url: "https://www.khipu.lat/manifest.webmanifest" }],
        categories: ["education", "games", "medical"],
        icons: [
          { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          { src: "icons/icon.svg", sizes: "any", type: "image/svg+xml" },
          { src: "icons/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" }
        ]
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,woff2,json,webp}"],
        // los pacientes 3D (~1.5 MB c/u) se cachean al usarse, no al instalar
        globIgnores: ["models/**", "basis/**"],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith("/basis/") || /\.(glb|gltf|ktx2|png|jpg|webp)$/.test(url.pathname),
            handler: "CacheFirst",
            options: { cacheName: "assets-3d", expiration: { maxEntries: 200 } }
          }
        ]
      }
    })
  ],
  build: {
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: { manualChunks: (id) => (/node_modules\/(three|@react-three)/.test(id) ? "three" : undefined) }
    }
  }
});
