/**
 * The check that a screenshot cannot give you: load the deployed app and read
 * the rendered text, then fail if a single Arabic-Indic digit is in it.
 *
 * A source scan passes while a screen still prints ٤, because the number can be
 * formatted under the screen, in a helper, or by a component the screen renders.
 * This reads what the browser actually painted.
 *
 *   node scripts/check-digits.mjs https://studyflow-nextgen.studyflow-omar.workers.dev
 *
 * Playwright is not a dependency of the app, so point PLAYWRIGHT_MODULE at a
 * checkout that has it (a global install, or the temp install the deploy box
 * uses). The script exits 1 on a hit and 2 when it cannot run the browser.
 */

const URL_ARG = process.argv[2] || "https://studyflow-nextgen.studyflow-omar.workers.dev";
const PLAYWRIGHT_MODULE = process.env.PLAYWRIGHT_MODULE || "playwright";
const CHROME = process.env.CHROME_PATH || undefined;
const ROUTES = (process.env.CHECK_ROUTES || "/,/week,/progress,/settings").split(",");
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;

let chromium;
try {
  ({ chromium } = await import(PLAYWRIGHT_MODULE));
} catch {
  console.error(
    `cannot load Playwright from "${PLAYWRIGHT_MODULE}". Set PLAYWRIGHT_MODULE to a module path that has it, or skip this check and say so rather than claiming the digits are clean.`,
  );
  process.exit(2);
}

const browser = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "ar-EG", serviceWorkers: "block" });
const page = await context.newPage();

const offenders = [];
for (const route of ROUTES) {
  await page.goto(`${URL_ARG.replace(/\/$/, "")}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(3000);
  // A guest meets the account gate first; the plan is one tap behind it.
  const guest = page.getByRole("button", { name: "المتابعة كزائر" }).first();
  if (await guest.count()) {
    await guest.click().catch(() => {});
    await page.waitForTimeout(2500);
    await page.goto(`${URL_ARG.replace(/\/$/, "")}${route}`, { waitUntil: "domcontentloaded", timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
  }
  const text = await page.evaluate(() => document.body.innerText);
  const lines = text.split("\n");
  lines.forEach((line) => {
    if (ARABIC_INDIC.test(line)) offenders.push(`${route}: ${line.trim().slice(0, 120)}`);
  });
}

await browser.close();

if (offenders.length > 0) {
  console.error(`Arabic-Indic digits in rendered text (${offenders.length}):`);
  for (const line of offenders) console.error(`  ${line}`);
  process.exit(1);
}
console.log(`no Arabic-Indic digits in the rendered text of ${ROUTES.join(", ")} at ${URL_ARG}`);
