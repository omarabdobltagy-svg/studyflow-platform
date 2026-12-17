import React, { useEffect, useMemo, useRef, useState } from "react";
import { useBootstrap } from "../../core/hooks";
import { num } from "../../copy/format";
import "./TermMap.css";

/* ------------------------------------------------------------------ */
/* The term map.                                                       */
/*                                                                     */
/* One rule at every size: the term runs along the screen's dominant   */
/* axis, the subjects are bands on the other axis, and every lesson is  */
/* one square mark. The only free variable is how many lessons share a  */
/* row, and it is chosen to make the mark as large as the field allows: */
/* more room becomes a bigger map, never furniture around a small one.  */
/* ------------------------------------------------------------------ */

type Cell = {
  id: string;
  title: string;
  claim: "done" | "stated" | "none";
  completed: boolean;
  needsExplanation: boolean;
};

type Gate = {
  /** How many lessons of this subject the exam covers, in curriculum order. */
  scopeCount: number;
  label: string;
  daysLeft: number | null;
  confidence: string;
};

type Lane = {
  subjectId: string;
  name: string;
  cells: Cell[];
  coverageTotal: number;
  coverageCompleted: number;
  gate: Gate | null;
};

function buildLanes(snapshot: ReturnType<typeof useBootstrap>["data"]): Lane[] {
  if (!snapshot) return [];
  return snapshot.roadmap.subjects.map((subject) => {
    const all = subject.units.flatMap((unit) => unit.lessons);
    /* The Arabic book's eighteen texts sit behind thirteen lectures: the texts
       are what the lectures cover, the lectures are what he opens. A map of the
       work he can do shows the lectures and keeps the texts in the lane label. */
    const lectures = all.filter((lesson) => lesson.id.includes("_LEC_"));
    const schedulable = lectures.length > 0 ? lectures : all;
    const exam = snapshot.roadmap.exams.find((item) => item.subjectId === subject.subjectId);
    return {
      subjectId: subject.subjectId,
      name: subject.subjectName,
      cells: schedulable.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        claim: lesson.claim,
        completed: lesson.completed,
        needsExplanation: lesson.needsExplanation,
      })),
      coverageTotal: subject.coverageTotal ?? 0,
      coverageCompleted: subject.coverageCompleted ?? 0,
      gate:
        exam && exam.scopeCount > 0
          ? {
              scopeCount: exam.scopeCount,
              label: exam.dateLabel,
              daysLeft: exam.daysLeft,
              confidence: exam.confidence,
            }
          : null,
    };
  });
}

const MARK_CAP = 54;
const MARK_FLOOR = 8;

/**
 * Choose how many lessons share a row: the count that makes the mark largest
 * while the whole term still fits the field. Bands stack on the cross axis, so
 * a lane with forty lessons may take three rows where a lane with thirteen
 * takes one.
 */
function chooseSlots(counts: number[], along: number, across: number): { slots: number; side: number; bands: number } {
  const longest = Math.max(1, ...counts);
  let best = { slots: longest, side: MARK_FLOOR, bands: counts.length };
  for (let slots = 4; slots <= longest; slots += 1) {
    const bands = counts.reduce((sum, n) => sum + Math.ceil(n / slots), 0);
    const bandSpan = across / Math.max(bands, 1);
    const slotSpan = along / slots;
    const side = Math.max(MARK_FLOOR, Math.min(MARK_CAP, Math.floor(Math.min(bandSpan * 0.6, slotSpan * 0.78))));
    if (side > best.side) best = { slots, side, bands };
  }
  return best;
}

