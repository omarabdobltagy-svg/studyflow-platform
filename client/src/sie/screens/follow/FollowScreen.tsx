import React, { useRef, useState } from "react";
import { useLocation } from "wouter";
import { arDigits, arTitle } from "../../copy/ar";
import { useBootstrap } from "../../core/hooks";
import { useScreenEntrance } from "../../motion/useScreenEntrance";
import { AppShell } from "../../shell/AppShell";
import { Button, ErrorState, Skeleton } from "../../primitives";
import styles from "./FollowScreen.module.css";

/**
 * المتابعة: the record, not the verdict.
 *
 * Everything on this screen comes from one function on the server, so the
 * student and a guardian would be looking at the same numbers. Nothing here
 * sends anything anywhere: the guardian report is shown to be looked at first,
 * and that is the whole point of it.
 */
export function FollowScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const [, setLocation] = useLocation();
  const rootRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useScreenEntrance(rootRef, `${snapshot?.plan.version ?? 0}-follow`);

  const follow = snapshot?.followThrough;

  const saveCommitment = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/core/commitment", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text: draft }),
      });
      if (res.ok) {
        setSaved(true);
        setDraft("");
        await refetch();
      }
    } finally {
      setSaving(false);
    }
  };

  const body = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot || !follow) {
      return <ErrorState message={error instanceof Error ? error.message : "حصل خطأ"} onRetry={() => void refetch()} />;
    }
    return (
      <div ref={rootRef} className={styles.stack}>
        <section className={styles.hero}>
          <div className={styles.heroMain}>
            <span className={styles.heroNumber}>{arDigits(follow.streak)}</span>
            <span className={styles.heroLabel}>
              {follow.streak === 0 ? "لسه محتاجين نبدأ السلسلة" : follow.streak === 1 ? "يوم متواصل" : "أيام متواصلة"}
            </span>
          </div>
          <div className={styles.heroSide}>
            <span className={styles.sideNumber}>
              {arDigits(follow.today.completed)} من {arDigits(follow.today.planned)}
            </span>
            <span className={styles.sideLabel}>النهاردة</span>
          </div>
        </section>

        <section className={styles.block}>
          <p className={styles.blockHead}>الأسبوع</p>
          <div className={styles.weekRow}>
            <span className={styles.weekNumbers}>
              {arDigits(follow.week.completed)} من {arDigits(follow.week.planned)}
            </span>
            <span className={styles.weekHint}>بند خلص من إجمالي الأسبوع</span>
          </div>
          <div className={styles.weekDays}>
            {follow.week.days.map((day) => (
              <span
                key={day.date}
                className={styles.dayCell}
                data-state={day.completed > 0 ? "done" : day.planned === 0 ? "empty" : "missed"}
                title={`${day.date}: ${day.completed}/${day.planned}`}
              />
            ))}
          </div>
        </section>

        {follow.escalation > 0 && follow.studentMessage ? (
          <section className={styles.notice} data-level={follow.escalation}>
            <p>{follow.studentMessage}</p>
          </section>
        ) : null}

        {follow.movedToTomorrow.length > 0 ? (
          <section className={styles.block}>
            <p className={styles.blockHead}>اللي اتنقل لبكرة</p>
            <ul className={styles.list}>
              {follow.movedToTomorrow.slice(0, 6).map((item, index) => (
                <li key={`${arTitle(item.title)}-${index}`} className={styles.listRow}>
                  <span className={styles.listTitle}>{arTitle(item.title)}</span>
                  <span className={styles.listMeta}>{item.subject}</span>
                </li>
              ))}
            </ul>
            <p className={styles.note}>
              اللي بيتفوّت بيتنقل لبكرة، فالأسبوع بيتزحم مش بيتخفف. ده بالقصد.
            </p>
          </section>
        ) : null}

        {follow.guardianReport ? (
          <section className={styles.report}>
            <div className={styles.reportHead}>
              <p className={styles.blockHead}>{follow.guardianReport.title}</p>
              <span className={styles.reportBadge}>مش هيتبعت لحد</span>
            </div>
            <ul className={styles.reportLines}>
              {follow.guardianReport.lines.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <p className={styles.note}>التقرير بيتشاف هنا الأول، ومش بيتبعت لحد من غير موافقة صريحة.</p>
          </section>
        ) : null}

        <section className={styles.block}>
          <p className={styles.blockHead}>تعهد الأسبوع</p>
          {follow.commitment ? (
            <p className={styles.commitment}>{follow.commitment.text}</p>
          ) : (
            <p className={styles.note}>اكتب بكلامك إيه اللي هتعمله الأسبوع ده. الكلام بتاعك، مش بتاع التطبيق.</p>
          )}
          <textarea
            className={styles.textarea}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="مثال: هخلص محاضرة 5 و6 وأراجع الفصل الأول قبل الجمعة"
            rows={3}
          />
          <div className={styles.actions}>
            <Button variant="primary" onClick={() => void saveCommitment()} disabled={saving || draft.trim().length === 0}>
              {saving ? "بيتسجل…" : "سجّل التعهد"}
            </Button>
            {saved ? <span className={styles.saved}>اتسجل</span> : null}
          </div>
        </section>

        <section className={styles.block}>
          <p className={styles.blockHead}>السجل</p>
          <p className={styles.note}>
            نفس الأرقام اللي فوق هي اللي هتظهر في أي تقرير. مفيش رقم بيتحسب بطريقة تانية.
          </p>
          <button type="button" className={styles.linkRow} onClick={() => setLocation("/progress")}>
            شوف التقدم بالتفصيل ›
          </button>
        </section>
      </div>
    );
  };

  return (
    <AppShell title="المتابعة" accent="none" activeRoute="/progress" snapshot={snapshot}>
      {body()}
    </AppShell>
  );
}

export default FollowScreen;
