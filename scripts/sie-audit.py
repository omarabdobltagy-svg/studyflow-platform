#!/usr/bin/env python3
import json
import math
import os
import re
import sys
import urllib.request
from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("SIE_BASE_URL", "http://127.0.0.1:3000")
OUT_DIR = "/home/antigravity/omarabdobltagy-svg/studyflow-platform/overrides/artifacts/sie-review"
os.makedirs(OUT_DIR, exist_ok=True)

ARABIC_INDIC_RE = re.compile(r"[٠-٩]")

JS_AUDIT = r"""
() => {
  const issues = [];
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const sw = document.documentElement.scrollWidth;
  if (sw > vw + 1) {
    issues.push(`horizontal_overflow: scrollWidth=${sw} > innerWidth=${vw}`);
  }

  // Logo checks
  const logos = Array.from(document.querySelectorAll('[data-logo-mark="true"]'));
  if (logos.length > 1) {
    issues.push(`multiple_logos: count=${logos.length}`);
  }
  for (const l of logos) {
    if (l.closest('button, a')) {
      issues.push('logo_is_clickable');
    }
    const img = l.querySelector('img') || l;
    const r = img.getBoundingClientRect();
    const minH = window.location.pathname === '/welcome' ? 40 : 32;
    if (r.height > 0 && r.height < minH - 1) {
      issues.push(`logo_too_small: height=${r.height.toFixed(1)} < ${minH}`);
    }
  }

  // Copy checks
  const bodyText = document.body.innerText || '';
  if (/[٠-٩]/.test(bodyText)) {
    issues.push('arabic_indic_numeral_rendered');
  }
  if (/!/.test(bodyText)) {
    issues.push('exclamation_mark_rendered');
  }
  if (/\[SIE:|ARB_G2_BAC|PROG_AI_G2_BAC|not_recorded/.test(bodyText)) {
    issues.push('internal_id_leaked');
  }

  // Helper color parsing
  function parseColor(str) {
    if (!str || str === 'transparent') return [0, 0, 0, 0];
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
    if (!m) return null;
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
  }
  function blend(fg, bg) {
    const a = fg[3];
    return [
      fg[0] * a + bg[0] * (1 - a),
      fg[1] * a + bg[1] * (1 - a),
      fg[2] * a + bg[2] * (1 - a),
      1,
    ];
  }
  function relLum(c) {
    const t = [c[0], c[1], c[2]].map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * t[0] + 0.7152 * t[1] + 0.0722 * t[2];
  }
  function contrastRatio(c1, c2) {
    const l1 = relLum(c1);
    const l2 = relLum(c2);
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  function effectiveBg(el) {
    const chain = [];
    let cur = el;
    while (cur && cur.nodeType === 1) {
      const cs = getComputedStyle(cur);
      const bg = parseColor(cs.backgroundColor);
      if (bg && bg[3] > 0) chain.unshift({ bg, op: Number(cs.opacity || 1) });
      cur = cur.parentElement;
    }
    const htmlBg = parseColor(getComputedStyle(document.documentElement).backgroundColor) || [20, 23, 26, 1];
    let out = [htmlBg[0], htmlBg[1], htmlBg[2], 1];
    for (const step of chain) {
      const a = step.bg[3] * step.op;
      out = blend([step.bg[0], step.bg[1], step.bg[2], a], out);
    }
    return out;
  }
  function effectiveOpacity(el) {
    let op = 1;
    let cur = el;
    while (cur && cur.nodeType === 1) {
      op *= Number(getComputedStyle(cur).opacity || 1);
      cur = cur.parentElement;
    }
    return op;
  }
  function isVisible(el) {
    if (el.closest('[aria-hidden="true"]')) return false;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (effectiveOpacity(el) < 0.05) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  }

  // Interactive target size & bounds
  const interactives = Array.from(document.querySelectorAll('button, a[href], [role="radio"], [role="switch"]'));
  for (const el of interactives) {
    if (!isVisible(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.pointerEvents === 'none') continue;
    const r = el.getBoundingClientRect();
    if (r.width < 43.5 || r.height < 43.5) {
      issues.push(`small_target(${r.width.toFixed(1)}x${r.height.toFixed(1)}): "${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
    }
    const inHScroll = Boolean(el.closest('[data-hscroll="true"]'));
    if (!inHScroll && (r.left < -1 || r.right > vw + 1)) {
      issues.push(`clipped_interactive(L=${r.left.toFixed(1)},R=${r.right.toFixed(1)},vw=${vw}): "${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 30)}"`);
    }
  }

  // Text size & contrast check
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let tNode;
  const seenEls = new Set();
  while ((tNode = walker.nextNode())) {
    if (!tNode.nodeValue || !tNode.nodeValue.trim()) continue;
    const el = tNode.parentElement;
    if (!el || seenEls.has(el)) continue;
    seenEls.add(el);
    if (el.closest('svg')) continue;
    if (!isVisible(el)) continue;
    if (el.closest('button:disabled, [aria-disabled="true"]')) continue;
    const cs = getComputedStyle(el);
    const fs = parseFloat(cs.fontSize);
    const isMeta = Boolean(el.closest('[data-meta="true"]'));
    const minFs = isMeta ? 12 : 13;
    if (fs < minFs - 0.1) {
      issues.push(`small_text(${fs.toFixed(1)}px < ${minFs}): "${tNode.nodeValue.trim().slice(0, 25)}"`);
    }
    const fgRaw = parseColor(cs.color);
    if (fgRaw) {
      const bgEff = effectiveBg(el);
      const op = effectiveOpacity(el);
      const fgEff = blend([fgRaw[0], fgRaw[1], fgRaw[2], fgRaw[3] * op], bgEff);
      const cr = contrastRatio(fgEff, bgEff);
      const fw = Number(cs.fontWeight) || 400;
      const isLarge = fs >= 24 || (fs >= 18.66 && fw >= 600);
      const minCr = isLarge ? 3.0 : 4.5;
      if (cr < minCr - 0.1) {
        issues.push(`low_contrast(${cr.toFixed(2)}:1 < ${minCr}): "${tNode.nodeValue.trim().slice(0, 25)}"`);
      }
    }
  }

  return issues;
}
"""

