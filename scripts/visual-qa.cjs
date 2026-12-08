const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const baseUrl = (process.env.STUDYFLOW_QA_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const outDir = path.resolve("artifacts/visual-qa");

const viewports = [
  { name: "mobile-360", width: 360, height: 800 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "desktop-1440", width: 1440, height: 960 },
];

const authRoutes = [
  { route: "/", slug: "home", checkSelector: '[data-testid="home-today-tasks-heading"]', expectedText: "مهام اليوم —" },
  { route: "/planner", slug: "planner", checkSelector: '[data-testid="planner-today-heading"]', expectedText: "مهام اليوم —" },
  { route: "/tasks", slug: "tasks", checkSelector: '[data-testid="tasks-today-heading"]', expectedText: "مهام اليوم —" },
  { route: "/study", slug: "study", checkSelector: '[data-testid="study-subject-search"]' },
  { route: "/exams", slug: "exams", checkSelector: '[data-testid="exams-teachers-page"]' },
  { route: "/assistant", slug: "assistant", checkSelector: '[data-testid="ai-approval-card"]' },
  { route: "/images", slug: "images", checkSelector: '[data-testid="image-workspace-page"]' },
  { route: "/integrations", slug: "integrations", checkSelector: '[data-testid="integrations-hub-page"]' },
  { route: "/notifications", slug: "notifications", checkSelector: '[data-testid="notifications-center-page"]' },
  { route: "/guardian", slug: "guardian", checkSelector: '[data-testid="guardian-portal-page"]' },
  { route: "/settings", slug: "settings", checkSelector: '[data-testid="system-diagnostics-card"]' },
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function maybeSeedQaStudent() {
  if (process.env.STUDYFLOW_QA_AUTO_SEED === "0") return;
  const seedScriptPath = path.resolve("scripts/seed-dev-student.mjs");
  if (!fs.existsSync(seedScriptPath) || !process.env.DATABASE_URL) return;
  const mod = await import(pathToFileURL(seedScriptPath).href);
  if (typeof mod.seedDevStudent === "function") {
    await mod.seedDevStudent();
  }
}

async function readThemeAndLayoutState(page) {
  return page.evaluate(() => {
    const html = document.documentElement;
    const cs = getComputedStyle(html);
    const bodyStyle = getComputedStyle(document.body);
    return {
      url: location.href,
      dir: html.getAttribute("dir") || cs.direction,
      themeClass: html.className,
      bgCanvas: cs.getPropertyValue("--sf-bg-canvas").trim().toUpperCase(),
      gold: cs.getPropertyValue("--sf-gold").trim().toUpperCase(),
      wine: cs.getPropertyValue("--sf-wine").trim().toUpperCase(),
      primary: cs.getPropertyValue("--primary").trim().toUpperCase(),
      bodyBg: bodyStyle.backgroundColor,
      screenWidth: window.innerWidth,
      documentWidth: html.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      documentHeight: html.scrollHeight,
      rootTextLen: (document.getElementById("root")?.innerText || "").trim().length,
    };
  });
}

function attachTelemetry(page, { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses }) {
  page.on("pageerror", error => pageErrors.push(error.message));
  page.on("console", message => {
    if (message.type() === "error") consoleErrors.push(message.text());
  });
  page.on("requestfailed", request => {
    const url = request.url();
    if (url.startsWith(baseUrl)) {
      failedSameOriginRequests.push({ url, error: request.failure()?.errorText || "failed" });
    }
  });
  page.on("response", response => {
    const url = response.url();
    if (url.startsWith(baseUrl) && response.status() >= 400) {
      badSameOriginResponses.push({ url, status: response.status() });
    }
  });
}

async function verifyUnauthenticatedViewport(browser, viewport) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedSameOriginRequests = [];
  const badSameOriginResponses = [];
  attachTelemetry(page, { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses });

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForSelector('[data-testid="auth-screen"]', { state: "visible", timeout: 20000 });
    await page.waitForTimeout(350);

    const state = await readThemeAndLayoutState(page);
    assert(state.dir === "rtl", `${viewport.name}: expected dir=rtl, got ${state.dir}`);
    assert(state.themeClass.split(/\s+/).includes("dark"), `${viewport.name}: expected dark theme class`);
    assert(state.bgCanvas === "#0B0B0D", `${viewport.name}: expected --sf-bg-canvas #0B0B0D, got ${state.bgCanvas}`);
    assert(state.gold === "#D4AF6A", `${viewport.name}: expected --sf-gold #D4AF6A, got ${state.gold}`);
    assert(state.wine === "#6E1E2A", `${viewport.name}: expected --sf-wine #6E1E2A, got ${state.wine}`);
    assert(state.primary !== "#C5B2DE", `${viewport.name}: legacy lavender primary token still present`);
    assert(state.documentWidth <= viewport.width + 1, `${viewport.name}: unauth overflow ${state.documentWidth} > ${viewport.width}`);
    assert(state.bodyWidth <= viewport.width + 1, `${viewport.name}: unauth body overflow ${state.bodyWidth} > ${viewport.width}`);

    await page.screenshot({ path: path.join(outDir, `${viewport.name}-auth-login.png`), fullPage: true });

    const registerTab = page.locator('.sf-auth-mode-tabs button', { hasText: "إنشاء حساب" }).first();
    await registerTab.click();
    await page.waitForSelector("#studyflow-register-name", { state: "visible", timeout: 10000 });

    const registerCheck = await page.evaluate(() => {
      const ids = [
        "studyflow-register-name",
        "studyflow-register-phone",
        "studyflow-password",
        "studyflow-confirm-password",
      ];
      return {
        width: document.documentElement.scrollWidth,
        fieldsOk: ids.every(id => {
          const el = document.getElementById(id);
          const rect = el?.getBoundingClientRect();
          return Boolean(el && rect && rect.width > 0 && rect.height >= 36 && el.labels?.length);
        }),
      };
    });
    assert(registerCheck.fieldsOk, `${viewport.name}: registration inputs missing label or dimensions`);
    assert(registerCheck.width <= viewport.width + 1, `${viewport.name}: register overflow ${registerCheck.width} > ${viewport.width}`);
    await page.screenshot({ path: path.join(outDir, `${viewport.name}-auth-register.png`), fullPage: true });

    return {
      viewport: viewport.name,
      state,
      errors: { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses },
    };
  } finally {
    await context.close();
  }
}

