import { chromium } from "playwright";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const distDir = path.join(repoRoot, "apps", "extension", "dist");
const evidenceDir = path.join(repoRoot, "testing-evidence");
const profileDir = path.join(os.tmpdir(), "fourthwall-e2e-profile");

const scenarios = [
  {
    name: "pendulum",
    videoId: "uVRopOjQhcM",
    widgetTitle: "Pendulum lab",
    spaTargetVideoId: "phWxA89Dy94",
    spaSearchQuery: "Learn Flexbox CSS in 8 minutes",
    spaWidgetTitle: "Flexbox playground",
  },
  {
    name: "flexbox",
    videoId: "phWxA89Dy94",
    widgetTitle: "Flexbox playground",
  },
  {
    name: "neuralnet",
    videoId: "sDv4f4s2SB8",
    widgetTitle: "Neural network trainer",
  },
  {
    name: "pulley",
    videoId: "teAbundrFLs",
    widgetTitle: "Atwood machine",
  },
  {
    name: "projectile",
    videoId: "uEnUG_1TYxc",
    widgetTitle: "Projectile motion",
  },
];

const results = { startedAt: new Date().toISOString(), scenarios: [], extensionConsoleErrors: [] };

function watchConsole(page) {
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const url = message.location()?.url ?? "";
    if (url.startsWith("chrome-extension://")) {
      results.extensionConsoleErrors.push({ url, text: message.text() });
    }
  });
  page.on("pageerror", (error) => {
    const text = String(error?.stack ?? error);
    if (text.includes("chrome-extension://")) {
      results.extensionConsoleErrors.push({ url: "pageerror", text });
    }
  });
}

async function dismissConsent(page) {
  const button = page.locator(
    'button[aria-label*="Accept"], button[aria-label*="accept all"], [aria-label="Accept the use of cookies and other data for the purposes described"]',
  );
  try {
    await button.first().click({ timeout: 4000 });
  } catch {
    return;
  }
}

function startAdSkipper(page) {
  const timer = setInterval(() => {
    page
      .locator(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern")
      .first()
      .click({ timeout: 500 })
      .catch(() => undefined);
  }, 1500);
  return () => clearInterval(timer);
}

async function ensurePlaying(page, rate) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    await page.waitForSelector("video.html5-main-video", { timeout: 30000 }).catch(() => undefined);
    const playerBroken = await page
      .locator(".ytp-error")
      .count()
      .then((count) => count > 0);
    if (playerBroken) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3000);
      continue;
    }
    const timeBefore = await page.evaluate((playbackRate) => {
      const video = document.querySelector("video.html5-main-video");
      if (!video) return -1;
      video.muted = true;
      video.playbackRate = playbackRate;
      void video.play();
      return video.currentTime;
    }, rate);
    await page.waitForTimeout(2500);
    const timeAfter = await page.evaluate(
      () => document.querySelector("video.html5-main-video")?.currentTime ?? -1,
    );
    if (timeAfter > timeBefore && timeAfter >= 0) return;
    await page
      .locator(".ytp-play-button")
      .first()
      .click({ timeout: 1000 })
      .catch(() => undefined);
    await page.waitForTimeout(1500);
    const timeRetry = await page.evaluate(
      () => document.querySelector("video.html5-main-video")?.currentTime ?? -1,
    );
    if (timeRetry > timeAfter) return;
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForTimeout(3000);
  }
  throw new Error("video never started playing");
}

async function setTheme(page, dark) {
  await page.evaluate((wantDark) => {
    if (wantDark) document.documentElement.setAttribute("dark", "");
    else document.documentElement.removeAttribute("dark");
  }, dark);
  await page.waitForTimeout(400);
}

async function waitForWidget(page, title, timeoutMs, rate) {
  const start = Date.now();
  const titleLocator = page.locator("#fourthwall-host .title");
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const text = await titleLocator.textContent({ timeout: 500 }).catch(() => null);
    if (text === title) return Date.now() - start;
    const playerBroken = await page
      .locator(".ytp-error")
      .count()
      .then((count) => count > 0)
      .catch(() => false);
    if (playerBroken) {
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForTimeout(3000);
      await ensurePlaying(page, rate);
    }
    await page.waitForTimeout(500);
  }
  throw new Error(`widget "${title}" never materialized`);
}