def check_bottom_bar_occlusion(page, vw):
    if vw >= 1024:
        return []
    return page.evaluate(r"""
    () => {
      const issues = [];
      window.scrollTo(0, document.documentElement.scrollHeight);
      const nav = document.querySelector('nav');
      const btns = Array.from(document.querySelectorAll('main button, main a[href]'));
      if (btns.length === 0) return issues;
      const last = btns[btns.length - 1];
      const r = last.getBoundingClientRect();
      if (r.height > 0 && r.width > 0) {
        const navRect = nav ? nav.getBoundingClientRect() : null;
        if (navRect && navRect.height > 0 && navRect.top < window.innerHeight && r.bottom > navRect.top + 2) {
          // Check point hit test on center of last interactive button
          const cx = Math.min(window.innerWidth - 5, Math.max(5, r.left + r.width / 2));
          const cy = Math.min(window.innerHeight - 5, Math.max(5, r.top + r.height / 2));
          const hit = document.elementFromPoint(cx, cy);
          if (hit && hit.closest('nav') === nav) {
            issues.push(`bottombar_occludes: "${(last.innerText || '').trim().slice(0, 25)}" bottom=${r.bottom.toFixed(1)} navTop=${navRect.top.toFixed(1)}`);
          }
        }
      }
      window.scrollTo(0, 0);
      return issues;
    }
    """)

def wait_settled(page, ms=650):
    page.wait_for_timeout(ms)

