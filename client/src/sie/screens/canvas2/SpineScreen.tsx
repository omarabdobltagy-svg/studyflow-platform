import React, { useMemo } from "react";
import { Link, useSearch } from "wouter";
import { BarChart3, CalendarDays, Compass, GraduationCap, Settings } from "lucide-react";
import { useBootstrap, useCoreActions } from "../../core/hooks";
import { arDigits } from "../../copy/ar";
import type { CanvasNode } from "./CanvasBoard";
import { Spine } from "./Spine";
import styles from "./SpineScreen.module.css";

/**
 * المحور — the plan as one vertical line.
 *
 * One column, top to bottom: the finished stations above, the station he is on
 * in the middle of the screen, the next ones below it, and the hop's own text
 * between every two stations. The panels are closed on a phone: the line is the
 * screen, and the numbers on it come from the snapshot, not from the layout.
 */

/** «١٠:١٥ ص» — the hour the plan was last rebuilt, in Cairo time. */
function clockAr(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
  const [hh, mm] = parts.split(":");
  const hour = Number(hh);
  const suffix = hour < 12 ? "ص" : "م";
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${arDigits(twelve)}:${arDigits(mm)} ${suffix}`;
}

const DOCK = [
  { to: "/settings", label: "الإعدادات", icon: Settings },
  { to: "/teachers", label: "المدرسين", icon: GraduationCap },
  { to: "/progress", label: "التقدم", icon: BarChart3 },
  { to: "/week", label: "الأسبوع", icon: CalendarDays },
  { to: "/horizon", label: "محور", icon: Compass },
];

export function SpineScreen({ onAdd }: { onAdd?: () => void }) {
  const { data: snapshot, isLoading, isError, error } = useBootstrap();
  const actions = useCoreActions();
  const search = useSearch();

  const days = snapshot?.plan.days ?? [];
  const wanted = new URLSearchParams(search).get("date");
  const dateIso = wanted || days[0]?.date || snapshot?.todayIso || "";
  const day = days.find((candidate) => candidate.date === dateIso) ?? null;

  const nodes = useMemo<CanvasNode[]>(
    () =>
      (day?.nodes ?? []).map((node) => ({
        id: node.id,
        title: node.title,
        subjectName: node.subjectName,
        estimateMin: node.estimateMin,
        status: node.status,
        kind: node.kind,
        started: node.started,
      })),
    [day],
  );

  /* The station he is on: the one the plan says is running, otherwise the first
     one that is not finished. A day where everything is done opens on the last
     station instead of on nothing. */
  const activeIndex = useMemo(() => {
    const running = nodes.findIndex((node) => node.status === "active");
    if (running >= 0) return running;
    const open = nodes.findIndex((node) => node.status !== "done");
    if (open >= 0) return open;
    return Math.max(0, nodes.length - 1);
  }, [nodes]);

  const subjectCount = snapshot?.progress.bySubject?.length ?? 0;
  const meta = snapshot
    ? `${arDigits(subjectCount)} مواد · ${arDigits(nodes.length)} خطوات · آخر تحديث ${clockAr(snapshot.plan.generatedAt)}`
    : "";

  if (isLoading) {
    return <div className={styles.screen} />;
  }

  if (isError || !snapshot) {
    return (
      <div className={styles.screen}>
        <header className={styles.header}>
          <h1 className={styles.title}>خطة النهاردة</h1>
        </header>
        <div className={styles.empty}>
          <p className={styles.emptyText}>
            {error instanceof Error ? error.message : "ما قدرناش نحمّل الخطة دلوقتي"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.screen}>
      <header className={styles.header}>
        <h1 className={styles.title}>خطة النهاردة</h1>
        <p className={styles.meta}>{meta}</p>
      </header>

      <div className={styles.scroll} data-scroll>
        <div className={styles.spineWrap} data-spine-wrap>
          {nodes.length > 0 ? (
            <Spine
              nodes={nodes}
              activeIndex={activeIndex}
              onComplete={(node) =>
                actions.completeNode.mutate({ nodeId: node.id, actualMin: Math.max(15, node.estimateMin) })
              }
              onMiss={(node) => actions.markMissed.mutate({ nodeId: node.id, cause: "not_understood" })}
            />
          ) : (
            <div className={styles.empty}>
              <p className={styles.emptyText}>مفيش خطة النهاردة</p>
              {onAdd ? (
                <button type="button" className={styles.emptyAction} onClick={onAdd}>
                  اعمل خطة
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <nav className={styles.dock} aria-label="التنقل">
        {DOCK.map((item) => {
          const Icon = item.icon;
          const active = item.to === "/horizon";
          return (
            <Link
              key={item.to}
              to={item.to}
              className={styles.dockItem}
              data-active={active ? "true" : undefined}
              aria-current={active ? "page" : undefined}
            >
              <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export default SpineScreen;
