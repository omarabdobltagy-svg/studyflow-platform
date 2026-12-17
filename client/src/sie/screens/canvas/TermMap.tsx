import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBootstrap } from "../../core/hooks";
import { num } from "../../copy/format";
import { buildDatedHorizon, type HorizonDay, type HorizonItem } from "@core/horizon";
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

  const maxLoad = Math.max(1, ...days.map((day) => day.loadMin));
  const vertical = box.h > box.w * 1.05;

  /* One square per item, at the item's own date. Where two items share a day in
     the same band they sit side by side inside that day's slot. */
  const slots = Math.max(days.length, 1);
  const cross = vertical ? box.w : box.h;
  const along = vertical ? box.h : box.w;
  const slotSpan = along / slots;
  /* A band is a track, not a container: it is as thick as its marks need and no
     thicker, so a big screen gives bigger marks rather than bigger emptiness. */
  const side = Math.max(10, Math.min(64, Math.floor(Math.min(slotSpan * 0.62, cross / Math.max(bands.length, 1) * 0.55))));
  const bandSpan = Math.min(cross / Math.max(bands.length, 1), Math.max(side * 2.3, 48));
  const crossOffset = Math.max(0, (cross - bandSpan * bands.length) / 2);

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

  const done = days.flatMap((day) => day.items).filter((item) => item.done).length;
  const total = days.flatMap((day) => day.items).length;
  const examDay = days.find((day) => day.items.some((item) => /امتحان/.test(item.title)));

  return (
    <div className="tm-screen">
      <header className="tm-head">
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
            style={{ height: `${Math.max(6, Math.round((day.loadMin / maxLoad) * 100))}%` }}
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
                    ? { top: offset - side / 2, insetInlineStart: (bandSpan - side) / 2, width: side, height: side }
                    : { insetInlineStart: offset - side / 2, top: (bandSpan - side) / 2, width: side, height: side };
                  return (
                    <i
                      key={`${day.date}:${item.id}`}
                      className="tm-mark"
                      style={markStyle}
                      data-state={markOf(band, item)}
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
