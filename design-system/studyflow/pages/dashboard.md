# Home Dashboard — Page Contract

**Purpose:** answer three questions in the first viewport: what matters now, what has been completed, and where the student continues next.

## Information order

1. Arabic date and short greeting.
2. Next study priority with a clear action; progress summary alongside it on wide screens.
3. Today's execution route. The route is an aid to choosing a task, not a decorative 3D showcase.
4. Supporting information: nearest exam / exam dates and teacher sessions. Use a balanced desktop support grid; stack in a single column on phones.
5. Help / onboarding entry point as a quiet footer action, not another large dashboard card.

## Composition rules

- The priority card gets the strongest hierarchy; progress is a compact companion.
- Keep the 3D map stage compact in the inline dashboard (roughly 286–330px on a phone and 320–390px on desktop). The expanded-map action may use a larger viewport.
- Do not place exam spotlight, exam list and teacher schedule in three consecutive full-width rows when there is horizontal room to compare them.
- Map, exam and teacher content cards remain matte and opaque. Avoid glass blur behind body copy.
- Preserve existing data sources, task status and click targets; the layout must not invent priorities or lesson content.
- Keep all original empty, refresh, loading and failure states. A layout refactor is not permission to hide unresolved data.

## Mobile contract

- One column at 360–430px.
- Text wraps; no fixed-width child may exceed the page width.
- Map controls and primary actions have 44px minimum hit areas.
- Teacher session chips wrap rather than creating a horizontal scroller.
- The bottom dock must not cover the final action or footer.
- Reduced-motion mode shows stable final state.

## Verification checklist

- [ ] TypeScript and production build pass.
- [ ] Existing unit tests pass.
- [ ] 360 / 375 / 768 / 1024 / 1440 viewport checks pass without horizontal overflow.
- [ ] 3D map remains usable; expanded map stays large; fallback remains accessible.
- [ ] Exam and all teacher-session data remain visible.
- [ ] Light / dark mode, keyboard focus and reduced motion are checked.
