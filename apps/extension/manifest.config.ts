import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

export default defineManifest({
  manifest_version: 3,
  name: "Fourthwall — YouTube Live Preview",
  version: pkg.version,
  description:
    "Injects an interactive, live web-app preview natively into the YouTube watch page.",
  minimum_chrome_version: "111",

  action: {
    default_popup: "index.html",
    default_title: "Fourthwall Live Preview",
  },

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
  ],

  icons: {
    16: "icons/icon-16.png",
    48: "icons/icon-48.png",
    128: "icons/icon-128.png",
  },

  permissions: ["storage"],
  
  web_accessible_resources: [
    {
      resources: ["sandbox.html"],
      matches: ["*://www.youtube.com/*"],
    },
  ],

  sandbox: {
    pages: ["executor.html"],
  },

  content_security_policy: {
    sandbox:
      "sandbox allow-scripts allow-forms allow-popups allow-modals; " +
      "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; " +
      "style-src 'self' 'unsafe-inline' blob:; " +
      "img-src * data: blob:; font-src * data:; " +
      "connect-src 'self' blob: data:; child-src 'self' blob: data:;",
  },
});