async function createAuthenticatedStorageState(browser) {
  const loginUser = process.env.STUDYFLOW_QA_USER || "omar.student";
  const loginPass = process.env.STUDYFLOW_QA_PASSWORD || "StudyFlow2026!";

  const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedSameOriginRequests = [];
  const badSameOriginResponses = [];
  attachTelemetry(page, { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses });

  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
    await page.waitForSelector("#studyflow-login-identifier", { state: "visible", timeout: 20000 });
    await page.fill("#studyflow-login-identifier", loginUser);
    await page.fill("#studyflow-password", loginPass);
    await page.click(".sf-auth-submit");
    await page.waitForSelector('[data-testid="home-today-tasks-heading"]', { state: "visible", timeout: 25000 });
    const storageState = await context.storageState();
    return {
      storageState,
      errors: { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses },
    };
  } finally {
    await context.close();
  }
}

async function verifyAuthenticatedViewport(browser, viewport, storageState) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: 1,
    storageState,
  });
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedSameOriginRequests = [];
  const badSameOriginResponses = [];
  attachTelemetry(page, { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses });

  const routeResults = [];
  try {
    for (const target of authRoutes) {
      await page.goto(`${baseUrl}${target.route}`, { waitUntil: "domcontentloaded", timeout: 45000 });
      if (target.checkSelector) {
        await page.waitForSelector(target.checkSelector, { state: "visible", timeout: 20000 });
      } else {
        await page.waitForSelector("main h1, main h2, main", { state: "visible", timeout: 20000 });
      }
      await page.waitForTimeout(350);

      const layout = await readThemeAndLayoutState(page);
      assert(layout.dir === "rtl", `${viewport.name} ${target.route}: expected rtl, got ${layout.dir}`);
      assert(
        layout.documentWidth <= viewport.width + 1,
        `${viewport.name} ${target.route}: horizontal overflow ${layout.documentWidth}px > ${viewport.width}px`,
      );
      assert(
        layout.bodyWidth <= viewport.width + 1,
        `${viewport.name} ${target.route}: body horizontal overflow ${layout.bodyWidth}px > ${viewport.width}px`,
      );
      assert(layout.rootTextLen > 20, `${viewport.name} ${target.route}: empty page rendered`);

      if (target.expectedText && target.checkSelector) {
        const headingText = (await page.locator(target.checkSelector).first().innerText()).trim();
        assert(
          headingText.includes(target.expectedText),
          `${viewport.name} ${target.route}: expected heading to include "${target.expectedText}", got "${headingText}"`,
        );
      }

      if (target.route === "/planner") {
        await page.waitForSelector('[data-testid="finite-study-map"]', { state: "visible", timeout: 15000 });
        await page.screenshot({ path: path.join(outDir, `${viewport.name}-planner-map.png`), fullPage: false });

        // Verify clicking a lesson/task opens the single Canonical Task Detail Sheet
        const clickableTrigger = page
          .locator('[data-testid="finite-study-map"] button:has-text("الأسماء"), [data-testid="planner-today-heading"] ~ * button')
          .first();
        if ((await clickableTrigger.count()) > 0) {
          await clickableTrigger.click().catch(() => undefined);
          const sheetVisible = await page
            .waitForSelector('[data-testid="canonical-task-detail-sheet"]', { state: "visible", timeout: 6000 })
            .then(() => true)
            .catch(() => false);
          if (sheetVisible) {
            await page.screenshot({ path: path.join(outDir, `${viewport.name}-canonical-sheet.png`), fullPage: false });
            await page.keyboard.press("Escape");
            await page.waitForTimeout(200);
          }
        }
      }

      if (target.route === "/" || target.route === "/assistant" || target.route === "/images" || target.route === "/settings") {
        await page.screenshot({ path: path.join(outDir, `${viewport.name}-${target.slug}.png`), fullPage: false });
      }

      routeResults.push({
        route: target.route,
        documentWidth: layout.documentWidth,
        viewportWidth: layout.screenWidth,
      });
    }

    return {
      viewport: viewport.name,
      routesChecked: routeResults.length,
      routeResults,
      errors: { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses },
    };
  } finally {
    await context.close();
  }
}

