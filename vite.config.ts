import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { buildStamp } from "./tools/pwakit/build-stamp.ts";

export default defineConfig({
	define: { __BUILD__: JSON.stringify(buildStamp()) },
	plugins: [
		react(),
		VitePWA({
			// A newer version waits until the reader asks for it (src/lib/updates.ts):
			// loading it reloads the page, and with it the question being answered.
			registerType: "prompt",
			includeAssets: [
				"favicon.svg",
				"favicon.png",
				"icons/icon-192.png",
				"icons/icon-512.png",
			],
			manifest: {
				name: "عدسات — Lenses",
				short_name: "عدسات",
				description:
					"Quranic Arabic word by word: morphology, a dependency tree, and classical iʿrāb.",
				theme_color: "#f3efe6",
				background_color: "#f3efe6",
				display: "standalone",
				start_url: "/",
				lang: "en",
				shortcuts: [
					{
						name: "Quiz — اختبار",
						short_name: "Quiz",
						url: "/#/quiz",
					},
					{
						name: "Surahs — السور",
						short_name: "Surahs",
						url: "/#/surahs",
					},
				],
				icons: [
					{
						src: "icons/icon-192.png",
						sizes: "192x192",
						type: "image/png",
					},
					{
						src: "icons/icon-512.png",
						sizes: "512x512",
						type: "image/png",
						purpose: "any maskable",
					},
				],
			},
			workbox: {
				// The pinned glob/minimatch combination misses extension wildcards.
				globPatterns: ["index.html", "assets/**"],
				manifestTransforms: [
					async (entries) => {
						const shell = entries.filter(
							(entry) =>
								!entry.url.endsWith(".woff") && !entry.url.endsWith(".woff2"),
						);
						for (const suffix of ["index.html", ".js", ".css"]) {
							if (!shell.some((entry) => entry.url.endsWith(suffix)))
								throw new Error(`Offline shell missing ${suffix}`);
						}
						return { manifest: shell };
					},
				],
				maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
				navigateFallback: "index.html",
				navigateFallbackDenylist: [/^\/data\//],
				// The library download on a first visit goes through the worker.
				clientsClaim: true,
				runtimeCaching: [
					{
						// The offline library (surah files + corpus-wide JSON) that
						// startLibrary prefetches. Uncapped: an LRU limit here would let
						// layer visits evict the surahs the reader promises offline.
						urlPattern: ({ url }) =>
							/^\/data\/quran\/(surah\/[^/]+|[^/]+)\.json$/.test(url.pathname),
						handler: "StaleWhileRevalidate",
						options: {
							cacheName: "lenses-quran",
							cacheableResponse: { statuses: [200] },
						},
					},
					{
						// One dictionary file per root, fetched when a word sheet
						// opens; kept apart so they never evict the surah layers.
						urlPattern: ({ url }) =>
							url.pathname.startsWith("/data/quran/lexicon/"),
						handler: "StaleWhileRevalidate",
						options: {
							cacheName: "lenses-quran-lexicon",
							cacheableResponse: { statuses: [200] },
							expiration: { maxEntries: 300 },
						},
					},
					{
						// Opt-in per-surah layers (syntax, qirāʾāt, mutashabih),
						// cached as they are opened. Sized above 4 × 114 files.
						urlPattern: ({ url }) => url.pathname.startsWith("/data/quran/"),
						handler: "StaleWhileRevalidate",
						options: {
							cacheName: "lenses-quran-layers",
							cacheableResponse: { statuses: [200] },
							expiration: { maxEntries: 600 },
						},
					},
					{
						urlPattern: ({ url }) =>
							url.pathname.endsWith(".woff2") || url.pathname.endsWith(".woff"),
						handler: "CacheFirst",
						options: {
							cacheName: "lenses-fonts",
							cacheableResponse: { statuses: [200] },
							expiration: { maxEntries: 40 },
						},
					},
				],
			},
			devOptions: {
				enabled: true,
				suppressWarnings: true,
			},
		}),
	],
	server: {
		host: "127.0.0.1",
		port: 43123,
	},
	preview: {
		host: "127.0.0.1",
		port: 43123,
	},
});
