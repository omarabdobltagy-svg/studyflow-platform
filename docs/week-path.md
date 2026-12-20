# «المسار» — the week as a path

The contract for rebuilding `/week` (and then `/horizon`) so the plan reads as a
route through the week, not seven identical strips. Tablet first: 1280×800 only.
Mobile derives from the same markup afterwards.

## Why the markup, not the CSS

Two attempts at restyling the existing board failed the same way: the cards grew,
the day number landed on top of a card, the spine line drew at the screen edge,
and Friday was cut behind the dock. The old structure is
`div.board > section.row` where the row *is* the card and every part is a child
of it. No rule on top of that produces a path. The DOM has to change.

## Markup

```tsx
<ol className={styles.path}>
  <li className={styles.day} data-state="past | today | next">
    <div className={styles.rail} aria-hidden="true">
      <span className={styles.node} />
      <span className={styles.line} />
    </div>
    <div className={styles.when}>
      <span className={styles.num}>٢٠</span>
      <span className={styles.name}>الأحد</span>
    </div>
    <div className={styles.cards}>
      <button className={styles.card} data-done={node.status === "done" || undefined}>
        <span className={styles.subject}>عربي</span>
        <span className={styles.title}>بلاغة: التشبيه</span>
        {node.estimateMin > 0 ? <span className={styles.min}>{durationAr(node.estimateMin)}</span> : null}
      </button>
    </div>
  </li>
</ol>
```

- The line is a real element inside each `li`, not a `::before` on the board, so
  it breaks where the day breaks and never draws past the last day.
- The node dot sits on the line: filled and accent for today, hollow and dim for
  a past day, plain for a day still to come.
- The card's state circle is drawn from `data-done` on the card itself.

## Rules the screen must keep

1. **Every number means something.** Day number = the date. The header count is
   `٠ / ٢٣` with the words «مهمة خلصت من ٢٣». A time appears only when the
   platform gave one (`estimateMin > 0`); otherwise the line is absent, never a
   dash and never a zero.
2. **No card is clipped.** The board's bottom padding is the dock height plus a
   real gap, and the last row must end above the dock at maximum scroll.
3. **Today reads first.** Today's card sits on `#1c1916` with a slightly larger
   title; the day's node is filled orange with a soft glow; past days are dimmed
   to 60%.
4. **Type scale:** page title 28 · day number 20 · card title 14.5 · meta 11 ·
   subject 11. Nothing under 11.
5. **One accent per screen.** The setup banner is an outline chip, not a second
   orange button competing with the week/month switch.

## Measurement, at every step

At 1280×800: each `li` top/bottom, the gap between rows (equal), the last row's
bottom against the dock's top, `document.scrollHeight` against `innerHeight`, and
zero horizontal scroll. Report the numbers, not an impression.
