# محور — شاشة واحدة للخطة: خطة تنفيذ

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** شاشة /horizon واحدة على كل المقاسات: خط رأسي بمحطات مرقّمة، المحطة النشطة في النص، ولوحتين جانبيتين — بدل مسارين منفصلين.

**Architecture:** نشيل شرط `wideScreen` من PlanScreen ونخلي كل المقاسات تاخد كومبوننت واحد. الكومبوننت ده = شل CanvasScreen (الهيدر + اللوحة اليمين + اللوحة الشمال + الدوك) + الخط الرأسي من CanvasBoard. الكومبوننت القديم التاني يتشال من المسار نهائيًا.

**Tech Stack:** React + TypeScript، CSS Modules، Vite، Vitest، Cloudflare Workers.

**Spec:** صورة عمر المرجعية (تليجرام 181607086) + `checks/2026-12-19-horizon-spec.md`

## Global Constraints

- برتقالي `#E65518` هو الأكسنت الوحيد. ممنوع أخضر نهائيًا (hue 70–170 بتشبع > 20% = فشل).
- خط IBM Plex Sans Arabic محلي. مفيش fallback.
- RTL كامل، أرقام عربية-هندية عبر `arDigits` من `client/src/sie/copy/ar.ts`.
- كل رقم على الشاشة مصدره `CanvasNode` / `CanvasSubject` / `CanvasWeekDay` فقط. ممنوع Mock وممنوع حساب مخترع.
- مفيش `!important` جديد.
- مفيش إعادة كتابة ملف من الصفر (أكتر من 70% من أسطر ملف > 60 سطر).
- المقاسات: 360×800، 390×844، وعرض شاشة عمر الفعلي.
- مفيش عقدة فرع في الشاشة: الداتا مفيهاش حقل sub-action، وأي فرع = زينة مرفوضة.

## Review Focus

- **يوم بمحطة واحدة:** الخط بيبقى قصير جدًا. لازم المحطة تفضل في النص ومفيش محطات وهمية تتضاف.
- **خطة فاضية:** لازم رسالة + زرار، مش شاشة بيضا ولا كراش.
- **محطة خلصت:** لازم تتعلّم بصريًا من غير ما تتشال من الخط.
- **عنوان طويل:** عنوان درس 60+ حرف لازم يلتف، مش يتقطع ولا يمدد الكارت.
- **عرض بين 640 و 1000:** المنطقة اللي كان فيها الشرط القديم. لازم تبان صح، مش نص شاشة.

---

### Task 1: شاشة واحدة — شيل فرع wideScreen

**Files:**
- Modify: `client/src/sie/screens/week/PlanScreen.tsx`

**Interfaces:**
- Produces: PlanScreen بيرندر كومبوننت واحد لكل المقاسات، اسمه `HorizonScreen`.

- [ ] **Step 1: اكتب اختبار بيفشل**

في `client/src/sie/screens/week/PlanScreen.test.tsx`:
```tsx
import { render, screen } from "@testing-library/react";
// يتأكد إن مفيش فرعين: نفس العنصر الجذري على عرضين
it("renders the same root at 360 and at 1440", () => {
  const a = renderAt(360); const b = renderAt(1440);
  expect(a.container.firstElementChild?.className)
    .toBe(b.container.firstElementChild?.className);
});
```

- [ ] **Step 2: شغّله وأكّد إنه بيفشل**

Run: `npm test -- PlanScreen`
Expected: FAIL — الكلاسين مختلفين.

- [ ] **Step 3: نفّذ**

- احذف `wideScreen` و`useState` و`useEffect` بتاع الـresize (السطور 177–181).
- احذف الفرع في الـreturn (السطور 221–224).
- خلي الكومبوننت الوحيد هو `HorizonScreen` (يتعمل في Task 2)، ومكانه `client/src/sie/screens/canvas2/HorizonScreen.tsx`.
- لحد ما Task 2 يخلص، خلي `HorizonScreen` يرجّع `<CanvasBoard {...props} />` عشان الشاشة تفضل شغالة.

- [ ] **Step 4: شغّله وأكّد إنه بينجح**

