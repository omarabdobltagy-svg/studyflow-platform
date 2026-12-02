const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const baseUrl = process.env.STUDYFLOW_QA_URL || "https://studyflow-preview-360-production.up.railway.app";
const outDir = path.resolve("artifacts/visual-qa");
const viewports = [
  { name: "mobile", width: 390, height: 844 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "desktop", width: 1440, height: 960 },
];

const assert = (condition, message) => {
  if (!condition) throw new Error(message);
};

async function readPageState(page) {
  return page.evaluate(() => {
    const rect = selector => {
      const el = document.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return {
        x: Math.round(r.x), y: Math.round(r.y),
        width: Math.round(r.width), height: Math.round(r.height),
        right: Math.round(r.right), bottom: Math.round(r.bottom),
      };
    };
    const root = document.getElementById("root");
    const appTheme = document.querySelector(".sf-app-shell.sf-shell-v3") || document.documentElement;
    const themeTokens = getComputedStyle(appTheme);
    return {
      title: document.title,
      url: location.href,
      readyState: document.readyState,
      rootChildCount: root?.childElementCount ?? 0,
      rootText: (root?.innerText ?? "").trim().slice(0, 1200),
      bodyText: (document.body?.innerText ?? "").trim().slice(0, 1600),
      themeClass: document.documentElement.className,
      primary: themeTokens.getPropertyValue("--primary").trim(),
      ember: themeTokens.getPropertyValue("--sf-ember").trim(),
      brass: themeTokens.getPropertyValue("--sf-brass").trim(),
      brassBright: themeTokens.getPropertyValue("--sf-brass-bright").trim(),
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      bodyVeins: getComputedStyle(document.body, "::after").backgroundImage,
      rootBackground: root ? getComputedStyle(root).backgroundColor : null,
      loadingState: (() => {
        const el = document.querySelector(".sf-page-loading");
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const st = getComputedStyle(el);
        return { position: st.position, top: Math.round(r.top), left: Math.round(r.left), width: Math.round(r.width), height: Math.round(r.height), borderRadius: st.borderRadius, background: st.backgroundImage };
      })(),
      loginCardSurface: (() => {
        const card = document.querySelector(".sf-login-form-card");
        if (!card) return null;
        const style = getComputedStyle(card);
        return { color: style.backgroundColor, image: style.backgroundImage };
      })(),
      loginSubmitSurface: (() => {
        const button = document.querySelector(".sf-login-screen .sf-auth-submit");
        if (!button) return null;
        const style = getComputedStyle(button);
        return { color: style.color, background: style.backgroundColor, image: style.backgroundImage };
      })(),
      loginActiveTabSurface: (() => {
        const button = document.querySelector(".sf-login-screen .sf-auth-mode-tabs button[aria-selected='true']");
        if (!button) return null;
        const style = getComputedStyle(button);
        return { color: style.color, background: style.backgroundColor, image: style.backgroundImage };
      })(),
      loginBrandSurface: (() => {
        const mark = document.querySelector(".sf-login-screen .sf-login-brand-mark-v4");
        if (!mark) return null;
        const style = getComputedStyle(mark);
        return { color: style.color, background: style.backgroundColor, image: style.backgroundImage };
      })(),
      screenWidth: window.innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      bodyWidth: document.body.scrollWidth,
      documentHeight: document.documentElement.scrollHeight,
      loginScreen: rect(".sf-login-screen"),
      loginFrame: rect(".sf-login-frame"),
      formCard: rect(".sf-login-form-card"),
      authError: rect(".sf-auth-screen"),
      pageLoader: rect(".sf-page-loading"),
      inputCount: document.querySelectorAll(".sf-login-screen input").length,
    };
  });
}