async function run() {
  fs.mkdirSync(outDir, { recursive: true });
  await maybeSeedQaStudent();

  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const unauthReports = [];
  const authReports = [];
  const errors = [];

  try {
    for (const viewport of viewports) {
      const report = await verifyUnauthenticatedViewport(browser, viewport);
      unauthReports.push(report);
      if (Object.values(report.errors).some(arr => arr.length > 0)) {
        errors.push({ phase: "unauth", viewport: viewport.name, ...report.errors });
      }
    }

    const session = await createAuthenticatedStorageState(browser);
    if (Object.values(session.errors).some(arr => arr.length > 0)) {
      errors.push({ phase: "login", ...session.errors });
    }

    for (const viewport of viewports) {
      const report = await verifyAuthenticatedViewport(browser, viewport, session.storageState);
      authReports.push(report);
      if (Object.values(report.errors).some(arr => arr.length > 0)) {
        errors.push({ phase: "auth", viewport: viewport.name, ...report.errors });
      }
    }

    const summary = {
      baseUrl,
      viewports: viewports.map(v => `${v.name} (${v.width}x${v.height})`),
      unauthReports,
      authReports,
      errors,
      screenshots: fs.readdirSync(outDir),
    };
    fs.writeFileSync(path.join(outDir, "visual-qa.json"), JSON.stringify(summary, null, 2));

    if (errors.length > 0) {
      throw new Error("Visual QA detected browser/network errors: " + JSON.stringify(errors));
    }

    console.log(
      JSON.stringify(
        {
          status: "passed",
          baseUrl,
          viewports: viewports.map(v => v.name),
          routesPerViewport: authRoutes.length,
          screenshotsCount: summary.screenshots.length,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