Run: `npm test -- PlanScreen`
Expected: PASS

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/week/PlanScreen.tsx client/src/sie/screens/week/PlanScreen.test.tsx client/src/sie/screens/canvas2/HorizonScreen.tsx
git commit -m "one screen at every width: the wideScreen fork is gone"
```

---

### Task 2: المحطة النشطة

**Files:**
- Create: `client/src/sie/screens/canvas2/Station.tsx`
- Create: `client/src/sie/screens/canvas2/Station.module.css`
- Test: `client/src/sie/screens/canvas2/Station.test.tsx`

**Interfaces:**
- Consumes: `CanvasNode` من `CanvasBoard.tsx`
- Produces: `<Station node={CanvasNode} index={number} active={boolean} />`

- [ ] **Step 1: اكتب اختبار بيفشل**

```tsx
it("shows the number, the subject, the kind and the duration", () => {
  render(<Station node={{id:"n1",title:"سياسات الاحتلال",subjectName:"التاريخ",
    estimateMin:45,status:"قيد التنفيذ",kind:"درس"}} index={4} active />);
  expect(screen.getByText("٤")).toBeInTheDocument();
  expect(screen.getByText("التاريخ")).toBeInTheDocument();
  expect(screen.getByText("درس")).toBeInTheDocument();
  expect(screen.getByText(/٤٥/)).toBeInTheDocument();
});

it("is not marked active when active is false", () => {
  const { container } = render(<Station node={n} index={1} active={false} />);
  expect(container.firstElementChild?.className).not.toMatch(/active/);
});
```

- [ ] **Step 2: شغّله وأكّد إنه بيفشل**

Run: `npm test -- Station`
Expected: FAIL — الملف مش موجود.

- [ ] **Step 3: نفّذ**

- `Station.tsx`: بيرندر دايرة الرقم، المادة، نوع الخطوة من `KIND_WORD`، والمدة عبر `durationAr`.
- لما `active`: يضيف كلاس `active`، ويعرض العنوان بأكبر خط + زرارين «خلصت» (برتقالي) و«مش فاهم» (هادي).
- لما مش `active`: رقم + عنوان + مدة بس. مفيش أزرار.
- `Station.module.css`: كارت radius 16، الخلفية غامقة، `active` بحد برتقالي `#E65518` وخلفية أفتح درجة. الأزرار `min-height:44px; min-width:44px`.
- ممنوع `!important`.

- [ ] **Step 4: شغّله وأكّد إنه بينجح**

Run: `npm test -- Station`
Expected: PASS

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/canvas2/Station.tsx client/src/sie/screens/canvas2/Station.module.css client/src/sie/screens/canvas2/Station.test.tsx
git commit -m "a station: number, subject, kind, minutes; actions only when it is the current one"
```

---

### Task 3: الخط الرأسي والوصلات

**Files:**
- Create: `client/src/sie/screens/canvas2/Spine.tsx`
- Create: `client/src/sie/screens/canvas2/Spine.module.css`
- Test: `client/src/sie/screens/canvas2/Spine.test.tsx`

**Interfaces:**
- Consumes: `<Station />` من Task 2، `CanvasNode[]`
- Produces: `<Spine nodes={CanvasNode[]} activeIndex={number} />`

- [ ] **Step 1: اكتب اختبار بيفشل**

```tsx
it("puts one connector between every two stations, each with a time label", () => {
  render(<Spine nodes={fiveNodes} activeIndex={3} />);
  expect(screen.getAllByTestId("spine-link")).toHaveLength(fiveNodes.length - 1);
  screen.getAllByTestId("spine-link").forEach(l =>
    expect(l.textContent?.trim().length).toBeGreaterThan(0));
});

it("fills the line up to the active station only", () => {
  const { container } = render(<Spine nodes={fiveNodes} activeIndex={3} />);
  expect(container.querySelector("[data-fill]")).toHaveAttribute("data-fill","4");
});
```

- [ ] **Step 2: شغّله وأكّد إنه بيفشل**

Run: `npm test -- Spine`
Expected: FAIL

- [ ] **Step 3: نفّذ**

- `Spine.tsx`: عمود واحد، `display:flex; flex-direction:column`.
- بين كل محطتين عنصر `data-testid="spine-link"` بارتفاع 40px فيه نص:
  `تم HH:MM ص` لو المحطة اللي فوق خلصت، `قيد التنفيذ` لو دي النشطة، `التالي N دقيقة` للي بعدها.
- الخط: عنصر `position:absolute` بعرض 2px في نص العمود، فيه جزء مليان برتقالي ارتفاعه = (activeIndex / nodes.length) × 100%.
- على 360/390: المحطة النشطة تتوسّط رأسيًا عبر `scrollIntoView({block:"center"})` مرة واحدة عند التركيب.

- [ ] **Step 4: شغّله وأكّد إنه بينجح**

Run: `npm test -- Spine`
Expected: PASS

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/canvas2/Spine.tsx client/src/sie/screens/canvas2/Spine.module.css client/src/sie/screens/canvas2/Spine.test.tsx
git commit -m "one vertical line: a connector with a time between every two stations"
```