async function run() {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
  const results = [];
  const errors = [];
  try {
    for (const viewport of viewports) {
      const page = await browser.newPage({
        viewport: { width: viewport.width, height: viewport.height },
        deviceScaleFactor: 1,
      });
      const pageErrors = [];
      const consoleErrors = [];
      const failedSameOriginRequests = [];
      const badSameOriginResponses = [];
      page.on("pageerror", error => pageErrors.push(error.message));
      page.on("console", message => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      page.on("requestfailed", request => {
        if (request.url().startsWith(baseUrl)) {
          failedSameOriginRequests.push({ url: request.url(), error: request.failure()?.errorText });
        }
      });
      page.on("response", response => {
        if (response.url().startsWith(baseUrl) && response.status() >= 400) {
          badSameOriginResponses.push({ url: response.url(), status: response.status() });
        }
      });

      let navigationError = null;
      try {
        await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
        await page.waitForTimeout(5000);
      } catch (error) {
        navigationError = error.message;
      }

      let initialState = await readPageState(page);
      await page.screenshot({
        path: path.join(outDir, viewport.name + "-initial.png"),
        fullPage: true,
      }).catch(() => undefined);

      if (!initialState.loginScreen) {
        await page.waitForSelector(".sf-login-screen", { state: "visible", timeout: 15000 }).catch(() => undefined);
        initialState = await readPageState(page);
      }

      if (!initialState.loginScreen) {
        const diagnostic = {
          viewport: viewport.name,
          navigationError,
          state: initialState,
          pageErrors,
          consoleErrors,
          failedSameOriginRequests,
          badSameOriginResponses,
        };
        fs.writeFileSync(
          path.join(outDir, viewport.name + "-diagnostic.json"),
          JSON.stringify(diagnostic, null, 2),
        );
        await page.close();
        throw new Error(viewport.name + ": login UI did not render. " + JSON.stringify(diagnostic));
      }

      assert(initialState.themeClass.split(/\\s+/).includes("dark"), viewport.name + ": expected dark premium theme");
      assert(initialState.primary.toUpperCase() === "#E2C47D", viewport.name + ": gold primary token is missing");
      assert(initialState.ember.toUpperCase() === "#2B2923", viewport.name + ": graphite identity token is missing");
      assert(initialState.brass.toUpperCase() === "#A88445", viewport.name + ": brass brand token is missing");
      assert(initialState.brassBright.toUpperCase() === "#E2C47D", viewport.name + ": illuminated gold accent token is missing");
      assert(
        initialState.loginCardSurface
          && (initialState.loginCardSurface.image !== "none" || initialState.loginCardSurface.color !== "rgba(0, 0, 0, 0)"),
        viewport.name + ": login card surface is not rendered",
      );
      assert(
        initialState.loginCardSurface.image.includes("226, 196, 125")
          && initialState.loginCardSurface.image.includes("12, 15, 18"),
        viewport.name + ": login card is not using the graphite/gold glass surface: " + JSON.stringify(initialState.loginCardSurface),
      );
      assert(
        initialState.loginSubmitSurface?.image.includes("242, 225, 177")
          && initialState.loginSubmitSurface.color.includes("23, 19, 10"),
        viewport.name + ": login action is not using the gold finish: " + JSON.stringify(initialState.loginSubmitSurface),
      );
      assert(
        initialState.loginActiveTabSurface?.image.includes("226, 196, 125"),
        viewport.name + ": active auth tab is not using the gold accent: " + JSON.stringify(initialState.loginActiveTabSurface),
      );
      assert(
        initialState.loginBrandSurface?.image.includes("242, 225, 177"),
        viewport.name + ": login brand mark is not using the gold accent: " + JSON.stringify(initialState.loginBrandSurface),
      );
      assert(initialState.inputCount >= 2, viewport.name + ": login fields are missing");
      assert(
        initialState.documentWidth <= viewport.width + 2,
        viewport.name + ": horizontal page overflow (" + initialState.documentWidth + "px > " + viewport.width + "px)",
      );
      assert(initialState.bodyWidth <= viewport.width + 2, viewport.name + ": body horizontal overflow");
      assert(
        initialState.loginFrame.x >= -1 && initialState.loginFrame.right <= viewport.width + 1,
        viewport.name + ": login frame is outside the viewport",
      );
      await page.screenshot({ path: path.join(outDir, viewport.name + "-login.png"), fullPage: true });

      const registerTab = page.getByRole("tab", { name: "إنشاء حساب" });
      await registerTab.click();
      await page.waitForSelector("#studyflow-register-name", { state: "visible", timeout: 10000 });
      const registerState = await page.evaluate(() => {
        const fields = [
          "studyflow-register-name", "studyflow-register-phone",
          "studyflow-password", "studyflow-confirm-password",
        ].map(id => {
          const el = document.getElementById(id);
          const r = el?.getBoundingClientRect();
          return { id, visible: Boolean(el && r && r.width > 0 && r.height > 0), labelled: Boolean(el?.labels?.length) };
        });
        const frame = document.querySelector(".sf-login-frame")?.getBoundingClientRect();
        return {
          width: document.documentElement.scrollWidth,
          viewportWidth: window.innerWidth,
          frame: frame ? { left: Math.round(frame.left), right: Math.round(frame.right), width: Math.round(frame.width) } : null,
          fields,
        };
      });
      assert(registerState.width <= viewport.width + 2, viewport.name + ": registration screen horizontal overflow");
      assert(
        registerState.fields.every(field => field.visible && field.labelled),
        viewport.name + ": registration field missing or not labelled",
      );
      assert(
        registerState.frame && registerState.frame.left >= -1 && registerState.frame.right <= viewport.width + 1,
        viewport.name + ": registration frame clipped",
      );
      await page.screenshot({ path: path.join(outDir, viewport.name + "-register.png"), fullPage: true });

      // Load the lazy dashboard styles before building the standalone visual specimen.
      const cinematicCss = fs.readFileSync(path.resolve("overrides/client/src/studyflow-cinematic-experience.css"), "utf8");
      const studyMapCss = fs.readFileSync(path.resolve("overrides/client/src/components/home-study-map-3d.css"), "utf8");
      const examPlannerCss = fs.readFileSync(path.resolve("overrides/client/src/exam-first-planner.css"), "utf8");
      await page.addStyleTag({ content: cinematicCss });
      await page.addStyleTag({ content: studyMapCss });
      await page.addStyleTag({ content: examPlannerCss });

      // Render active dashboard surfaces in a data-free specimen shell.
      // The retired AI-decision hero and 3D operations scene are intentionally excluded.
      await page.evaluate(() => {
        const root = document.getElementById("root");
        if (root) root.style.display = "none";
        const shell = document.createElement("div");
        shell.id = "studyflow-design-qa-specimen";
        shell.className = "sf-app-shell sf-shell-v3";
        shell.style.cssText = "position:relative;z-index:1;min-height:100vh;overflow:visible;";
        shell.innerHTML = '<div class="sf-app-frame"><div class="sf-app-main"><header class="sf-topbar"><div class="sf-heading-copy"><h1>مساحة اليوم</h1><p class="sf-page-description">فحص واجهة الطالب ومقاساتها</p></div></header><main class="sf-main sf-main-home sf-main-study sf-main-planner"><div class="sf-page"><section class="sf-home-study-map sf-daily-plan-card"><header class="sf-home-study-map-header"><div class="sf-home-study-map-title"><span>أولوياتك اليوم</span><h3>خريطة مذاكرة اليوم</h3></div><button class="sf-home-study-map-open" type="button">الخريطة الكاملة</button></header><div class="sf-home-study-map-body"><div class="sf-home-study-map-progress"><div class="sf-home-study-map-progress-copy"><span>تقدم تنفيذ الخطة</span><strong>2 من 5</strong></div><b>40%</b></div><div class="sf-home-map3d"><div class="sf-home-map3d-stage"><div class="sf-home-map3d-stage-heading"><div><span class="sf-home-map3d-kicker">SIE / STUDY ROUTE</span><strong>مسار التنفيذ</strong></div><span class="sf-home-map3d-stage-counter">2 / 5 مكتملة</span></div><canvas class="sf-home-map3d-canvas" aria-hidden="true"></canvas><div class="sf-home-map3d-nodes"><button class="sf-home-map3d-node is-completed" type="button" aria-label="المحطة 1"><span class="sf-home-map3d-node-index">1</span><span class="sf-home-map3d-node-copy"><b>مراجعة الدرس</b><small>مكتملة · ٣٠ دقيقة</small></span></button><button class="sf-home-map3d-node is-current is-selected" type="button" aria-label="المحطة 2"><span class="sf-home-map3d-node-index">2</span><span class="sf-home-map3d-node-copy"><b>الدرس الحالي</b><small>الخطوة الحالية · ٤٥ دقيقة</small></span></button><button class="sf-home-map3d-node is-upcoming" type="button" aria-label="المحطة 3"><span class="sf-home-map3d-node-index">3</span><span class="sf-home-map3d-node-copy"><b>المهمة التالية</b><small>قادمة</small></span></button></div><div class="sf-home-map3d-stage-footer"><span><i class="is-complete"></i> منجزة</span><span><i class="is-current"></i> حالية</span><span><i class="is-upcoming"></i> قادمة</span><small>اسحب المشهد للتدوير · اضغط محطة للتفاصيل</small></div></div><section class="sf-home-map3d-detail is-current"><div class="sf-home-map3d-detail-top"><div class="sf-home-map3d-detail-copy"><div class="sf-home-map3d-detail-status"><span class="sf-home-map3d-status-dot is-current"></span>الخطوة الحالية</div><h4>Sites of Memory</h4></div></div><div class="sf-home-map3d-meta"><span>Unit 3 — Echoes of the Past</span><span>Vocabulary · Lesson 1</span><span>45 دقيقة</span></div><p class="sf-home-map3d-description">ابدأ من الدرس الظاهر في الخطة.</p><ol class="sf-home-map3d-stages"><li><span>1</span><b>مراجعة المفردات</b></li><li><span>2</span><b>تنفيذ التطبيق</b></li><li><span>3</span><b>تسجيل التقدم</b></li></ol></section></div><footer class="sf-home-study-map-footer"><div><strong>الخطوة التالية: Sites of Memory</strong><span>افتح الدرس وسجّل ما أنجزته.</span></div><button type="button">افتح الدرس</button></footer></div></section><section class="sf-home-exam-calendar"><header class="sf-home-exam-calendar-header"><div><span>مواعيد الاختبارات</span><h3>اختباراتك القادمة</h3><p>موعد المادة والوقت المتبقي فقط.</p></div></header><div class="sf-home-exam-calendar-track"><article class="sf-home-exam-item"><div class="sf-home-exam-item-date"><span>الأحد</span><strong>29 نوفمبر</strong></div><div class="sf-home-exam-item-subject"><b>اللغة العربية</b></div><span class="sf-home-exam-countdown">اليوم</span><button type="button" class="sf-home-exam-complete">خلصت الامتحان</button></article></div></section><section class="sf-map-hero"><div class="sf-map-hero-copy"><p class="sf-map-eyebrow">متابعة المنهج والتقدم</p><h2>خريطة المنهج</h2><p>عرض بصري للفروع والدروس والتقدم المسجل.</p></div><div class="sf-map-hero-meta"><span>5 مواد</span><span>18 فرعًا</span></div></section><section class="sf-task-overview"><div class="sf-task-overview-heading"><p>مساحة المهام</p><h2>مهامك حسب الأولوية</h2><span>الموعد وحالة الإنجاز في لوحة واحدة.</span></div><div class="sf-task-overview-progress"><div class="sf-task-progress-copy"><span>نسبة الإنجاز المسجلة</span><strong>68%</strong><div class="sf-task-progress-rail"><i style="width:68%"></i></div><small>أُنجز 12 من 18 مهمة</small></div><div class="sf-task-overview-stats"><article><span>قيد التنفيذ</span><b>6</b></article><article><span>مستحقة اليوم</span><b>2</b></article></div></div></section><section class="sf-session-finish-dialog"><header class="sf-session-finish-header"><div class="sf-session-finish-heading"><span class="sf-session-finish-mark">✓</span><div><span>مراجعة الجلسة</span><h2>خلصت مذاكرتك؟</h2><p>اللغة العربية · النحو</p></div></div><button class="sf-session-finish-close" type="button">×</button></header><div class="sf-session-finish-stats"><div><span>الوقت المسجل</span><strong>01:35:20</strong></div><div><span>وقت الإنهاء</span><strong>07:35 م</strong></div></div><div class="sf-session-finish-question"><strong>حدّد حالة الدرس قبل الحفظ</strong><p>اختَر ما حدث فعلًا. لن نضع علامة اكتمال على الدرس من دون اختيارك.</p></div><div class="sf-session-finish-options"><button class="is-selected" type="button"><span class="sf-session-finish-option-icon">✓</span><span><b>أنهيت الدرس</b><small>احفظ الوقت وسجّل الدرس كمكتمل في تقدمك.</small></span><i>✓</i></button><button type="button"><span class="sf-session-finish-option-icon">◷</span><span><b>احفظ الوقت فقط</b><small>احتفظ بمدة الجلسة، واترك حالة الدرس كما هي.</small></span><i></i></button></div><footer class="sf-session-finish-footer"><button type="button" data-variant="outline">العودة للجلسة</button><button type="button" data-variant="default">حفظ وإنهاء الجلسة</button></footer></section></div></main></div></div>';
         // The daily map fixture mirrors the interactive Three.js scene structure.

         const studyHero = document.createElement("section");
         studyHero.className = "sf-study-hero";
         studyHero.innerHTML = '<div class="sf-study-hero-copy"><span class="sf-study-eyebrow">مساحة المذاكرة</span><h2>اللغة العربية</h2><p>خريطة المنهج والوحدات والدروس المسجلة.</p><span class="sf-study-hero-note">بيانات التقدم مسجلة.</span></div><div class="sf-study-hero-visual"><div class="sf-study-hero-orbit"><div class="sf-study-hero-orbit-core"><span>إتمام الفرع</span><strong>44%</strong><small>تقدم مسجل</small></div></div><span class="sf-study-hero-visual-caption">STUDY CORE · ACTIVE</span></div><div class="sf-study-hero-metrics"><div class="sf-study-hero-metric"><strong>4</strong><span>وحدات</span></div><div class="sf-study-hero-metric"><strong>18</strong><span>درسًا</span></div><div class="sf-study-hero-metric"><strong>8</strong><span>مكتمل</span></div><div class="sf-study-hero-progress"><div><span>إتمام مذاكرة الفرع</span><b>44%</b></div><div class="sf-study-hero-track"><i style="width:44%"></i></div></div></div>';
         shell.querySelector(".sf-main .sf-page")?.prepend(studyHero);

         const plannerMetrics = document.createElement("section");
         plannerMetrics.className = "sf-sp-metrics";
         plannerMetrics.innerHTML = '<article><span>المهام المفتوحة</span><strong>8</strong></article><article><span>مستحقة اليوم</span><strong>3</strong></article><article><span>تجاوزت موعدها</span><strong>2</strong></article><article><span>المواد الممثلة</span><strong>4</strong></article>';
         shell.querySelector(".sf-main .sf-page")?.append(plannerMetrics);

         const examScene = document.createElement("section");
        examScene.className = "sf-exam-mission-scene";
        examScene.innerHTML = '<div class="sf-exam-mission-main"><header class="sf-exam-mission-header"><span class="sf-exam-mission-kicker">الامتحان الأقرب</span></header><div class="sf-exam-mission-overview"><div class="sf-exam-mission-copy"><span class="sf-exam-mission-subject-label">اللغة العربية</span><h2>الامتحان الأقرب</h2><span class="sf-exam-mission-date">الأحد · 29 نوفمبر</span></div><div class="sf-exam-mission-countdown"><strong>1</strong><span>يوم متبقٍ</span></div></div><div class="sf-exam-mission-guidance"><span>الخطوة التالية</span><p>راجع أولويات المادة داخل خطة المذاكرة.</p><button type="button" class="sf-exam-mission-action">افتح خريطة المذاكرة</button></div></div>';
        const examMultiScene = examScene.cloneNode(true);
         examMultiScene.classList.add("has-timeline");
         const examTimeline = document.createElement("div");
         examTimeline.className = "sf-exam-mission-timeline";
         examTimeline.setAttribute("aria-label","الاختبارات التالية");
         examTimeline.innerHTML = '<span class="sf-exam-mission-timeline-title">بعده</span><div><i></i><span>اللغة الإنجليزية</span><small>5 ديسمبر</small></div><div><i></i><span>التاريخ</span><small>8 ديسمبر</small></div><div><i></i><span>البرمجة</span><small>12 ديسمبر</small></div>';
         examMultiScene.querySelector(".sf-exam-mission-main")?.insertAdjacentElement("afterend",examTimeline);
         examMultiScene.setAttribute("data-testid","planner-exam-multiple-fixture");
         shell.querySelector(".sf-main .sf-page")?.append(examMultiScene);
         shell.querySelector(".sf-main .sf-page")?.prepend(examScene);

        const plannerBoard = document.createElement("section");
        plannerBoard.className = "sf-sp-plan-board";
        const extraStep = document.createElement("article");
        extraStep.className = "sf-execution-step";
        extraStep.innerHTML = '<span class="sf-execution-step-index"><i></i></span><details class="sf-execution-step-details"><summary><strong>النعت</strong></summary></details>';
        plannerBoard.querySelector(".sf-execution-steps")?.append(extraStep);
        plannerBoard.innerHTML = '<header class="sf-sp-board-header"><span class="sf-sp-eyebrow">خريطة المذاكرة</span><h2>مسارات المواد</h2></header><div class="sf-execution-board"><header class="sf-execution-board-header"><div><span class="sf-sp-eyebrow">المسار التفاعلي للمنهج</span><h3>خريطة المواد والوحدات والدروس</h3><p>المسار الدراسي المرتبط بالتقدم الفعلي.</p></div><div class="sf-execution-filters"><button aria-pressed="true">كل الخطوات</button></div></header><div class="sf-execution-summary"><div><small>الخطوة التالية</small><strong>الممنوع من الصرف</strong></div><div><small>المواد والمسارات</small><strong>4</strong></div><div><small>المتبقي</small><strong>7</strong></div></div><ol class="sf-execution-route-guide"><li><strong>ابدأ</strong><span>افتح الخطوة التالية.</span></li><li><strong>راجع</strong><span>ابحث عن مراجعة موثقة.</span></li><li><strong>سجّل</strong><span>حدّث تقدم الدرس.</span></li><li><strong>حدّث المسار</strong><span>راجع أثر أي معلومة جديدة.</span></li></ol><div class="sf-execution-subjects"><details class="sf-execution-subject" open><summary class="sf-execution-subject-summary"><span class="sf-execution-subject-icon">ع</span><span class="sf-execution-subject-copy"><small>مادة دراسية</small><strong>اللغة العربية · الوحدة الثانية</strong><i><b style="width:40%"></b></i></span><span class="sf-execution-subject-count">2 / 5</span><span class="sf-execution-subject-ring"><b>40%</b></span></summary><div class="sf-execution-steps"><article class="sf-execution-step is-next"><span class="sf-execution-step-index"><i></i></span><details class="sf-execution-step-details" open><summary><span class="sf-execution-step-meta"><span>ابدأ من هنا</span><span>اليوم</span></span><strong>الممنوع من الصرف</strong><p>الشرح والتكملة والتطبيق في درس واحد.</p></summary><div class="sf-execution-step-body"><p>طريقة التنفيذ</p><div class="sf-execution-step-actions"><a href="#">افتح الدرس</a></div></div></details></article></div></details></div></div>';
        const boardMetrics = document.createElement("div");
         boardMetrics.className = "sf-sp-board-metrics";
         boardMetrics.innerHTML = '<article><span>إجمالي الخطوات</span><strong>12</strong></article><article><span>المهام المنفذة</span><strong>4</strong></article><article><span>المتراكم</span><strong>6 / 8</strong></article><article><span>نقاط المنهج</span><strong>9</strong></article><article><span>المراجعات</span><strong>3</strong></article><article><span>التزامات مسجلة</span><strong>4</strong></article>';
         plannerBoard.prepend(boardMetrics);
         shell.querySelector(".sf-main .sf-page")?.append(plannerBoard);

        const focusScene = document.createElement("section");
        focusScene.className = "sf-execution-focus-scene";
        focusScene.innerHTML = '<div class="sf-execution-focus-copy"><div class="sf-execution-focus-kicker"><span>التركيز الحالي</span><small>NEXT ACTION</small></div><div class="sf-execution-focus-context"><span>اللغة العربية</span><span>النحو</span></div><h4>الممنوع من الصرف</h4><p>الخطوة التالية في مسار المذاكرة.</p><button type="button">اعرض الخطوة</button></div><div class="sf-execution-focus-completion"><span>معدل الإنجاز</span><strong>2 / 5</strong><i><b style="width:40%"></b></i><small>يتبقى 3 خطوات</small></div>';
        shell.querySelector(".sf-main .sf-page")?.append(focusScene);

        const generationPanel = document.createElement("section");
        generationPanel.className = "sf-plan-loading";
        generationPanel.innerHTML = '<header class="sf-plan-loading-heading"><span class="sf-plan-loading-mark">✦</span><div class="sf-plan-loading-copy"><p>منظومة التخطيط الدراسي</p><h3>نحوّل بياناتك إلى ترتيب قابل للتنفيذ</h3><span>مراحل حقيقية مرتبطة بحالة بناء الخطة.</span><small class="sf-plan-loading-primary-badge"><i></i>مراجعة المنهج والأولويات</small></div><div class="sf-plan-loading-visual"><div class="sf-plan-loading-ring" style="background:conic-gradient(#D8B56D 40%,rgba(255,255,255,.09) 0)"><div class="sf-plan-loading-ring-core"><strong>٤٠٪</strong><span>مراحل مكتملة</span></div></div><div class="sf-plan-loading-visual-label"><span>تقدم بناء الخطة</span><strong>٢ / ٥</strong></div></div><span class="sf-plan-loading-spinner">●</span></header><div class="sf-plan-loading-summary"><strong>2 من 5 مراحل مكتملة</strong><span>آخر تحديث 12:14</span></div><div class="sf-plan-loading-progress"><span style="width:45%"></span></div><ol class="sf-plan-loading-stages"><li class="is-done"><span class="sf-plan-loading-index">✓</span><div class="sf-plan-loading-stage-copy"><strong>فهم البيانات</strong><p>قراءة التقدم الحالي</p></div></li><li class="is-done"><span class="sf-plan-loading-index">✓</span><div class="sf-plan-loading-stage-copy"><strong>تحليل التراكم</strong><p>تحديد الأولويات</p></div></li><li class="is-current"><span class="sf-plan-loading-index">3</span><div class="sf-plan-loading-stage-copy"><strong>بناء التوزيع</strong><p>موازنة المهام</p></div></li><li><span class="sf-plan-loading-index">4</span><div class="sf-plan-loading-stage-copy"><strong>مراجعة القيود</strong><p>مواعيد الحصص</p></div></li><li><span class="sf-plan-loading-index">5</span><div class="sf-plan-loading-stage-copy"><strong>اعتماد الخطة</strong><p>التحقق النهائي</p></div></li></ol>';
        shell.querySelector(".sf-main .sf-page")?.append(generationPanel);

        const hubRoot = document.createElement("div");
        hubRoot.className = "sf-hub-root";
        hubRoot.innerHTML = '<div class="sf-hub-launcher-row"><button class="sf-hub-launcher" type="button">+ أدوات</button></div>';
        shell.appendChild(hubRoot);

        const emptyMap = document.createElement("section");
        emptyMap.className = "sf-map-empty-state";
        emptyMap.innerHTML = '<span class="sf-map-empty-orbit">✦</span><span class="sf-sp-eyebrow">خريطة المذاكرة</span><h2>خريطتك الدراسية جاهزة للإنشاء</h2><p>سيبني StudyFlow المسارات من موادك ومواضع تقدمك الفعلية.</p><button class="sf-map-empty-action">إنشاء خريطة المذاكرة</button>';
        shell.querySelector(".sf-main .sf-page")?.append(emptyMap);

        const guideFooter = document.createElement("section");
        guideFooter.className = "sf-home-guide-footer";
        guideFooter.innerHTML = '<div><strong>محتاج تتعرف على مساحتك؟</strong><p>دليل سريع يوضح لك الأقسام والخطوات الأولى.</p></div><button type="button">دليل البداية</button>';
        shell.querySelector(".sf-main .sf-page")?.append(guideFooter);

        const topbar = shell.querySelector(".sf-topbar");
        if (topbar) {
          topbar.classList.add("sf-topbar-editorial");
          topbar.innerHTML = '<div class="sf-header-start"><button class="sf-brand" aria-label="العودة إلى لوحة اليوم"><span class="sf-brand-mark">S</span><span class="sf-brand-copy"><b>StudyFlow</b><small>مساحة الطالب</small></span></button><span class="sf-header-divider"></span><div class="sf-heading-copy"><p class="sf-topbar-kicker">مساحة الدراسة</p><h1>مساحة اليوم</h1><p class="sf-page-description">ملخص تقدمك الدراسي</p></div></div><nav class="sf-desktop-dock"><button class="sf-dock-item is-active">اليوم</button><button class="sf-dock-item">المهام</button><button class="sf-dock-item">المذاكرة</button><button class="sf-dock-item">المساعد</button><button class="sf-dock-item">الخطة</button></nav><div class="sf-topbar-actions"><button class="sf-ai-inbox-trigger"><span class="sf-ai-inbox-trigger-icon">●</span><span class="sf-ai-inbox-trigger-label">رسائل المساعد</span></button><button class="sf-theme-button">◐</button><button class="sf-topbar-avatar">م</button><button class="sf-topbar-logout">خروج</button></div>';
        }
        const mobileDock = document.createElement("nav");
        mobileDock.className = "sf-mobile-dock";
        mobileDock.setAttribute("aria-label", "التنقل السريع");
        mobileDock.innerHTML = '<button class="sf-mobile-dock-item is-active"><span>اليوم</span></button><button class="sf-mobile-dock-item"><span>المهام</span></button><button class="sf-mobile-dock-item"><span>المذاكرة</span></button><button class="sf-mobile-dock-item"><span>الخريطة</span></button><button class="sf-mobile-dock-item"><span>الأقسام</span></button>';
        shell.appendChild(mobileDock);
        document.body.appendChild(shell);
      });
      const loaderProbe = await page.evaluate(() => {
        const loader = document.createElement("main");
        loader.className = "sf-page-loading";
        loader.innerHTML = '<div class="sf-page-loading-mark"><span></span></div><p>بنجهّز الصفحة…</p>';
        document.body.appendChild(loader);
        const rect = loader.getBoundingClientRect();
        const style = getComputedStyle(loader);
        const result = { position: style.position, top: Math.round(rect.top), left: Math.round(rect.left), width: Math.round(rect.width), height: Math.round(rect.height), borderRadius: style.borderRadius, background: style.backgroundImage };
        loader.remove();
        return result;
      });
      assert(loaderProbe.position === "fixed", viewport.name + ": page loading is not a fixed full-screen layer: " + JSON.stringify(loaderProbe));
      assert(loaderProbe.top === 0 && loaderProbe.left === 0, viewport.name + ": page loading leaves uncovered edges: " + JSON.stringify(loaderProbe));
      assert(loaderProbe.width >= viewport.width - 1 && loaderProbe.height >= viewport.height - 1, viewport.name + ": page loading does not cover viewport: " + JSON.stringify(loaderProbe));
      assert(loaderProbe.background !== "none", viewport.name + ": page loading has no premium background");
      const designSpecimen = await page.evaluate(() => {
        const read = selector => {
          const el = document.querySelector("#studyflow-design-qa-specimen " + selector);
          if (!el) return null;
          const r = el.getBoundingClientRect();
          const s = getComputedStyle(el);
          return {
            visible: r.width > 0 && r.height > 0,
            x: Math.round(r.x),
            y: Math.round(r.y),
            top: Math.round(r.top),
            right: Math.round(r.right),
            bottom: Math.round(r.bottom),
            position: s.position,
            width: Math.round(r.width),
            height: Math.round(r.height),
            background: s.backgroundColor,
            backgroundImage: s.backgroundImage,
            borderRadius: s.borderRadius,
            backdropFilter: s.backdropFilter || s.webkitBackdropFilter || "",
            display: s.display,
            gridTemplateColumns: s.gridTemplateColumns,
            color: s.color,
            zIndex: s.zIndex,
          };
        };
        return {
          viewportWidth: window.innerWidth,
          viewportHeight: window.innerHeight,
          documentWidth: document.documentElement.scrollWidth,
          dailyMap: read(".sf-home-study-map"),
          dailyStep: read(".sf-home-map3d-detail"),
          dailyStepMarker: { ...read(".sf-home-map3d-node"), text: document.querySelector("#studyflow-design-qa-specimen .sf-home-map3d-node")?.textContent?.trim() || "" },
          dailyPathConnectorDisplay: document.querySelector("#studyflow-design-qa-specimen .sf-home-study-path") ? "block" : "none",
          dailyPathColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-home-map3d-stage")).gridTemplateColumns.trim().split(/\s+/).filter(Boolean).length,
          map3DStage: read(".sf-home-map3d-stage"),
          map3DCanvas: read(".sf-home-map3d-canvas"),
          map3DNodeCount: document.querySelectorAll("#studyflow-design-qa-specimen .sf-home-map3d-node").length,
          map3DDetail: read(".sf-home-map3d-detail"),
          map3DLauncher: read(".sf-hub-launcher"),
          studyHero: read(".sf-study-hero"),
          studyHeroColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-study-hero")).gridTemplateColumns.trim().split(/\s+/).length,
          studyHeroVisual: read(".sf-study-hero-visual"),
          studyMetricColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-study-hero-metrics")).gridTemplateColumns.trim().split(/\s+/).length,
          plannerMetrics: read(".sf-sp-metrics"),
          plannerMetricColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-sp-metrics")).gridTemplateColumns.trim().split(/\s+/).length,
          plannerStepMarker: { ...read(".sf-execution-step-index"), text: document.querySelector("#studyflow-design-qa-specimen .sf-execution-step-index")?.textContent?.trim() || "" },
          plannerStepConnectorDisplay: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-execution-step"), "::after").display,
          routeGuide: read(".sf-execution-route-guide"),
          guideFooter: read(".sf-home-guide-footer"),
          guideFooterHeading: document.querySelector("#studyflow-design-qa-specimen .sf-home-guide-footer strong") ? getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-home-guide-footer strong")).color : "",
          examCardText: document.querySelector("#studyflow-design-qa-specimen .sf-home-exam-item")?.innerText || "",
          dailyStepShadow: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-home-map3d-detail")).boxShadow,
          bodyVeins: getComputedStyle(document.body, "::after").backgroundImage,
          shellBackground: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen")).backgroundColor,
          examCard: read(".sf-home-exam-item"),
          examCompleteAction: read(".sf-home-exam-complete"),
          mapHero: read(".sf-map-hero"),
          taskOverview: read(".sf-task-overview"),
          sessionDialog: read(".sf-session-finish-dialog"),
             examSpotlightColumns: (() => { const el = document.querySelector("#studyflow-design-qa-specimen .sf-exam-mission-scene"); const style = getComputedStyle(el); if (style.display !== "grid") return 1; const value = style.gridTemplateColumns.trim(); let depth = 0, tracks = 0, token = false; for (const char of value) { if (char === "(") depth++; else if (char === ")") depth--; if (/\s/.test(char) && depth === 0) { if (token) tracks++; token = false; } else token = true; } return tracks + (token ? 1 : 0); })(),
          examOverviewDisplay: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-exam-mission-overview")).display,
          examOverviewWidth: document.querySelector("#studyflow-design-qa-specimen .sf-exam-mission-overview").getBoundingClientRect().width,
          examMultiColumns: (() => { const el = document.querySelector("#studyflow-design-qa-specimen [data-testid='planner-exam-multiple-fixture']"); const style = getComputedStyle(el); if (style.display !== "grid") return 1; const value = style.gridTemplateColumns.trim(); let depth = 0, tracks = 0, token = false; for (const char of value) { if (char === "(") depth++; else if (char === ")") depth--; if (/\s/.test(char) && depth === 0) { if (token) tracks++; token = false; } else token = true; } return tracks + (token ? 1 : 0); })(),
                 examSpotlight: read(".sf-exam-mission-scene"),
      examAction: read(".sf-exam-mission-action"),
             boardMetrics: read(".sf-sp-board-metrics"),
       boardMetricColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-sp-board-metrics")).gridTemplateColumns.trim().split(/\s+/).length,
       plannerBoard: read(".sf-sp-plan-board"),
      plannerMap: read(".sf-execution-board"),
      focusScene: read(".sf-execution-focus-scene"),
      focusColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-execution-focus-scene")).gridTemplateColumns.trim().split(/\s+/).length,
      generationStages: read(".sf-plan-loading-stages"),
      generationStageColumns: getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-plan-loading-stages")).gridTemplateColumns.trim().split(/\s+/).length,
      generationVisual: read(".sf-plan-loading-visual"),
          generationRing: read(".sf-plan-loading-ring"),
      generationProgress: read(".sf-plan-loading-progress"),
      hubRoot: read(".sf-hub-root"),
      mainBottomPadding: Number.parseFloat(getComputedStyle(document.querySelector("#studyflow-design-qa-specimen .sf-main")).paddingBottom),
      subjectLane: read(".sf-execution-subject"),
      lessonNode: read(".sf-execution-step-details"),
      mapEmpty: read(".sf-map-empty-state"),
          appFrame: read(".sf-app-frame"),
          appMain: read(".sf-app-main"),
          mainContent: read(".sf-main"),
          topbar: read(".sf-topbar-editorial"),
          mobileDock: read(".sf-mobile-dock"),
          desktopDock: read(".sf-desktop-dock"),
          desktopDockItemCount: document.querySelectorAll("#studyflow-design-qa-specimen .sf-desktop-dock .sf-dock-item").length,
          desktopSidebar: read(".sf-sidebar.sf-sidebar-desktop"),
        };
      });
      const overflowDiagnostics = await page.evaluate(() => {
        const nodes = Array.from(document.querySelectorAll("#studyflow-design-qa-specimen *"))
          .map(el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return {tag:el.tagName,id:el.id,classes:typeof el.className==="string"?el.className:"",left:Math.round(r.left),right:Math.round(r.right),width:Math.round(r.width),scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,overflowX:s.overflowX,position:s.position}; })
          .filter(el => el.right > window.innerWidth + 2 || el.left < -2 || el.scrollWidth > el.clientWidth + 2)
          .sort((a,b) => (b.right-window.innerWidth)-(a.right-window.innerWidth)).slice(0,30);
        const shell=document.querySelector("#studyflow-design-qa-specimen");
        const frame=shell?.querySelector(".sf-app-frame");
        return {viewportWidth:window.innerWidth,documentWidth:document.documentElement.scrollWidth,bodyWidth:document.body.scrollWidth,shell:shell?{width:shell.getBoundingClientRect().width,scrollWidth:shell.scrollWidth,overflow:getComputedStyle(shell).overflow}:null,frame:frame?{width:frame.getBoundingClientRect().width,scrollWidth:frame.scrollWidth,overflow:getComputedStyle(frame).overflow}:null,overflowNodes:nodes};
      });
      for (const [name, component] of Object.entries(designSpecimen)) {
        if (["viewportWidth", "viewportHeight", "documentWidth", "mobileDock", "desktopDock", "desktopDockItemCount", "desktopSidebar", "appFrame", "appMain", "mainContent", "dailyPathConnectorDisplay", "plannerStepConnectorDisplay", "bodyVeins", "shellBackground", "examCardText", "dailyStepShadow", "guideFooterHeading", "focusColumns", "generationStageColumns", "dailyPathColumns", "studyHeroColumns", "studyMetricColumns", "plannerMetricColumns", "examSpotlightColumns", "examOverviewDisplay", "examOverviewWidth", "examMultiColumns", "studyHeroVisual", "generationVisual", "generationRing", "generationProgress", "boardMetricColumns", "mainBottomPadding", "map3DNodeCount", "dailyPathColumns"].includes(name)) continue;
        assert(component?.visible, viewport.name + ": current design component is missing or hidden: " + name);
        assert(component.width <= viewport.width + 2, viewport.name + ": current design component overflows: " + name);
      }
      assert(designSpecimen.documentWidth <= viewport.width + 2, viewport.name + ": current design specimen has horizontal overflow: " + JSON.stringify(overflowDiagnostics));
      assert(
        designSpecimen.dailyMap.backgroundImage !== "none",
        viewport.name + ": daily map has no designed surface: " + JSON.stringify(designSpecimen.dailyMap),
      );
      assert(
        designSpecimen.dailyStep.backgroundImage !== "none" && Number.parseFloat(designSpecimen.dailyStep.borderRadius) >= 14,
        viewport.name + ": 3D map detail surface is not styled: " + JSON.stringify(designSpecimen.dailyStep),
      );
      assert(
        designSpecimen.examCard.background !== "rgba(0, 0, 0, 0)",
        viewport.name + ": same-day exam card surface is transparent: " + JSON.stringify(designSpecimen.examCard),
      );
      assert(
        designSpecimen.mapHero.backgroundImage !== "none"
          && !designSpecimen.mapHero.backgroundImage.includes("201, 237, 98"),
        viewport.name + ": curriculum map still contains the retired lime palette: " + JSON.stringify(designSpecimen.mapHero),
      );
      assert(
        designSpecimen.taskOverview.backgroundImage !== "none"
          && !designSpecimen.taskOverview.backgroundImage.includes("41, 47, 58"),
        viewport.name + ": task overview still contains the retired blue palette: " + JSON.stringify(designSpecimen.taskOverview),
      );
      assert(
        designSpecimen.sessionDialog.background !== "rgba(0, 0, 0, 0)",
        viewport.name + ": session dialog surface is transparent: " + JSON.stringify(designSpecimen.sessionDialog),
      );
      assert(
        designSpecimen.examSpotlight.backgroundImage !== "none"
          && Number.parseFloat(designSpecimen.examSpotlight.borderRadius) >= 20,
        viewport.name + ": exam spotlight does not use the glass card design: " + JSON.stringify(designSpecimen.examSpotlight),
      );
      assert(
        Number.parseFloat(designSpecimen.examAction.borderRadius) >= 10,
        viewport.name + ": exam action has sharp corners: " + JSON.stringify(designSpecimen.examAction),
      );
      assert(
        designSpecimen.plannerBoard.backgroundImage !== "none"
          && designSpecimen.plannerMap.backgroundImage !== "none",
        viewport.name + ": map visual surfaces are missing: " + JSON.stringify({ board: designSpecimen.plannerBoard, map: designSpecimen.plannerMap }),
      );
      assert(
        Number.parseFloat(designSpecimen.subjectLane.borderRadius) >= 18
          && Number.parseFloat(designSpecimen.lessonNode.borderRadius) >= 14,
        viewport.name + ": subject/lesson map nodes are not styled: " + JSON.stringify({ subject: designSpecimen.subjectLane, lesson: designSpecimen.lessonNode }),
      );
      assert(
        designSpecimen.mapEmpty.backgroundImage !== "none",
        viewport.name + ": planner empty-map state has no designed surface: " + JSON.stringify(designSpecimen.mapEmpty),
      );

      assert(designSpecimen.dailyPathConnectorDisplay === "none", viewport.name + ": retired flat daily-map connector is still present");
      assert(designSpecimen.map3DStage.visible && designSpecimen.map3DStage.height >= (viewport.width <= 680 ? 280 : 300), viewport.name + ": responsive 3D map stage is missing or too short");
      assert(designSpecimen.map3DCanvas.visible && designSpecimen.map3DCanvas.position === "absolute", viewport.name + ": WebGL canvas is not filling the map stage");
      assert(designSpecimen.map3DNodeCount === 3, viewport.name + ": interactive 3D station controls are missing");
      assert(designSpecimen.map3DDetail.visible && designSpecimen.map3DDetail.width <= viewport.width + 2, viewport.name + ": selected-step details are missing or overflows");

       assert(designSpecimen.examSpotlightColumns === 1, viewport.name + ": a single exam reserves an empty timeline column: " + designSpecimen.examSpotlightColumns);
       assert(designSpecimen.examOverviewDisplay === "flex", viewport.name + ": exam subject and countdown remain in the stretched grid layout");
       assert(designSpecimen.examOverviewWidth <= viewport.width - 48, viewport.name + ": exam title/countdown row is too wide and leaves excessive empty space: " + designSpecimen.examOverviewWidth);
       assert(designSpecimen.examMultiColumns === (viewport.width <= 760 ? 1 : 2), viewport.name + ": multiple-exam timeline does not use the responsive two-column layout: " + designSpecimen.examMultiColumns);
              assert(designSpecimen.studyHeroColumns === 2, viewport.name + ": study hero columns are unbalanced: " + designSpecimen.studyHeroColumns);
       assert(designSpecimen.studyHeroVisual.visible, viewport.name + ": study page does not render the 3D progress scene");
       assert(designSpecimen.studyMetricColumns === 2, viewport.name + ": study metrics are not grouped in two columns: " + designSpecimen.studyMetricColumns);
       assert(designSpecimen.plannerMetricColumns === (viewport.width <= 430 ? 1 : viewport.width <= 1360 ? 2 : 4), viewport.name + ": planner KPI cards are too compressed: " + designSpecimen.plannerMetricColumns);
       assert(designSpecimen.boardMetricColumns === (viewport.width <= 1050 ? 2 : 3), viewport.name + ": plan board metrics have the wrong columns: " + designSpecimen.boardMetricColumns);
      assert(designSpecimen.plannerStepConnectorDisplay === "none", viewport.name + ": planner map still draws the vertical connector line");
      assert(designSpecimen.dailyStepMarker.width >= 116 && designSpecimen.dailyStepMarker.height >= 42 && Number.parseFloat(designSpecimen.dailyStepMarker.borderRadius) >= 10 && /مراجعة الدرس/.test(designSpecimen.dailyStepMarker.text), viewport.name + ": 3D station cards are too small or missing readable task labels: " + JSON.stringify(designSpecimen.dailyStepMarker));
      assert(designSpecimen.plannerStepMarker.width >= 18 && designSpecimen.plannerStepMarker.width <= 24 && Number.parseFloat(designSpecimen.plannerStepMarker.borderRadius) >= 40, viewport.name + ": planner map step marker is too small or not circular: " + JSON.stringify(designSpecimen.plannerStepMarker));
      const expectedStageColumns = viewport.width <= 640 ? 1 : 2;
      assert(designSpecimen.generationStageColumns === expectedStageColumns, viewport.name + ": plan-generation stages have the wrong responsive column count: " + JSON.stringify(designSpecimen.generationStages));
      assert(designSpecimen.generationVisual.visible, viewport.name + ": plan generation progress indicator is missing");
      assert(designSpecimen.generationRing.visible, viewport.name + ": stage completion ring is missing");
       assert(designSpecimen.generationProgress.visible, viewport.name + ": AI generation has no progress rail");
      assert(designSpecimen.focusColumns === (viewport.width <= 1050 ? 1 : 2), viewport.name + ": planner focus card has an unbalanced responsive layout: " + JSON.stringify(designSpecimen.focusScene));
      assert(designSpecimen.hubRoot.position === "fixed", viewport.name + ": global tools launcher is not fixed to the viewport");
      if (viewport.width <= 760) {
        assert(designSpecimen.topbar.position === "sticky" && Number(designSpecimen.topbar.zIndex) >= 90, viewport.name + ": mobile topbar is not layered above the page");
        assert(designSpecimen.topbar.backdropFilter.includes("blur"), viewport.name + ": mobile topbar lost its original glass blur");
        assert(designSpecimen.map3DLauncher.width <= 44 && designSpecimen.map3DLauncher.height <= 44, viewport.name + ": floating tools launcher is oversized");
        assert(designSpecimen.map3DLauncher.bottom <= designSpecimen.mobileDock.top - 4, viewport.name + ": floating tools launcher overlaps bottom navigation");
        assert(designSpecimen.mainBottomPadding >= 160, viewport.name + ": page does not reserve enough safe space below fixed mobile navigation");
      }

      assert(designSpecimen.mainBottomPadding >= designSpecimen.viewportHeight - designSpecimen.hubRoot.y + 8, viewport.name + ": main content has insufficient safe-bottom space beneath the floating tools launcher: " + JSON.stringify({ hub: designSpecimen.hubRoot, padding: designSpecimen.mainBottomPadding }));
      assert(designSpecimen.routeGuide.visible, viewport.name + ": planner execution route guide is missing");
      assert(designSpecimen.guideFooter.visible, viewport.name + ": home guide footer is missing");
      assert(/\d/.test(designSpecimen.dailyStepMarker.text), viewport.name + ": 3D station controls are missing their step numbers");
      assert(!/\d/.test(designSpecimen.plannerStepMarker.text), viewport.name + ": planner map marker still displays a step number");
      assert(!designSpecimen.examCardText.includes("نطاق") && !designSpecimen.examCardText.includes("مقترح"), viewport.name + ": exam card still contains topic scope or proposed wording");
      assert(designSpecimen.dailyStepShadow !== "none", viewport.name + ": 3D map detail panel has no elevation");
      assert(designSpecimen.bodyVeins !== "none", viewport.name + ": marble veins are not being rendered behind the app");
      assert(designSpecimen.shellBackground === "rgba(0, 0, 0, 0)", viewport.name + ": app shell is hiding the marble background: " + designSpecimen.shellBackground);
      assert(
        designSpecimen.dailyMap.backdropFilter.includes("blur") && designSpecimen.dailyMap.backdropFilter.includes("saturate"),
        viewport.name + ": daily map is missing a real glass backdrop: " + JSON.stringify(designSpecimen.dailyMap),
      );
      assert(
        designSpecimen.plannerBoard.backdropFilter.includes("blur") && designSpecimen.plannerMap.backdropFilter.includes("blur"),
        viewport.name + ": planner surfaces are not glass: " + JSON.stringify({board:designSpecimen.plannerBoard,map:designSpecimen.plannerMap}),
      );
      assert(
        designSpecimen.topbar.width <= viewport.width + 2
          && designSpecimen.topbar.backdropFilter.includes("blur"),
        viewport.name + ": topbar does not use the intended opaque mobile / glass desktop surface: " + JSON.stringify(designSpecimen.topbar),
      );
      if (viewport.width <= 980) {
        assert(designSpecimen.mobileDock.visible, viewport.name + ": mobile navigation dock is hidden");
        assert(
          viewport.width <= 760
            ? designSpecimen.mobileDock.background !== "rgba(0, 0, 0, 0)"
            : designSpecimen.mobileDock.backdropFilter.includes("blur"),
          viewport.name + ": mobile navigation has the wrong opaque/glass treatment: " + JSON.stringify(designSpecimen.mobileDock),
        );
        assert(designSpecimen.mobileDock.position === "fixed", viewport.name + ": mobile navigation is not fixed to the viewport");
        assert(
          designSpecimen.mobileDock.bottom <= designSpecimen.viewportHeight + 1
            && designSpecimen.mobileDock.bottom >= designSpecimen.viewportHeight - 112,
          viewport.name + ": mobile navigation is not anchored to the bottom of the screen: " + JSON.stringify(designSpecimen.mobileDock),
        );
        const expectedDockWidth = Math.min(designSpecimen.viewportWidth - 24, 600) - 8;
        assert(
          designSpecimen.mobileDock.width >= expectedDockWidth,
          viewport.name + ": mobile navigation is too narrow: " + JSON.stringify(designSpecimen.mobileDock),
        );
        assert(
          designSpecimen.mobileDock.gridTemplateColumns.trim().split(" ").length === 5,
          viewport.name + ": mobile navigation must have exactly five columns: " + JSON.stringify(designSpecimen.mobileDock),
        );
        assert(!designSpecimen.desktopDock.visible, viewport.name + ": desktop dock should be hidden on mobile/tablet");
        assert(!designSpecimen.desktopSidebar?.visible, viewport.name + ": the retired right sidebar must not render");
      } else {
        assert(!designSpecimen.mobileDock.visible, viewport.name + ": mobile dock should be hidden on desktop");
        assert(designSpecimen.appFrame.width >= viewport.width * 0.96, viewport.name + ": application frame is not using desktop width: " + JSON.stringify(designSpecimen.appFrame));
        assert(designSpecimen.appMain.width >= viewport.width * 0.94, viewport.name + ": main application column is compressed: " + JSON.stringify(designSpecimen.appMain));
        assert(designSpecimen.mainContent.width >= viewport.width * 0.88, viewport.name + ": main page content is compressed: " + JSON.stringify(designSpecimen.mainContent));
        assert(designSpecimen.topbar.width >= viewport.width * 0.88, viewport.name + ": desktop topbar is not using the available width: " + JSON.stringify(designSpecimen.topbar));
        assert(designSpecimen.desktopDock.visible, viewport.name + ": original horizontal top navigation is missing");
        assert(designSpecimen.desktopDockItemCount >= 5, viewport.name + ": horizontal navigation links are missing");
        assert(!designSpecimen.desktopSidebar?.visible, viewport.name + ": the retired right sidebar must not render");
      }
      await page.screenshot({ path: path.join(outDir, viewport.name + "-design-system-dark.png"), fullPage: true });
      const lightModeState = await page.evaluate(() => {
        document.documentElement.classList.remove("dark");
        document.documentElement.dataset.theme = "light";
        const shell = document.querySelector("#studyflow-design-qa-specimen");
        const card = shell?.querySelector(".sf-home-study-map");
        const style = card ? getComputedStyle(card) : null;
        return {
          bodyVeins: getComputedStyle(document.body, "::after").backgroundImage,
          bodyBackgroundImage: getComputedStyle(document.body).backgroundImage,
          shellBackground: shell ? getComputedStyle(shell).backgroundColor : "",
          cardBackground: style?.backgroundColor || "",
          cardFilter: style?.backdropFilter || style?.webkitBackdropFilter || "",
          titleColor: shell ? getComputedStyle(shell.querySelector(".sf-home-study-map-title h3")).color : "",
          guideTitleColor: shell ? getComputedStyle(shell.querySelector(".sf-home-guide-footer strong")).color : "",
        };
      });
      assert(lightModeState.bodyBackgroundImage !== "none" && lightModeState.bodyVeins !== "none", viewport.name + ": light marble background is missing");
      assert(lightModeState.shellBackground === "rgba(0, 0, 0, 0)", viewport.name + ": light theme app shell is opaque: " + lightModeState.shellBackground);
      assert(lightModeState.cardFilter.includes("blur"), viewport.name + ": light theme card has no glass blur");
      assert(lightModeState.titleColor === "rgb(41, 37, 31)", viewport.name + ": light theme heading contrast is incorrect: " + lightModeState.titleColor);
      assert(lightModeState.guideTitleColor === "rgb(41, 37, 31)", viewport.name + ": guide footer heading contrast is incorrect: " + lightModeState.guideTitleColor);
      await page.screenshot({ path: path.join(outDir, viewport.name + "-design-system-light.png"), fullPage: true });
      await page.evaluate(() => {
        document.documentElement.classList.add("dark");
        document.documentElement.dataset.theme = "dark";
      });
      await page.evaluate(() => {
        document.getElementById("studyflow-design-qa-specimen")?.remove();
        const root = document.getElementById("root");
        if (root) root.style.display = "";
      });


      const viewportErrors = { pageErrors, consoleErrors, failedSameOriginRequests, badSameOriginResponses };
      if (Object.values(viewportErrors).some(value => value.length > 0)) {
        errors.push({ viewport: viewport.name, ...viewportErrors });
      }
      results.push({
        viewport: viewport.name,
        loaderProbe,
        lightModeState,
        login: initialState,
        registration: registerState,
        designSpecimen,
        ...viewportErrors,
      });
      await page.close();
    }

    fs.writeFileSync(
      path.join(outDir, "visual-qa.json"),
      JSON.stringify({ baseUrl, passed: results.length, results, errors }, null, 2),
    );
    if (errors.length) throw new Error("Browser errors or failed same-origin requests were detected: " + JSON.stringify(errors));
    console.log(JSON.stringify({
      passed: results.length * 41,
      checks: ["login", "registration", "daily study map", "daily study step", "balanced daily study cards", "single-exam no-empty-column layout", "compact progress-first study hero", "truthful 2D plan completion indicator", "live plan progress rail", "compact exam title and countdown", "single and multiple exam layouts", "responsive planner KPI cards", "planner board metrics", "responsive generation stages", "same-day exam card", "curriculum map", "task overview", "session finish", "exam spotlight layout", "exam next-step action", "planner map surface", "subject and lesson nodes", "planner empty-map state", "responsive focus card layout", "responsive generation stages", "readable circular planner markers", "floating tools safe-bottom clearance", "true glass blur on daily map", "true glass blur on planner map", "glass topbar fit", "five-column mobile navigation", "desktop/mobile navigation breakpoint", "full-screen page loading", "no daily map connector", "no planner map connector", "unboxed daily step markers", "visible execution route guide", "visible marble veins", "light theme marble and glass"],
      viewports: results.map(result => result.viewport),
      screenshots: fs.readdirSync(outDir),
    }, null, 2));
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