async function screenshotWidget(page, fileName) {
  await page.locator("#fourthwall-host").scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(evidenceDir, fileName) });
}

async function exercisePendulum(page, record) {
  const readoutText = () =>
    page.locator("#fourthwall-host .ll-readout").textContent();
  const before = await readoutText();
  const slider = page.locator('#fourthwall-host input[aria-label="Length"]');
  await slider.focus();
  await page.keyboard.press("End");
  await page.waitForTimeout(700);
  const after = await readoutText();
  record.interaction = { periodBefore: before, periodAfterMaxLength: after, changed: before !== after };
  if (before === after) throw new Error("pendulum period did not react to length change");
  await page.locator("#fourthwall-host .fw-collapsible-toggle").click();
  await page.waitForTimeout(600);
  const statCount = await page.locator("#fourthwall-host .fw-stat").count();
  record.interaction.livePhysicsStats = statCount;
  if (statCount < 6) throw new Error("live physics panel missing stats");
}

async function exerciseFlexbox(page, record) {
  await page
    .locator('#fourthwall-host select[aria-label="justify-content"]')
    .selectOption("space-between");
  await page.waitForTimeout(300);
  const css = await page.locator("#fourthwall-host .ll-code").textContent();
  if (!css?.includes("justify-content: space-between")) {
    throw new Error("flexbox css output did not update");
  }
  const firstItem = page.locator("#fourthwall-host .ll-stage button").first();
  await firstItem.click();
  await page.waitForTimeout(300);
  const label = await page.locator("#fourthwall-host .ll-stage button").first().textContent();
  record.interaction = { cssUpdated: true, firstItemLabel: label };
  if (!label?.includes("grow")) throw new Error("flexbox item grow toggle failed");
}

async function exerciseNeuralnet(page, record) {
  await page.locator('#fourthwall-host button:has-text("Train")').click();
  await page.waitForFunction(() => {
    const host = document.querySelector("#fourthwall-host");
    const text = host?.shadowRoot?.querySelector(".ll-readout")?.textContent ?? "";
    const match = /epoch (\d+)/.exec(text);
    return match ? Number(match[1]) > 30 : false;
  }, { timeout: 20000 });
  const readout = await page.locator("#fourthwall-host .ll-readout").textContent();
  await page.locator('#fourthwall-host button:has-text("Pause")').click();
  record.interaction = { lossReadout: readout };
  if (!/loss 0\.\d+/.test(readout ?? "")) throw new Error("neural net loss readout missing");
}

async function exercisePulley(page, record) {
  const readoutText = () => page.locator("#fourthwall-host .ll-readout").textContent();
  const before = await readoutText();
  const slider = page.locator('#fourthwall-host input[aria-label="Right mass"]');
  await slider.focus();
  await page.keyboard.press("End");
  await page.waitForTimeout(700);
  const after = await readoutText();
  record.interaction = { accelBefore: before, accelAfterMaxMass: after, changed: before !== after };
  if (before === after) throw new Error("pulley acceleration did not react to mass change");
}

async function exerciseProjectile(page, record) {
  const readoutText = () => page.locator("#fourthwall-host .ll-readout").textContent();
  const before = await readoutText();
  const slider = page.locator('#fourthwall-host input[aria-label="Angle"]');
  await slider.focus();
  await page.keyboard.press("End");
  await page.waitForTimeout(700);
  const after = await readoutText();
  record.interaction = { rangeBefore: before, rangeAtMaxAngle: after, changed: before !== after };
  if (before === after) throw new Error("projectile range did not react to angle change");
}

const exercises = {
  pendulum: exercisePendulum,
  flexbox: exerciseFlexbox,
  neuralnet: exerciseNeuralnet,
  pulley: exercisePulley,
  projectile: exerciseProjectile,
};

