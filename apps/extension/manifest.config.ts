import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

export default defineManifest({
  manifest_version: 3,
  name: "LiveLearn for YouTube",
  version: pkg.version,
  description:
    "Materializes interactive learning widgets below the YouTube player, matched to the concept the video is teaching right now.",
  minimum_chrome_version: "116",

  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },

  content_scripts: [
    {
      matches: ["*://www.youtube.com/*"],
      js: ["src/content/index.ts"],
      run_at: "document_idle",
      all_frames: false,
    },
    {
      matches: ["*://www.youtube.com/*"],
      js: ["src/page/bridge.ts"],
      run_at: "document_idle",
      all_frames: false,
      world: "MAIN",
    },
  ],

  icons: {
    16: "icons/icon-16.png",
    48: "icons/icon-48.png",
    128: "icons/icon-128.png",
  },

  permissions: ["storage"],
  host_permissions: ["http://127.0.0.1:8787/*", "http://localhost:8787/*"],
});
