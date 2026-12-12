# StudyFlow Design System

**Status:** Active implementation contract  
**Scope:** StudyFlow web app, Arabic RTL-first, responsive, dark-first  
**Implementation:** `overrides/client/src/studyflow-final-theme.css` plus page-scoped CSS.  
**Framework:** React 19 + Vite + Tailwind CSS 4 + shadcn/Radix, existing token layer.  
**Last reviewed:** 2026-12-12

## Product character

StudyFlow is a student operations workspace: it organizes study priorities, execution, progress, exam timing and teacher sessions. It is not a lesson-content reader. The interface should make the next useful action obvious, keep the underlying study data legible and let the student move between planning and execution without visual noise.

## Visual language

- **Canvas:** graphite / charcoal, with a very restrained smoky depth.
- **Primary metal:** warm brass `#A88445`; bright gold `#E2C47D` for one active action, progress or focus state.
- **Secondary accent:** deep wine `#5C2434`, used sparingly for emphasis rather than broad surfaces.
- **Text:** warm ivory `#F1EEE7`; muted text `#B6AEA2` only where contrast remains sufficient.
- **Surfaces:** opaque or near-opaque matte graphite content panels. Liquid-glass blur is reserved for navigation, floating controls and transient overlays; it is not a universal card fill.
- **Iconography:** existing Lucide SVG icon set. No emoji-as-icon, random icon families or decorative icon clutter.
- **Direction:** RTL for Arabic layout and reading order. Use logical CSS properties (`margin-inline`, `padding-block`, `inset-inline`) where practical.

The UIUX Pro Max generator was run for the dashboard. Its generic query returned a teal/orange light SaaS palette; that result was deliberately rejected because it conflicts with the established StudyFlow identity. Recommendations are subordinate to the existing product brief and source palette.

## Token architecture

Use three layers: primitive → semantic → component. Map page styles to the existing application variables rather than introducing a parallel palette.

| Role | Existing token | Value / mapping |
|---|---|---|
| Graphite identity | `--sf-ember` | `#2B2923` |
| Brass | `--sf-brass` | `#A88445` |
| Brass highlight | `--sf-brass-bright` | `#E2C47D` |
| Wine accent | `--sf-wine` | `#5C2434` |
| Alert | `--sf-alert` | `#A9444D` |
| Dark canvas | `--background` | `#090A0C` |
| Dark surface | `--card` | `#121518` |
| Primary text | `--foreground` | `#F1EEE7` |
| Muted text | `--muted-foreground` | `#B6AEA2` |
| Borders | `--border` | subtle brass / white alpha per theme |

Component-specific variables must reference semantic tokens. Do not create isolated raw-hex colors for individual pages. The page-level `--sf-home-*` values are aliases of the app tokens and remain scoped to the home page.

## Layout and spacing

- Use a 4px base with the 4 / 8 / 12 / 16 / 20 / 24 / 32 spacing rhythm.
- Use a clear page hierarchy: greeting → next priority and progress → execution map → supporting exam / teacher information.
- Desktop: use two-column layouts only where both columns retain a useful minimum width. Tablet and mobile: collapse to one reading column.
- Default phone target is 360–390px; verify 375px and 360px. No horizontal page scroll.
- Keep primary content max-width controlled by the shell; avoid unnecessary card-within-card nesting.
- Fixed mobile navigation must not cover content; reserve bottom safe-area space.

## Typography

- Keep the existing Arabic font stack (`IBM Plex Sans Arabic`, `Readex Pro`, system sans) and Latin stack (`Plus Jakarta Sans`, `Geist`, Inter) until a font change is proven necessary.
- Body copy: 14–16px on mobile with comfortable 1.6–1.85 line-height. Do not use tiny gray text for essential instructions.
- Headings use a short hierarchy, controlled weight and balanced wrapping. Numeric progress / time values use tabular numerals.

## Interaction and motion

- Primary actions must be semantic buttons or links, with clear names and visible focus.
- Minimum touch target is 44 × 44 CSS px for important mobile controls; icon-only controls need accessible labels.
- Support keyboard operation, pressed / disabled / loading states and non-color-only status communication.
- Motion is subtle and state-related. Animate opacity / transform, not width / height. Honor `prefers-reduced-motion`.
- Avoid `transition: all`, hover-only affordances, layout-shifting hover states and autoplay ambient motion without a reduced-motion path.

## Accessibility / quality gates

- Normal text contrast target ≥4.5:1; non-text control boundaries ≥3:1.
- All controls keyboard reachable; visible `:focus-visible` ring must not be removed.
- No icon-only unlabeled controls, placeholder-only form labels or gesture-only map actions.
- Test light and dark appearance, reduced motion, 360 / 375 / 768 / 1024 / 1440 widths, touch and keyboard, empty / loading / error states.
- Build, TypeScript, unit tests and Chromium responsive visual QA must pass before preview publication.

## Anti-patterns

- Teal / orange generic SaaS re-skin that replaces the existing brand.
- Neon gradients, overused blur, transparent cards behind essential text, stacked nested panels.
- Huge 3D scenes that dominate the work area or bury the task list.
- Dense microcopy below readable size, muted labels that fail contrast, or decorative motion that delays interaction.
- Adding dependencies for a visual-only change without evidence and approval.