export default function TermMap() {
  const { data } = useBootstrap();
  const lanes = useMemo(() => buildLanes(data), [data]);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* Portrait and square-ish screens run the term down the page; wide screens
     run it across. Same marks, same order, rotated. */
  const vertical = box.h >= box.w * 1.05;
  const counts = lanes.map((lane) => lane.cells.length);
  const along = vertical ? box.h : box.w;
  const across = vertical ? box.w : box.h;
  const { slots, side } = chooseSlots(counts.length > 0 ? counts : [1], along, across);

  const bandsTotal = Math.max(
    1,
    lanes.reduce((sum, lane) => sum + Math.ceil(lane.cells.length / slots), 0),
  );
  const bandSpan = across / bandsTotal;
  const slotSpan = along / slots;

  const done = lanes.reduce((sum, lane) => sum + lane.cells.filter((cell) => cell.completed).length, 0);
  const total = lanes.reduce((sum, lane) => sum + lane.cells.length, 0);
  const gated = lanes.find((lane) => lane.gate);

  /* One block per subject: its rows are grouped under a single label, so a lane
     that needs three rows still reads as one subject rather than three. */
  let bandCursor = 0;
  const blocks = lanes.map((lane) => {
    const laneRows = Math.max(1, Math.ceil(lane.cells.length / slots));
    const block = { lane, laneRows, start: bandCursor };
    bandCursor += laneRows;
    return block;
  });

  return (
    <div className="tm-screen">
      <header className="tm-head">
        <div className="tm-head-main">
          <h1>خريطة الترم</h1>
          <p className="tm-head-line">
            <b>{num(total)}</b> درس · خلصت <b>{num(done)}</b> · قدامك <b>{num(total - done)}</b>
          </p>
        </div>
        {gated && gated.gate ? (
          <p className="tm-gate-line">
            أقرب امتحان: {gated.name} · {gated.gate.label}
            {gated.gate.daysLeft !== null ? ` · فاضل ${num(gated.gate.daysLeft)} يوم` : ""}
            {gated.gate.confidence !== "confirmed" ? " · الموعد مش مؤكد" : ""}
          </p>
        ) : null}
      </header>

      <div className="tm-field" ref={boxRef} data-axis={vertical ? "vertical" : "horizontal"} data-side={side}>
        {blocks.map(({ lane, laneRows, start }) => {
          const blockStyle: React.CSSProperties = vertical
            ? { insetInlineStart: start * bandSpan, width: laneRows * bandSpan, top: 0, height: "100%" }
            : { top: start * bandSpan, height: laneRows * bandSpan, left: 0, right: 0 };
          const gate = lane.gate;
          const gateRow = gate ? Math.floor(gate.scopeCount / slots) : -1;
          const gateOffset = gate ? gate.scopeCount % slots : 0;
          return (
            <div className="tm-lane" key={lane.subjectId} style={blockStyle}>
              <span className="tm-lane-label">
                <span className="tm-lane-name">{lane.name}</span>
                <span className="tm-lane-num">
                  {num(lane.cells.filter((cell) => cell.completed).length)} من {num(lane.cells.length)}
                </span>
                {lane.coverageTotal > 0 ? (
                  <span className="tm-lane-cov">
                    +{num(lane.coverageTotal)} نص تغطية · {num(lane.coverageCompleted)} متغطي
                  </span>
                ) : null}
              </span>
              {lane.cells.map((cell, cellIndex) => {
                const rowIndex = Math.floor(cellIndex / slots);
                const colIndex = cellIndex % slots;
                const offset = colIndex * slotSpan + (slotSpan - side) / 2;
                const style: React.CSSProperties = vertical
                  ? {
                      top: offset,
                      insetInlineStart: rowIndex * bandSpan + (bandSpan - side) / 2,
                      width: side,
                      height: side,
                    }
                  : {
                      insetInlineStart: offset,
                      top: rowIndex * bandSpan + (bandSpan - side) / 2,
                      width: side,
                      height: side,
                    };
                return (
                  <i
                    key={cell.id}
                    className="tm-mark"
                    style={style}
                    data-state={
                      cell.completed ? (cell.claim === "stated" ? "stated" : "done") : cell.needsExplanation ? "explain" : "ahead"
                    }
                    title={cell.title}
                  />
                );
              })}
              {gate && gateOffset > 0 ? (
                <span
                  className="tm-gate"
                  style={
                    vertical
                      ? { top: gateOffset * slotSpan, left: 0, right: 0 }
                      : { insetInlineStart: gateOffset * slotSpan, top: gateRow * bandSpan, height: bandSpan }
                  }
                  aria-hidden="true"
                >
                  <b>{gate.label}</b>
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