def run():
    routes = [
        ("workflow", "/", 360, "dark", "no-preference"),
        ("workflow", "/", 390, "dark", "no-preference"),
        ("workflow", "/", 1280, "dark", "no-preference"),
        ("workflow", "/", 360, "light", "no-preference"),
        ("workflow", "/", 1280, "light", "no-preference"),
        ("workflow_reduced", "/", 360, "dark", "reduce"),
        ("workflow_empty", "/?scenario=empty", 360, "dark", "no-preference"),
        ("workflow_dayDone", "/?scenario=dayDone", 360, "dark", "no-preference"),
        ("workflow_backlog", "/?scenario=backlog", 360, "dark", "no-preference"),
        ("workflow_error", "/?state=error", 360, "dark", "no-preference"),
        ("workflow_loading", "/?state=loading", 360, "dark", "no-preference"),
        ("week", "/week", 360, "dark", "no-preference"),
        ("week", "/week", 1280, "dark", "no-preference"),
        ("week", "/week", 360, "light", "no-preference"),
        ("year", "/year", 360, "dark", "no-preference"),
        ("year", "/year", 1280, "light", "no-preference"),
        ("year_uncertain", "/year?scenario=year_uncertain", 360, "dark", "no-preference"),
        ("teachers", "/teachers", 360, "dark", "no-preference"),
        ("teachers", "/teachers", 1280, "light", "no-preference"),
        ("exams", "/exams", 360, "dark", "no-preference"),
        ("exams", "/exams", 1280, "light", "no-preference"),
        ("changes", "/changes", 360, "dark", "no-preference"),
        ("changes", "/changes", 1280, "light", "no-preference"),
        ("progress", "/progress", 360, "dark", "no-preference"),
        ("progress", "/progress", 1280, "dark", "no-preference"),
        ("progress", "/progress", 360, "light", "no-preference"),
        ("welcome", "/welcome", 360, "dark", "no-preference"),
        ("welcome", "/welcome", 1280, "dark", "no-preference"),
        ("welcome", "/welcome", 360, "light", "no-preference"),
        ("settings", "/settings", 360, "dark", "no-preference"),
        ("settings", "/settings", 1280, "light", "no-preference"),
    ]

    # Fetch real nodeId & questionId so sheet checks always hit live entities
    snap = json.loads(urllib.request.urlopen(f"{BASE_URL}/api/core/bootstrap").read())
    first_node_id = snap["plan"]["days"][0]["nodes"][0]["id"]
    unc_snap = json.loads(urllib.request.urlopen(f"{BASE_URL}/api/core/bootstrap?scenario=unconfirmed").read())
    pending_q_id = (unc_snap.get("pendingQuestion") or {}).get("id")

    routes.extend([
        ("sheet_node", f"/?node={first_node_id}", 360, "dark", "no-preference"),
        ("sheet_node", f"/?node={first_node_id}", 1280, "light", "no-preference"),
        ("sheet_why", f"/?why={first_node_id}", 360, "dark", "no-preference"),
        ("sheet_why", f"/?why={first_node_id}", 1280, "light", "no-preference"),
    ])
    if pending_q_id:
        routes.extend([
            ("sheet_question", f"/?scenario=unconfirmed&q={pending_q_id}", 360, "dark", "no-preference"),
            ("sheet_question", f"/?scenario=unconfirmed&q={pending_q_id}", 1280, "light", "no-preference"),
        ])

    all_failures = []
    report = []

    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/usr/bin/google-chrome",
            args=["--no-sandbox", "--disable-dev-shm-usage"],
        )
        for idx, (name, route, width, theme, motion) in enumerate(routes):
            vh = 860 if width >= 1024 else 800
            ctx = browser.new_context(
                viewport={"width": width, "height": vh},
                reduced_motion=motion,
            )
            ctx.add_init_script(f"localStorage.setItem('sie-theme', '{theme}');")
            page = ctx.new_page()
            console_errs = []
            page_errs = []
            page.on("console", lambda m: console_errs.append(m.text) if m.type == "error" else None)
            page.on("pageerror", lambda e: page_errs.append(str(e)))

            url = f"{BASE_URL}{route}"
            page.goto(url, wait_until="networkidle" if "loading" not in name else "domcontentloaded")
            wait_settled(page, 650)

            # Force theme attribute alignment just in case
            page.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
            if name == "workflow" and idx == 0:
                # Test offline after caching one real snapshot
                page.evaluate("localStorage.getItem('sie-last-known-snapshot')")

            issues = page.evaluate(JS_AUDIT)
            issues.extend(check_bottom_bar_occlusion(page, width))

            # Keyboard Escape closes sheet routes
            if name.startswith("sheet_"):
                shot_name = f"{name}-{width}-{theme}.png" if motion == "no-preference" else f"{name}-{width}-{theme}-reduce.png"
                shot_path = os.path.join(OUT_DIR, shot_name)
                page.screenshot(path=shot_path, full_page=False)
                if page.locator('[role="dialog"]').count() == 0:
                    issues.append("sheet_dialog_not_rendered")
                else:
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(300)
                    if page.locator('[role="dialog"]').count() > 0:
                        issues.append("escape_did_not_close_sheet")
            else:
                full_h = max(vh, min(4200, int(page.evaluate("document.documentElement.scrollHeight"))))
                if full_h > vh:
                    page.set_viewport_size({"width": width, "height": full_h})
                    wait_settled(page, 120)
                shot_name = f"{name}-{width}-{theme}.png" if motion == "no-preference" else f"{name}-{width}-{theme}-reduce.png"
                shot_path = os.path.join(OUT_DIR, shot_name)
                page.screenshot(path=shot_path, full_page=True)

            if console_errs:
                issues.append(f"console_errors({len(console_errs)}): {console_errs[0][:80]}")
            if page_errs:
                issues.append(f"page_errors({len(page_errs)}): {page_errs[0][:80]}")

            report.append({"screen": name, "width": width, "theme": theme, "motion": motion, "issues": issues, "screenshot": shot_name})
            if issues:
                all_failures.append((shot_name, issues))
            ctx.close()

        # Offline test with cached snapshot
        ctx = browser.new_context(viewport={"width": 360, "height": 800})
        ctx.add_init_script("localStorage.setItem('sie-theme', 'dark');")
        page = ctx.new_page()
        page.goto(f"{BASE_URL}/", wait_until="networkidle")
        wait_settled(page, 500)
        page.goto(f"{BASE_URL}/?state=offline", wait_until="networkidle")
        wait_settled(page, 500)
        off_issues = page.evaluate(JS_AUDIT)
        has_banner = "آخر خطة متاحة" in page.inner_text("body")
        if not has_banner:
            off_issues.append("offline_banner_missing")
        page.screenshot(path=os.path.join(OUT_DIR, "workflow_offline-360-dark.png"))
        report.append({"screen": "workflow_offline", "width": 360, "theme": "dark", "motion": "no-preference", "issues": off_issues, "screenshot": "workflow_offline-360-dark.png"})
        if off_issues:
            all_failures.append(("workflow_offline-360-dark.png", off_issues))
        ctx.close()

        # Welcome interview sheet screenshot check
        ctx = browser.new_context(viewport={"width": 360, "height": 800})
        ctx.add_init_script("localStorage.setItem('sie-theme', 'dark');")
        page = ctx.new_page()
        page.goto(f"{BASE_URL}/welcome", wait_until="networkidle")
        wait_settled(page, 550)
        page.locator("button", has_text="يلا نبدأ").first.click()
        wait_settled(page, 500)
        int_issues = page.evaluate(JS_AUDIT)
        page.screenshot(path=os.path.join(OUT_DIR, "welcome_sheet-360-dark.png"))
        report.append({"screen": "welcome_sheet", "width": 360, "theme": "dark", "motion": "no-preference", "issues": int_issues, "screenshot": "welcome_sheet-360-dark.png"})
        if int_issues:
            all_failures.append(("welcome_sheet-360-dark.png", int_issues))
        ctx.close()

        browser.close()

    with open(os.path.join(OUT_DIR, "audit-summary.json"), "w") as f:
        json.dump(report, f, ensure_ascii=False, indent=2)

    print(f"Audited {len(report)} screen states. Failures: {len(all_failures)}")
    for fname, iss in all_failures:
        print(f"FAIL {fname}:")
        for i in iss:
            print(f"   - {i}")
    if all_failures:
        sys.exit(1)

if __name__ == "__main__":
    run()