---

### Task 4: اللوحات الجانبية على الموبايل

**Files:**
- Modify: `client/src/sie/screens/canvas2/CanvasBoard.module.css`
- Test: `client/src/sie/screens/canvas2/CanvasBoard.test.tsx`

- [ ] **Step 1: اكتب اختبار بيفشل**

```tsx
it("keeps both panels below 640px, in a horizontal scroller", () => {
  const { container } = renderAt(360);
  const panels = container.querySelectorAll("[data-panel]");
  expect(panels).toHaveLength(2);
  const wrap = container.querySelector("[data-panels]");
  expect(getComputedStyle(wrap!).overflowX).toBe("auto");
});
```

- [ ] **Step 2: شغّله وأكّد إنه بيفشل**

Run: `npm test -- CanvasBoard`
Expected: FAIL

- [ ] **Step 3: نفّذ**

- تحت 640: `[data-panels]` يبقى `display:flex; flex-direction:row; overflow-x:auto; padding-inline-end:24px`. اللوحات عرض 280px ثابت.
- فوق 640: اللوحات تفضل أعمدة على الجنبين زي ما هي.
- الدوك يفضل في النص في كل الحالات.

- [ ] **Step 4: شغّله وأكّد إنه بينجح**

Run: `npm test -- CanvasBoard`
Expected: PASS

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/canvas2/CanvasBoard.module.css client/src/sie/screens/canvas2/CanvasBoard.test.tsx
git commit -m "both panels stay on a phone, in a row that scrolls"
```

---

### Task 5: الحالات الفارغة والقبيحة

**Files:**
- Modify: `client/src/sie/screens/canvas2/HorizonScreen.tsx`
- Test: `client/src/sie/screens/canvas2/HorizonScreen.test.tsx`

- [ ] **Step 1: اكتب اختبار بيفشل**

```tsx
it("shows one message and one button when there is no plan", () => {
  render(<HorizonScreen nodes={[]} />);
  expect(screen.getByText("مفيش خطة النهاردة")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "اعمل خطة" })).toBeInTheDocument();
});

it("adds no phantom stations for a one-station day", () => {
  render(<HorizonScreen nodes={[n1]} />);
  expect(screen.getAllByTestId("station")).toHaveLength(1);
});
```

- [ ] **Step 2: شغّله وأكّد إنه بيفشل**

Run: `npm test -- HorizonScreen`
Expected: FAIL

- [ ] **Step 3: نفّذ**

- `nodes.length === 0` → رسالة «مفيش خطة النهاردة» + زرار «اعمل خطة».
- `nodes.length === 1` → محطة واحدة في النص، الخط قصير، مفيش إضافات.
- محطة `status === "تم"` → رقمها في دايرة مليانة برتقالي، الكارت باهت.

- [ ] **Step 4: شغّله وأكّد إنه بينجح**

Run: `npm test`
Expected: PASS للسويت كلها

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/canvas2/HorizonScreen.tsx client/src/sie/screens/canvas2/HorizonScreen.test.tsx
git commit -m "an empty day, a one-station day, and a finished station each get their own shape"
```

---

### Task 6: شيل المسار القديم

**Files:**
- Modify: `client/src/sie/screens/week/PlanScreen.tsx`
- Delete: `client/src/sie/screens/canvas/CanvasScreen.tsx` (من المسار فقط — يتشال من الـimports)

- [ ] **Step 1: تحقق**

Run: `grep -rn "CanvasScreen" client/src/sie/`
Expected: صفر نتيجة في PlanScreen.

- [ ] **Step 2: نفّذ**

- احذف أي import لـCanvasScreen من PlanScreen.
- سيب ملفات canvas/ مكانها لو حد تاني بيستخدمها؛ لو مفيش، سجّلها في الريبورت ومتشيلهاش في الرن ده.

- [ ] **Step 3: تحقق نهائي**

Run: `npm run check && npm test && npm run build:worker`
Expected: التلاتة بينجحوا.

- [ ] **Step 4: انشر وقيس**

- انشر على feature/integration.
- شغّل سكريبت الـtelemetry على 360×800 و390×844 وعرض شاشة عمر، واحفظ `telemetry.json`.
- ارفع الفريمات في `checks/frames/` على نفس البرانش.

- [ ] **Step 5: كوميت**

```bash
git add client/src/sie/screens/week/PlanScreen.tsx checks/frames checks/telemetry-2026-12-19.json
git commit -m "the old wide screen leaves the route; frames and telemetry for the record"
```