async function runSpaNavigation(page, scenario, record) {
  await page.evaluate(() => {
    window.__llSpaMarker = true;
  });
  const searchBox = page.locator('input[name="search_query"], input#search').first();
  await searchBox.click({ timeout: 15000 });
  await searchBox.fill(scenario.spaSearchQuery);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/results*", { timeout: 20000 });
  const markerAfterSearch = await page.evaluate(() => window.__llSpaMarker === true);
  await page.evaluate(() => {
    window.__llSpaMarker = true;
  });
  const result = page.locator(`a[href*='${scenario.spaTargetVideoId}']:visible`).first();
  await result.waitFor({ state: "visible", timeout: 30000 });
  await result.click();
  await page.waitForURL(`**/watch?v=${scenario.spaTargetVideoId}*`, { timeout: 20000 });
  record.spaMarkerAfterSearchHop = markerAfterSearch;
  await ensurePlaying(page, 1.75);
  const markerSurvived = await page.evaluate(() => window.__llSpaMarker === true);
  const elapsed = await waitForWidget(page, scenario.spaWidgetTitle, 120000, 1.75);
  const hostCount = await page.locator("#fourthwall-host").count();
  record.spa = {
    markerSurvived,
    hostCountAfterNavigation: hostCount,
    widgetAfterNavigation: scenario.spaWidgetTitle,
    materializeMs: elapsed,
  };
  await screenshotWidget(page, "spa-navigation-after.png");
  if (!markerSurvived) throw new Error("navigation was a full reload, not spa");
  if (hostCount !== 1) throw new Error(`expected 1 host after spa nav, found ${hostCount}`);
}

async function runScenario(context, scenario) {
  const record = { name: scenario.name, videoId: scenario.videoId };
  const page = await context.newPage();
  watchConsole(page);
  const stopSkipper = startAdSkipper(page);
  try {
    await page.goto(`https://www.youtube.com/watch?v=${scenario.videoId}`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await dismissConsent(page);
    await ensurePlaying(page, 1.75);
    const playStart = Date.now();
    const elapsed = await waitForWidget(page, scenario.widgetTitle, 180000, 1.75);
    record.materializeMsFromPlayback = Date.now() - playStart;
    record.materializeMsFromDetectionWindow = elapsed;
    record.caption = await page.locator("#fourthwall-host .caption").textContent();
    const hostCount = await page.locator("#fourthwall-host").count();
    if (hostCount !== 1) throw new Error(`expected 1 host, found ${hostCount}`);
    await setTheme(page, true);
    await screenshotWidget(page, `${scenario.name}-dark.png`);
    await setTheme(page, false);
    await screenshotWidget(page, `${scenario.name}-light.png`);
    await setTheme(page, true);
    await exercises[scenario.name](page, record);
    await screenshotWidget(page, `${scenario.name}-after-interaction.png`);
    if (scenario.spaTargetVideoId) {
      await runSpaNavigation(page, scenario, record);
    }
    record.status = "pass";
  } catch (error) {
    record.status = "fail";
    record.error = String(error?.message ?? error);
    await page.screenshot({ path: path.join(evidenceDir, `${scenario.name}-failure.png`) }).catch(() => undefined);
  } finally {
    stopSkipper();
    await page.close();
  }
  results.scenarios.push(record);
  console.log(JSON.stringify(record, null, 2));
}

async function main() {
  await mkdir(evidenceDir, { recursive: true });
  await rm(profileDir, { recursive: true, force: true });
  const context = await chromium.launchPersistentContext(profileDir, {
    headless: false,
    viewport: { width: 1440, height: 900 },
    ignoreDefaultArgs: ["--enable-automation"],
    args: [
      `--disable-extensions-except=${distDir}`,
      `--load-extension=${distDir}`,
      "--autoplay-policy=no-user-gesture-required",
      "--mute-audio",
      "--lang=en-US",
    ],
  });
  try {
    for (const [index, scenario] of scenarios.entries()) {
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, 30000));
      await runScenario(context, scenario);
    }
  } finally {
    await context.close();
  }
  results.finishedAt = new Date().toISOString();
  await writeFile(path.join(evidenceDir, "results.json"), JSON.stringify(results, null, 2));
  const failed = results.scenarios.filter((s) => s.status !== "pass");
  console.log(`extension console errors: ${results.extensionConsoleErrors.length}`);
  if (failed.length > 0 || results.extensionConsoleErrors.length > 0) {
    process.exitCode = 1;
  }
}

await main();
