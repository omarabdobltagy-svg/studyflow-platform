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
  { route: "/", slug: "home", checkSelector: '[data-testid="hero-constellation-deck"]' },
  { route: "/planner", slug: "planner", checkSelector: "main" },
  { route: "/tasks", slug: "tasks", checkSelector: "main" },
  { route: "/study", slug: "study", checkSelector: "main" },
  { route: "/learning-map", slug: "learning-map", checkSelector: "main" },
  { route: "/assistant", slug: "assistant", checkSelector: "main" },
  { route: "/books", slug: "books", checkSelector: "main" },
  { route: "/sq3r", slug: "sq3r", checkSelector: "main" },
  { route: "/goals", slug: "goals", checkSelector: "main" },
  { route: "/routines", slug: "routines", checkSelector: "main" },
  { route: "/calendar", slug: "calendar", checkSelector: "main" },
  { route: "/settings", slug: "settings", checkSelector: "main" },
];

const captureSlugs = new Set(["home", "planner", "learning-map", "tasks", "assistant", "settings"]);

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
      background: cs.getPropertyValue("--background").trim().toUpperCase(),
      primary: cs.getPropertyValue("--primary").trim().toUpperCase(),
      gold: cs.getPropertyValue("--sf-gold").trim().toUpperCase(),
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
    const errText = request.failure()?.errorText || "failed";
    if (url.startsWith(baseUrl) && errText !== "net::ERR_ABORTED") {
      failedSameOriginRequests.push({ url, error: errText });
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
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector(".sf-login-form-card", { state: "visible", timeout: 25000 });
    const demoBtnCount = await page.locator('[data-testid="quick-demo-login"]').count();
    assert(demoBtnCount === 0, `${viewport.name}: quick-demo-login must NOT appear in production builds`);
    await page.waitForTimeout(450);

    const state = await readThemeAndLayoutState(page);
    assert(state.dir === "rtl", `${viewport.name}: expected dir=rtl, got ${state.dir}`);
    assert(state.themeClass.split(/\s+/).includes("dark"), `${viewport.name}: expected dark theme class on html`);
    assert(state.primary === "#E5BA6B", `${viewport.name}: expected --primary #E5BA6B, got ${state.primary}`);
    assert(state.background === "#060B0E", `${viewport.name}: expected --background #060B0E, got ${state.background}`);
    assert(state.primary !== "#C5B2DE" && state.primary !== "#8F79AD", `${viewport.name}: legacy pink/lavender primary still present`);
    assert(state.documentWidth <= viewport.width + 1, `${viewport.name}: unauth overflow ${state.documentWidth} > ${viewport.width}`);
    assert(state.bodyWidth <= viewport.width + 1, `${viewport.name}: unauth body overflow ${state.bodyWidth} > ${viewport.width}`);

    const loginOrbVisible = await page.locator(".sf-login-3d, svg.sf-login-graphic-svg").first().isVisible().catch(() => false);
    if (viewport.width >= 1024) {
      assert(loginOrbVisible, `${viewport.name}: expected login 3D/graphic orb visible on desktop`);
    }

    await page.screenshot({ path: path.join(outDir, `${viewport.name}-auth-login.png`), fullPage: true });

    const registerTab = page.locator('.sf-auth-mode-tabs button', { hasText: "إنشاء حساب" }).first();
    await registerTab.click();
    await page.waitForSelector("#studyflow-register-name", { state: "visible", timeout: 10000 });
    await page.waitForTimeout(200);

    const registerCheck = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      nameVisible: Boolean(document.getElementById("studyflow-register-name")?.getBoundingClientRect()?.height >= 36),
    }));
    assert(registerCheck.nameVisible, `${viewport.name}: registration name input missing dimensions`);
    assert(registerCheck.width <= viewport.width + 1, `${viewport.name}: register overflow ${registerCheck.width} > ${viewport.width}`);
    assert(registerCheck.bodyWidth <= viewport.width + 1, `${viewport.name}: register body overflow ${registerCheck.bodyWidth} > ${viewport.width}`);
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
    await page.goto(baseUrl, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector(".sf-login-form-card", { state: "visible", timeout: 25000 });
    await page.waitForSelector("#studyflow-login-identifier", { state: "visible", timeout: 15000 });
    await page.fill("#studyflow-login-identifier", loginUser);
    await page.fill("#studyflow-password", loginPass);
    await page.click(".sf-auth-submit");
    await page.waitForSelector('[data-testid="hero-constellation-deck"]', { state: "visible", timeout: 25000 });
    await page.waitForSelector(".sf-topbar-editorial", { state: "visible", timeout: 15000 });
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
  const extraRoutes = [
    ...authRoutes,
    { route: "/reminders", slug: "reminders", checkSelector: "main" },
    { route: "/settings/academic", slug: "onboarding-edit", checkSelector: "main" },
    { route: "/ai-activity", slug: "ai-activity", checkSelector: "main" },
    { route: "/not-found-check-404", slug: "not-found", checkSelector: '[data-testid="not-found-home-cta"]' },
  ];
  try {
    for (const target of extraRoutes) {
      await page.goto(`${baseUrl}${target.route}`, { waitUntil: "networkidle", timeout: 45000 });
      await page.waitForSelector(target.checkSelector || "main", { state: "visible", timeout: 25000 });
      await page.waitForTimeout(450);

      const layout = await readThemeAndLayoutState(page);
      assert(layout.dir === "rtl", `${viewport.name} ${target.route}: expected rtl, got ${layout.dir}`);
      assert(layout.themeClass.split(/\s+/).includes("dark"), `${viewport.name} ${target.route}: expected dark theme`);
      assert(layout.primary === "#E5BA6B", `${viewport.name} ${target.route}: expected --primary #E5BA6B, got ${layout.primary}`);
      assert(
        layout.documentWidth <= viewport.width + 1,
        `${viewport.name} ${target.route}: horizontal overflow ${layout.documentWidth}px > ${viewport.width}px`,
      );
      assert(
        layout.bodyWidth <= viewport.width + 1,
        `${viewport.name} ${target.route}: body horizontal overflow ${layout.bodyWidth}px > ${viewport.width}px`,
      );
      assert(layout.rootTextLen > 20, `${viewport.name} ${target.route}: empty page rendered`);

      if (target.slug !== "not-found") {
        if (viewport.width >= 1024) {
          const topbarVisible = await page.locator(".sf-topbar-editorial").first().isVisible().catch(() => false);
          assert(topbarVisible, `${viewport.name} ${target.route}: floating topbar not visible on desktop`);
        } else if (viewport.width <= 480) {
          const dockVisible = await page.locator(".sf-mobile-dock").first().isVisible().catch(() => false);
          assert(dockVisible, `${viewport.name} ${target.route}: mobile bottom dock not visible on mobile`);
          const topbarBounds = await page.evaluate(() => {
            const topbar = document.querySelector(".sf-topbar");
            if (!topbar) return null;
            const r = topbar.getBoundingClientRect();
            const btns = Array.from(topbar.querySelectorAll("button,a")).map(el => el.getBoundingClientRect());
            return {
              left: r.left,
              right: r.right,
              minChildLeft: btns.length ? Math.min(...btns.map(b => b.left)) : 0,
              maxChildRight: btns.length ? Math.max(...btns.map(b => b.right)) : 0,
            };
          });
          if (topbarBounds) {
            assert(topbarBounds.left >= -1 && topbarBounds.right <= viewport.width + 1, `${viewport.name} ${target.route}: topbar clipped (${JSON.stringify(topbarBounds)})`);
            assert(topbarBounds.minChildLeft >= -1 && topbarBounds.maxChildRight <= viewport.width + 1, `${viewport.name} ${target.route}: topbar button clipped (${JSON.stringify(topbarBounds)})`);
          }
          const hubVisible = await page.locator(".sf-hub-launcher").first().isVisible().catch(() => false);
          assert(!hubVisible, `${viewport.name} ${target.route}: floating .sf-hub-launcher must be hidden on mobile`);
        }
      }

      if (captureSlugs.has(target.slug)) {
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
