import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBootstrap } from "../../core/hooks";
import { num } from "../../copy/format";
import { buildDatedHorizon, type HorizonDay, type HorizonItem } from "@core/horizon";
import { useDisplayFrame } from "../../primitives";
import "./TermMap.css";

/* ------------------------------------------------------------------ */
/* The term map, on real dates.                                        */
/*                                                                     */
/* Three weeks of dated work, subjects as bands, one square per item   */
/* placed at the date it is planned for, so the gaps between them are  */
/* real gaps. Above it, one strip of the whole horizon whose height is */
/* how much work sits in each day, with a window on the week in focus. */
/* The window moving is the sense of progress; it costs no data.       */
/*                                                                     */
/* Four marks, and only four: done, stated (the platform told us and   */
/* he has not confirmed), next (the first thing ahead in that band),   */
/* and later. A gated mark exists in the code and stays empty until a  */
/* capture says which lectures the three-exam rule is holding.         */
/* ------------------------------------------------------------------ */

const BAND_ORDER = ["اللغة العربية", "اللغة الإنجليزية", "التاريخ", "البرمجة والذكاء الاصطناعي"];

type Mark = "done" | "stated" | "next" | "later";

function subjectOf(item: HorizonItem): string {
  return item.subjectName;
}

export default function TermMap() {
  const { data } = useBootstrap();
  const horizon: HorizonDay[] = useMemo(() => (data ? buildDatedHorizon(data, 21) : []), [data]);
  const display = useDisplayFrame({ label: "الخريطة" });
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [focus, setFocus] = useState(0);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const days = horizon.slice(0, 21);
  const bands = useMemo(() => {
    const names = [...new Set(days.flatMap((day) => day.items.map(subjectOf)))];
    return BAND_ORDER.filter((name) => names.includes(name)).concat(names.filter((name) => !BAND_ORDER.includes(name)));
  }, [days]);

  /* The strip measures weight, not minutes: how many items sit in a day times how
     heavy each one is, where weight is the item's minutes over a half hour. If
     that is flat too, it stays flat and the legend says what is being measured
     rather than the drawing inventing a shape. */
  const weightOf = (item: HorizonItem) => Math.max(0.5, item.minutes / 30);
  const dayWeight = (day: HorizonDay) => day.items.reduce((sum, item) => sum + weightOf(item), 0);
  const maxLoad = Math.max(1, ...days.map(dayWeight));
  /* The shape follows the screen's own width, not the measured box: a layout
     chosen from a measurement of itself can flip back and forth. */
  const narrow = (typeof window === "undefined" ? 1280 : window.innerWidth) < 700;
  const vertical = narrow;

  /* One square per item, at the item's own date. Where two items share a day in
     the same band they sit side by side inside that day's slot. */
  const slots = Math.max(days.length, 1);
  const cross = vertical ? box.w : box.h;
  const along = vertical ? box.h : box.w;
  const slotSpan = along / slots;
  /* A band is a track, not a container: it is as thick as its marks need and no
     thicker, so a big screen gives bigger marks rather than bigger emptiness. */
  /* Marks fill the band they sit in rather than floating in it: a dated item is
     a bar whose length is its slot and whose thickness is its band. That is what
     stops a big screen from being a small map in a large field. */
  const bandSpan = cross / Math.max(bands.length, 1);
  /* On a phone the term runs down the page, so an item's length is its height
     and its thickness is its column. The mark is square-ish there, because a
     phone has no room for the name. */
  const markAlong = Math.max(10, Math.min(96, Math.floor(slotSpan * (vertical ? 0.72 : 0.52))));
  const markAcross = Math.max(10, Math.min(96, Math.floor(bandSpan * (vertical ? 0.42 : 0.5))));
  const crossOffset = 0;

  const firstAhead = useMemo(() => {
    const map = new Map<string, string>();
    for (const band of bands) {
      const flat = days.flatMap((day) => day.items.filter((item) => subjectOf(item) === band));
      const next = flat.find((item) => !item.done);
      if (next) map.set(band, next.id);
    }
    return map;
  }, [days, bands]);

  const markOf = (band: string, item: HorizonItem): Mark => {
    if (item.done) return "done";
    if (firstAhead.get(band) === item.id) return "next";
    return "later";
  };

  /* Wide screens have room for the item itself, not just a mark: the lesson's
     name and its state live inside the chip, and the chip sits in its day's
     column with the date on its edge. A phone keeps the square, because a phone
     has no room for the name and a square is honest about that. */
  const chipMode = !vertical && box.w >= 1200;
  const chipW = Math.max(60, slotSpan - 4);
  const chipH = Math.max(44, Math.min(84, bandSpan * 0.56));

  const done = days.flatMap((day) => day.items).filter((item) => item.done).length;
  const total = days.flatMap((day) => day.items).length;
  const examDay = days.find((day) => day.items.some((item) => /امتحان/.test(item.title)));

  if (vertical) {
    /* A phone gets a list of days, not a timeline squeezed into a narrow column:
       one row per day, its items stacked under it, the subject on the chip edge
       and the date on the side. Same data, a shape that fits the screen. */
    return (
      <div className={["tm-screen tm-screen--list", display.className].filter(Boolean).join(" ")} ref={display.ref}>
        <header className="tm-head">
          <span className="tm-fs-slot">{display.button}</span>
          <div className="tm-head-main">
            <h1>الأسبوعين الجايين</h1>
            <p className="tm-head-line">
              <b>{num(total)}</b> بند · خلصت <b>{num(done)}</b> · قدامك <b>{num(total - done)}</b>
            </p>
          </div>
        </header>
        <div className="tm-days" ref={boxRef}>
          {days.map((day) => (
            <section className="tm-day" key={day.date} data-projected={day.projected ? "1" : undefined}>
              <div className="tm-day-head">
                <span className="tm-day-date">{day.date.slice(5)}</span>
                {day.projected ? <span className="tm-day-tag">متوقع</span> : null}
              </div>
              <div className="tm-day-items">
                {day.items.map((item) => (
                  <span
                    key={item.id}
                    className="tm-chip"
                    data-state={markOf(subjectOf(item), item)}
                    data-subject={subjectOf(item)}
                  >
                    <b className="tm-chip-title">{item.title.replace(/^[^:]+:\s*/, "")}</b>
                    <i className="tm-chip-state">{item.subjectName}</i>
                  </span>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className={["tm-screen", display.className].filter(Boolean).join(" ")} ref={display.ref}>
      <header className="tm-head">
        <span className="tm-fs-slot">{display.button}</span>
        <div className="tm-head-main">
          <h1>الأسبوعين الجايين</h1>
          <p className="tm-head-line">
            <b>{num(total)}</b> بند · خلصت <b>{num(done)}</b> · قدامك <b>{num(total - done)}</b>
          </p>
        </div>
        {examDay ? (
          <p className="tm-gate-line">
            الامتحان: {examDay.items.find((item) => /امتحان/.test(item.title))?.title} · {examDay.date}
          </p>
        ) : null}
      </header>

      {/* One strip for the whole horizon: the height of each bar is how much work
          sits in that day. The window is the week in focus. */}
      <div className="tm-strip" aria-hidden="true">
        {days.map((day, index) => (
          <span
            key={day.date}
            className="tm-strip-bar"
            data-projected={day.projected ? "1" : undefined}
            data-focus={index >= focus && index < focus + 7 ? "1" : undefined}
            style={{ height: `${Math.max(8, Math.round((dayWeight(day) / maxLoad) * 100))}%` }}
          />
        ))}
        <span
          className="tm-strip-window"
          style={{
            insetInlineStart: `${(focus / slots) * 100}%`,
            width: `${(Math.min(7, slots) / slots) * 100}%`,
          }}
        />
      </div>

      <p className="tm-strip-legend">الشريط: وزن الشغل في اليوم = عدد العناصر × وزنها · الإطار: الأسبوع الجاري</p>

      <div className="tm-field" ref={boxRef} data-axis={vertical ? "vertical" : "horizontal"}>
        {bands.map((band, bandIndex) => {
          const style: React.CSSProperties = vertical
            ? { insetInlineStart: crossOffset + bandIndex * bandSpan, width: bandSpan, top: 0, height: "100%" }
            : { top: crossOffset + bandIndex * bandSpan, height: bandSpan, left: 0, right: 0 };
          const bandItems = days.map((day, dayIndex) => ({
            day,
            dayIndex,
            items: day.items.filter((item) => subjectOf(item) === band),
          }));
          return (
            <div className="tm-lane" key={band} style={style}>
              <span className="tm-lane-label">
                <span className="tm-lane-name">{band}</span>
              </span>
              {bandItems.map(({ day, dayIndex, items }) =>
                items.map((item, itemIndex) => {
                  const within = items.length > 1 ? itemIndex / items.length : 0.5;
                  const offset = (dayIndex + (items.length > 1 ? 0.2 + within * 0.6 : 0.5)) * slotSpan;
                  const markStyle: React.CSSProperties = vertical
                    ? {
                        top: offset - markAlong / 2,
                        insetInlineStart: (bandSpan - markAcross) / 2,
                        width: markAcross,
                        height: markAlong,
                      }
                    : {
                        insetInlineStart: offset - markAlong / 2,
                        top: (bandSpan - markAcross) / 2,
                        width: markAlong,
                        height: markAcross,
                      };
                  const state = markOf(band, item);
                  if (chipMode) {
                    /* A chip may take the empty days after it: a name that does
                       not fit one day's column is widened into the gap rather
                       than truncated, and the gap is real so nothing is hidden. */
                    let span = 1;
                    while (
                      span < 4 &&
                      dayIndex + span < days.length &&
                      days[dayIndex + span].items.every((other) => subjectOf(other) !== band)
                    ) {
                      span += 1;
                    }
                    const chipStyle: React.CSSProperties = {
                      insetInlineStart: dayIndex * slotSpan + 2,
                      width: Math.min(slotSpan * span - 4, chipW * 3),
                      top: (bandSpan - chipH) / 2,
                      height: chipH,
                    };
                    return (
                      <span
                        key={`${day.date}:${item.id}`}
                        className="tm-chip"
                        style={chipStyle}
                        data-state={state}
                        data-projected={day.projected ? "1" : undefined}
                        title={`${day.date} · ${item.title}`}
                      >
                        <b className="tm-chip-title">{item.title.replace(/^[^:]+:\s*/, "")}</b>
                        <i className="tm-chip-state">
                          {state === "done" ? "خلصان" : state === "next" ? "جاهز" : "بعدين"}
                        </i>
                      </span>
                    );
                  }
                  return (
                    <i
                      key={`${day.date}:${item.id}`}
                      className="tm-mark"
                      style={markStyle}
                      data-state={state}
                      data-projected={day.projected ? "1" : undefined}
                      title={`${day.date} · ${item.title}`}
                    />
                  );
                }),
              )}
            </div>
          );
        })}

        {/* The axis: a tick every third day, so a position can be read as a date. */}
        {days.map((day, dayIndex) =>
          dayIndex % 3 === 0 ? (
            <span
              key={`tick-${day.date}`}
              className="tm-tick"
              data-projected={day.projected ? "1" : undefined}
              style={
                vertical
                  ? { top: dayIndex * slotSpan, left: 0, right: 0 }
                  : { insetInlineStart: dayIndex * slotSpan, top: 0, bottom: 0 }
              }
            >
              <b>{day.date.slice(5)}</b>
            </span>
          ) : null,
        )}

        {examDay ? (
          <span
            className="tm-gate"
            style={
              vertical
                ? { top: days.indexOf(examDay) * slotSpan, left: 0, right: 0 }
                : { insetInlineStart: days.indexOf(examDay) * slotSpan, top: 0, bottom: 0 }
            }
          >
            <b>امتحان</b>
          </span>
        ) : null}
      </div>
    </div>
  );
}
