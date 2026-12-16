# Phase 0 — Initial Student Model Seed (`answers.md`)

> Note: Per user direction ("المفروض اصلا الطالب يدخل الحاجات دي جوه التطبيق"), the live student enters and updates their own daily schedule, subjects, teachers, exam dates, minute cap, plan mode, and theme inside the app (`/welcome` 6-step bottom-sheet interview and `/settings`).
> The defaults below seed the initial build for the documented `BAC_ENG_CS` track (`shared/sie-catalog.ts`) and are completely editable in-app.

1. **Normal day & sleep window:** School/lessons during daytime; evening study window (`night` default, editable in `/welcome` & `/settings`); timezone `Africa/Cairo`.
2. **Track, subjects & teachers (`BAC_ENG_CS` — 2nd Year Egyptian Baccalaureate, Engineering & CS):**
   - اللغة العربية — أ. محمد صلاح (بسطتهالك) / أ. محمد طارق
   - اللغة الإنجليزية — أ. أحمد صبحي
   - التاريخ — حسب الفهرس الموثق
   - البرمجة والذكاء الاصطناعي — د. أنس أحمد / م. خالد أشرف
3. **Nearest exam:** Monthly exam approximate / unconfirmed until confirmed by student or verified announcement (`confirmed: false`).
4. **Realistic daily commitment:** `45` minutes/day default (`30 | 45 | 60 | variable` selectable in-app).
5. **Plan mode:** `time` (fixed daily minute budget, switchable losslessly to `task` anytime in `/settings`).
6. **Normal blockers / constraints:** Variable evening focus window; no study after 11:00 PM constraint supported.
7. **Default theme:** `dark` (Obsidian `#14171A`, switchable to `light` Sand `#F5F0EA` anytime via TopBar or `/settings`).
