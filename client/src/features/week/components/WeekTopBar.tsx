import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, MoreHorizontal, X } from "lucide-react";
import { arDigits, formatArabicDateParts } from "@/sie/copy/ar";
import { addDays, addMonths, isoOf, weekOf } from "@/sie/screens/week/calendarGrid";
import type { WeekViewMode } from "../domain/types";
import { ViewModeSwitch } from "./ViewModeSwitch";
import styles from "./WeekTopBar.module.css";

interface PickerOption {
  iso: string;
  label: string;
  isSelected: boolean;
  isCurrent: boolean;
}

function formatWeekOptionLabel(weekStartIso: string): string {
  const weekEndIso = addDays(weekStartIso, 6);
  const from = formatArabicDateParts(weekStartIso).dayMonth;
  const to = formatArabicDateParts(weekEndIso).dayMonth;
  const dayOf = (dm: string) => dm.replace(/\s.*$/, "");
  const monthOf = (dm: string) => dm.replace(/^\S+\s+/, "");
  return monthOf(from) === monthOf(to)
    ? `${dayOf(from)} – ${dayOf(to)} ${monthOf(to)}`
    : `${from} – ${to}`;
}

export function WeekTopBar({
  view,
  periodLabelAr,
  selectedIso,
  todayIso,
  isCurrentPeriod,
  onViewChange,
  onShiftPeriod,
  onSelectDate,
  onJumpToday,
  onOpenMore,
}: {
  view: WeekViewMode;
  periodLabelAr: string;
  selectedIso: string;
  todayIso: string;
  isCurrentPeriod: boolean;
  onViewChange: (next: WeekViewMode) => void;
  onShiftPeriod: (delta: -1 | 1) => void;
  onSelectDate: (iso: string) => void;
  onJumpToday: () => void;
  onOpenMore: () => void;
}) {
  const titleText = view === "month" ? "الشهر" : "الأسبوع";
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pickerTitleId = useId();
  const [pickerOpen, setPickerOpen] = useState(false);

  useEffect(() => {
    document.title = `${titleText} — مِحور`;
  }, [titleText]);

  // Synchronize React state with native top-layer <dialog>
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (pickerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!pickerOpen && dialog.open) {
      dialog.close();
    }
  }, [pickerOpen]);

  // Mandatory Safari light-dismiss fallback when closedBy is unsupported
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => setPickerOpen(false);
    dialog.addEventListener("close", handleClose);

    const hasNativeClosedBy =
      typeof HTMLDialogElement !== "undefined" && "closedBy" in HTMLDialogElement.prototype;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };

    if (!hasNativeClosedBy) {
      dialog.addEventListener("click", handleBackdropClick);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      if (!hasNativeClosedBy) {
        dialog.removeEventListener("click", handleBackdropClick);
      }
    };
  }, []);

  const pickerOptions = useMemo<PickerOption[]>(() => {
    if (view === "month") {
      const baseYear = Number(selectedIso.slice(0, 4)) || Number(todayIso.slice(0, 4));
      const baseMonth = Number(selectedIso.slice(5, 7)) || Number(todayIso.slice(5, 7));
      const todayYM = todayIso.slice(0, 7);
      const selectedYM = selectedIso.slice(0, 7);
      const list: PickerOption[] = [];
      for (let offset = -2; offset <= 7; offset += 1) {
        const next = addMonths(baseYear, baseMonth, offset);
        const firstIso = isoOf(next.year, next.month, 1);
        const monthName = formatArabicDateParts(firstIso)
          .dayMonth.replace(/^[٠-٩0-9]+\s+/, "");
        const ym = firstIso.slice(0, 7);
        list.push({
          iso: firstIso,
          label: `${monthName} ${arDigits(next.year)}`,
          isSelected: ym === selectedYM,
          isCurrent: ym === todayYM,
        });
      }
      return list;
    }

    const selectedWeekStart = weekOf(selectedIso)[0] ?? selectedIso;
    const todayWeekStart = weekOf(todayIso)[0] ?? todayIso;
    const list: PickerOption[] = [];
    for (let offset = -2; offset <= 5; offset += 1) {
      const startIso = addDays(selectedWeekStart, offset * 7);
      list.push({
        iso: startIso,
        label: formatWeekOptionLabel(startIso),
        isSelected: startIso === selectedWeekStart,
        isCurrent: startIso === todayWeekStart,
      });
    }
    return list;
  }, [view, selectedIso, todayIso]);

  const prevLabel = view === "month" ? "الشهر اللي فات" : "الأسبوع اللي فات";
  const nextLabel = view === "month" ? "الشهر الجاي" : "الأسبوع الجاي";

  return (
    <>
      <header className={styles.topBar} data-week-topbar="true">
        <div className={styles.rowPrimary}>
          <div className={styles.titleGroup}>
            <h1 className={styles.title} data-page-title="true">
              {titleText}
            </h1>
          </div>
          <div className={styles.rightActions}>
            <ViewModeSwitch value={view} onChange={onViewChange} />
            <button
              type="button"
              className={styles.moreBtn}
              onClick={onOpenMore}
              aria-label="المزيد"
            >
              <MoreHorizontal size={18} strokeWidth={1.9} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className={styles.rowPeriod}>
          <div className={styles.navCluster}>
            {/* In RTL, moving forward in time points inline-end (left arrow);
                previous sits on inline-start (right arrow). */}
            <button
              type="button"
              className={styles.navBtn}
              onClick={() => onShiftPeriod(-1)}
              aria-label={prevLabel}
            >
              <ChevronRight size={18} strokeWidth={2} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.periodBtn}
              onClick={() => setPickerOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={pickerOpen}
              aria-label={`اختار ${view === "month" ? "شهر" : "أسبوع"} — الفترة الحالية ${periodLabelAr}`}
              data-period-trigger="true"
            >
              <CalendarDays size={15} strokeWidth={1.9} className={styles.periodIcon} aria-hidden="true" />
              <span>{periodLabelAr}</span>
              <ChevronDown size={14} strokeWidth={2} className={styles.periodChev} aria-hidden="true" />
            </button>

            <button
              type="button"
              className={styles.navBtn}
              onClick={() => onShiftPeriod(1)}
              aria-label={nextLabel}
            >
              <ChevronLeft size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          {!isCurrentPeriod ? (
            <button
              type="button"
              className={styles.todayBtn}
              onClick={onJumpToday}
              data-jump-today="true"
            >
              النهاردة
            </button>
          ) : null}
        </div>
      </header>

      <dialog
        ref={dialogRef}
        className={styles.pickerDialog}
        aria-labelledby={pickerTitleId}
        {...({ closedby: "any" } as Record<string, string>)}
      >
        <div className={styles.pickerInner}>
          <div className={styles.pickerHead}>
            <h2 id={pickerTitleId} className={styles.pickerTitle}>
              {view === "month" ? "اختار الشهر" : "اختار الأسبوع"}
            </h2>
            <button
              type="button"
              className={styles.pickerClose}
              onClick={() => setPickerOpen(false)}
              aria-label="إغلاق"
            >
              <X size={18} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <ul
            className={styles.pickerList}
            data-grid={view === "month" ? "months" : "weeks"}
          >
            {pickerOptions.map((option) => (
              <li key={option.iso}>
                <button
                  type="button"
                  className={styles.pickerOption}
                  data-active={option.isSelected ? "true" : "false"}
                  onClick={() => {
                    onSelectDate(option.iso);
                    setPickerOpen(false);
                  }}
                >
                  <span>{option.label}</span>
                  {option.isCurrent ? (
                    <span className={styles.pickerTag}>
                      {view === "month" ? "الشهر ده" : "الأسبوع ده"}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>

          <div className={styles.pickerFooter}>
            <button
              type="button"
              className={styles.pickerTodayBtn}
              onClick={() => {
                onJumpToday();
                setPickerOpen(false);
              }}
            >
              ارجع للنهاردة
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
