import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpLeft, BellRing, Check, Copy, ExternalLink, Link2, Loader2, RefreshCw, Video } from "lucide-react";
import { SIE_SUBJECTS } from "@shared/sie-catalog";
import {
  TEACHER_WATCH_LIMITS,
  cleanVideoTitle,
  getTeacherWatchSource,
  resolveTeacherWatchSource,
  teacherWatchSourcesForSubject,
  teacherWatchTeachersForSubject,
  type RankedTeacherWatchEvent,
  type TeacherWatchCard,
} from "@shared/teacher-watch";
import { AR, arDigits, formatArabicDateParts } from "../../copy/ar";
import { num } from "../../copy/format";
import { useBootstrap } from "../../core/hooks";
import { useTeacherWatch, useWhatsAppLink, useWhatsAppLinkActions } from "../../core/teacherWatch";
import { Card, EmptyState, ErrorState, Pill, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./TeachersScreen.module.css";

const SUBJECT_KEY = "mehwar.teacherWatch.subjects";
const SEEN_KEY = "mehwar.teacherWatch.seen";

const WATCHABLE_SUBJECTS = ["ARB_G2_BAC", "ENG1_G2_BAC", "HIS_G2_BAC", "PROG_AI_G2_BAC"];
const WEEKDAY_LABELS = ["الحد", "الاتنين", "التلات", "الأربع", "الخميس", "الجمعة", "السبت"];

function readStored<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeStored(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* the screen still works without storage */
  }
}

function relativeDay(iso: string): string {
  const published = Date.parse(iso);
  if (!Number.isFinite(published)) return "";
  const days = Math.floor((Date.now() - published) / 86_400_000);
  if (days <= 0) return "النهاردة";
  if (days === 1) return "امبارح";
  if (days < 7) return `من ${num(days)} أيام`;
  const parts = formatArabicDateParts(iso.slice(0, 10));
  return parts.dayMonth;
}

const KIND_LABEL: Record<RankedTeacherWatchEvent["kind"], string> = {
  course_published: "كورس/وحدة جديدة",
  review_published: "مراجعة",
  lesson_published: "درس جديد",
  announcement: "إعلان",
};

const PRIORITY_LABEL: Record<RankedTeacherWatchEvent["priority"], string> = {
  urgent: "لازم دلوقتي",
  high: "مهم",
  normal: "عادي",
};

function TeacherAvatar({ card }: { card: TeacherWatchCard }) {
  const [failed, setFailed] = useState(false);
  const initials = card.nameAr.replace(/^أ\.\s*/, "").slice(0, 2);
  if (!card.photoUrl || failed) {
    return (
      <span className={styles.avatarFallback} aria-hidden="true">
        {initials}
      </span>
    );
  }
  return (
    <img
      className={styles.avatar}
      src={card.photoUrl}
      alt={`صورة ${card.nameAr}`}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

function WhatsAppCard({ session }: { session: ReturnType<typeof useWhatsAppLink>["data"] }) {
  const actions = useWhatsAppLinkActions();
  const state = session?.state ?? "idle";
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (state !== "awaiting_scan") return;
    const timer = window.setInterval(() => actions.poll.mutate(), 4000);
    return () => window.clearInterval(timer);
  }, [state, actions.poll]);

  const copyCode = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Card className={styles.linkCard}>
      <div className={styles.linkHead}>
        <span className={styles.stepNumber}>2</span>
        <div className={styles.linkTitleWrap}>
          <h2 className="t-h3">اربط واتساب</h2>
          <p className={styles.muted}>الربط اختياري. يوتيوب شغال من غير ما تربط حاجة.</p>
        </div>
      </div>

      <p className={styles.scopeLine}>{TEACHER_WATCH_LIMITS.whatsappScopeLine}</p>

      {state === "provider_unavailable" && (
        <div className={styles.stateBox} data-tone="muted">
          <p>{session?.message ?? "ربط واتساب مش متاح دلوقتي."}</p>
          <p className={styles.muted}>{TEACHER_WATCH_LIMITS.youtubeNoLinkLine}</p>
        </div>
      )}

      {state === "idle" && (
        <button
          type="button"
          className={styles.primaryBtn}
          onClick={() => actions.start.mutate()}
          disabled={actions.start.isPending}
        >
          {actions.start.isPending ? <Loader2 size={18} className={styles.spin} /> : <Link2 size={18} />}
          اربط واتساب
        </button>
      )}

      {state === "awaiting_scan" && (
        <div className={styles.qrBox}>
          <div className={styles.qrFrame} aria-label="كود ربط واتساب">
            <span className={styles.qrHint}>كود الربط</span>
            <code className={styles.qrValue}>{session?.qr?.value?.slice(0, 120) ?? "—"}</code>
          </div>
          <button type="button" className={styles.secondaryBtn} onClick={() => session?.qr?.value && copyCode(session.qr.value)}>
            {copied ? <Check size={16} /> : <Copy size={16} />}
            {copied ? "اتنسخ" : "انسخ الكود"}
          </button>
          <p className={styles.muted}>افتح واتساب ← الأجهزة المرتبطة ← ربط جهاز، وبعدها اختار القنوات.</p>
        </div>
      )}

      {state === "disconnected" && (
        <div className={styles.stateBox} data-tone="warn">
          <p>{session?.message ?? "الربط اتقفل — صوّر QR تاني."}</p>
          <button type="button" className={styles.primaryBtn} onClick={() => actions.start.mutate()}>
            <RefreshCw size={18} /> صوّر QR تاني
          </button>
        </div>
      )}

      {state === "linked" && (
        <div className={styles.channelList}>
          <p className={styles.muted}>
            {session?.channels.length ? "اختار القنوات اللي المنصة تقراها:" : "مفيش قنوات ظاهرة في الحساب."}
          </p>
          {(session?.channels ?? []).map((channel) => {
            const checked = (session?.selectedChannelIds ?? []).includes(channel.id);
            return (
              <label key={channel.id} className={styles.channelRow}>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    const current = new Set(session?.selectedChannelIds ?? []);
                    if (checked) current.delete(channel.id);
                    else current.add(channel.id);
                    actions.selectChannels.mutate(Array.from(current));
                  }}
                />
                <span>{channel.name}</span>
                {channel.subscribersLabel && <span className={styles.muted}>{channel.subscribersLabel}</span>}
              </label>
            );
          })}
          <button type="button" className={styles.textBtn} onClick={() => actions.unlink.mutate()}>
            افصل واتساب
          </button>
        </div>
      )}

      {session?.freshness && state !== "provider_unavailable" && (
        <p className={styles.freshness} data-live={session.freshness.live ? "true" : "false"}>
          {session.freshness.line}
        </p>
      )}
    </Card>
  );
}

function TeacherCardView({ card, seenAt }: { card: TeacherWatchCard; seenAt: Record<string, string> }) {
  const latest = card.feed.latest;
  const lastSeen = seenAt[card.teacherId];
  const isNew = Boolean(latest && (!lastSeen || Date.parse(latest.publishedAt) > Date.parse(lastSeen)));

  return (
    <Card className={styles.teacherCard}>
      <div className={styles.teacherHead}>
        <TeacherAvatar card={card} />
        <div className={styles.teacherId}>
          <h3 className={styles.teacherName}>{card.nameAr}</h3>
          <div className={styles.pillRow}>
            <Pill variant="dashed">{card.subjectName}</Pill>
            <Pill>{card.brandName}</Pill>
            {isNew && (
              <Pill variant="accent" marker="accent">
                جديد
              </Pill>
            )}
          </div>
        </div>
      </div>

      <section className={styles.cardSection}>
        <div className={styles.rowHead}>
          <span className={styles.rowTitle}>
            <Video size={16} /> آخر فيديو
          </span>
          <span className={styles.muted}>{TEACHER_WATCH_LIMITS.youtubeNoLinkLine}</span>
        </div>
        {card.feed.status === "ok" && latest ? (
          <a className={styles.videoRow} href={latest.url} target="_blank" rel="noreferrer">
            <span className={styles.videoText}>
              <span className={styles.videoTitle}>{cleanVideoTitle(latest.title)}</span>
              <span className={styles.videoMeta}>{relativeDay(latest.publishedAt)}</span>
            </span>
            <ArrowUpLeft size={16} />
          </a>
        ) : (
          <p className={styles.unavailable}>
            مقدرتش أقرا القناة دلوقتي{card.feed.error ? ` — ${card.feed.error}` : ""}. مفيش فيديو معروض عشان ما نعرضش حاجة قديمة على إنها جديدة.
          </p>
        )}
      </section>

      <section className={styles.cardSection}>
        <div className={styles.rowHead}>
          <span className={styles.rowTitle}>
            <Link2 size={16} /> قناة واتساب
          </span>
        </div>
        {card.whatsappChannel ? (
          <>
            <a className={styles.linkRow} href={card.whatsappChannel.joinUrl} target="_blank" rel="noreferrer">
              <span>{card.whatsappChannel.title}</span>
              <ExternalLink size={16} />
            </a>
            <p className={styles.note}>{TEACHER_WATCH_LIMITS.whatsappJoinOnlyLine}</p>
          </>
        ) : (
          <p className={styles.unavailable}>مفيش قناة واتساب موثقة للمدرس ده عندنا.</p>
        )}
      </section>

      <section className={styles.cardSection}>
        <div className={styles.rowHead}>
          <span className={styles.rowTitle}>مواعيد المحاضرات</span>
        </div>
        {card.platform.slots.length ? (
          <ul className={styles.slotList}>
            {card.platform.slots.map((slot) => (
              <li key={slot.id} className={styles.slotRow}>
                <span>{slot.lectureLabel}</span>
                <span className={styles.muted}>
                  {WEEKDAY_LABELS[slot.dayOfWeek] ?? ""} {slot.startTime} · {slot.place === "online" ? "أونلاين" : slot.placeLabel ?? "سنتر"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.unavailable}>
            {card.platform.scheduleNote || TEACHER_WATCH_LIMITS.scheduleMissingLine}{" "}
            <a className={styles.inlineLink} href={card.platform.url} target="_blank" rel="noreferrer">
              منصة {card.platform.name}
            </a>
          </p>
        )}
      </section>

      {card.socials.length > 0 && (
        <div className={styles.pillRow}>
          {card.socials.map((social) => (
            <a key={social.url} className={styles.socialPill} href={social.url} target="_blank" rel="noreferrer">
              {social.label}
            </a>
          ))}
        </div>
      )}
    </Card>
  );
}

export function TeachersScreen() {
  const { data: snapshot, isLoading, isError, error, refetch } = useBootstrap();
  const whatsapp = useWhatsAppLink();
  const [subjects, setSubjects] = useState<string[]>(() => readStored<string[]>(SUBJECT_KEY, WATCHABLE_SUBJECTS));
  const [seenAt, setSeenAt] = useState<Record<string, string>>(() => readStored<Record<string, string>>(SEEN_KEY, {}));

  useEffect(() => writeStored(SUBJECT_KEY, subjects), [subjects]);
  useEffect(() => writeStored(SEEN_KEY, seenAt), [seenAt]);

  const settingsTeachers = snapshot?.settings.teachers ?? [];
  const teacherIds = useMemo(() => {
    const ids = new Set<string>();
    for (const subjectId of subjects) {
      // The subject's own teacher is the card. A review source is watched too,
      // but it never replaces the teacher the student actually studies with.
      for (const source of teacherWatchTeachersForSubject(subjectId)) ids.add(source.teacherId);
      const chosen = settingsTeachers.find((entry) => entry.subjectId === subjectId)?.teacherName;
      const resolved = chosen ? resolveTeacherWatchSource(chosen) : null;
      if (resolved?.role === "teacher" && resolved.subjectId === subjectId) ids.add(resolved.teacherId);
      for (const source of teacherWatchSourcesForSubject(subjectId)) {
        if (source.role === "additional_source") ids.add(source.teacherId);
      }
    }
    return Array.from(ids);
  }, [subjects, settingsTeachers]);

  // Programme lectures live under progress in the current snapshot shape.
  const lectures = snapshot?.progress?.programLectures;
  const progress = useMemo(() => {
    const total = lectures?.total ?? 0;
    const done = lectures?.done ?? 0;
    return {
      termOneProgress: total > 0 ? done / total : 0,
      schoolTerm: null as 1 | 2 | null,
    };
  }, [lectures?.total, lectures?.done]);

  const watch = useTeacherWatch(teacherIds, progress, { enabled: teacherIds.length > 0 });
  const teacherCards = useMemo(
    () => (watch.data?.cards ?? []).filter((card) => card.role === "teacher"),
    [watch.data?.cards],
  );
  const extraCards = useMemo(
    () => (watch.data?.cards ?? []).filter((card) => card.role === "additional_source"),
    [watch.data?.cards],
  );
  const alerts = useMemo(() => {
    const ids = new Set(teacherIds);
    return (watch.data?.alerts ?? []).filter((alert) => ids.has(alert.teacherId)).slice(0, 4);
  }, [watch.data?.alerts, teacherIds]);

  const markSeen = (teacherId: string) => {
    setSeenAt((current) => ({ ...current, [teacherId]: new Date().toISOString() }));
  };

  const renderBody = () => {
    if (isLoading) return <Skeleton variant="list" />;
    if (isError || !snapshot) {
      return (
        <ErrorState
          message={error instanceof Error ? error.message : AR.states.errorTitle}
          onRetry={() => void refetch()}
        />
      );
    }
    return (
      <div className={styles.stack}>
        <p className={styles.intro}>
          كل مدرس في مادة: قنواته، آخر اللي نزل، وتنبيه أول ما ينزل جديد. يوتيوب من غير ربط، وواتساب لو حبيت.
        </p>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <span className={styles.stepNumber}>1</span>
            <h2 className="t-h3">المواد اللي بتتابعها</h2>
          </div>
          <div className={styles.chips}>
            {WATCHABLE_SUBJECTS.map((subjectId) => {
              const subject = SIE_SUBJECTS.find((entry) => entry.subjectId === subjectId);
              const active = subjects.includes(subjectId);
              return (
                <button
                  key={subjectId}
                  type="button"
                  className={styles.chip}
                  data-active={active ? "true" : "false"}
                  onClick={() =>
                    setSubjects((current) =>
                      current.includes(subjectId) ? current.filter((id) => id !== subjectId) : [...current, subjectId],
                    )
                  }
                >
                  {subject?.nameAr ?? subjectId}
                </button>
              );
            })}
          </div>
        </section>

        <WhatsAppCard session={whatsapp.data} />

        {alerts.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <span className={styles.rowTitle}>
                <BellRing size={16} /> تنبيهات
              </span>
              <span className={styles.muted}>{num(alerts.length)}</span>
            </div>
            <div className={styles.alertList}>
              {alerts.map((alert) => {
                const teacher = getTeacherWatchSource(alert.teacherId);
                return (
                  <div key={alert.id} className={styles.alert} data-priority={alert.priority}>
                    <div className={styles.alertHead}>
                      <Pill variant={alert.priority === "urgent" ? "accent" : "default"} marker={alert.priority === "urgent" ? "accent" : "none"}>
                        {PRIORITY_LABEL[alert.priority]}
                      </Pill>
                      <span className={styles.muted}>
                        {KIND_LABEL[alert.kind]} · {teacher?.nameAr ?? ""}
                      </span>
                    </div>
                    <a className={styles.alertTitle} href={alert.url} target="_blank" rel="noreferrer">
                      {cleanVideoTitle(alert.title)}
                    </a>
                    <p className={styles.alertReason}>{alert.reasonAr}</p>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <span className={styles.stepNumber}>3</span>
            <h2 className="t-h3">كروت المدرسين</h2>
            {watch.isFetching && <Loader2 size={16} className={styles.spin} />}
          </div>

          {watch.isError && (
            <p className={styles.unavailable}>
              {watch.error instanceof Error ? watch.error.message : "مش قادر أجيب قنوات المدرسين دلوقتي."}
            </p>
          )}

          {!watch.isLoading && (watch.data?.cards.length ?? 0) === 0 && !watch.isError && (
            <EmptyState title="اختار مادة" body="اختار مادة فوق عشان تظهر كروت مدرسيها." />
          )}

          <div className={styles.cards}>
            {teacherCards.map((card) => (
              <div key={card.teacherId} className={styles.cardWrap}>
                <TeacherCardView card={card} seenAt={seenAt} />
                <button type="button" className={styles.textBtn} onClick={() => markSeen(card.teacherId)}>
                  علّم إنى شفت آخر فيديو
                </button>
              </div>
            ))}
          </div>
        </section>

        {extraCards.length > 0 && (
          <section className={styles.section}>
            <div className={styles.sectionHead}>
              <h2 className="t-h3">مصادر إضافية</h2>
              <span className={styles.muted}>مش مدرس المادة — بنتابع قنواته بس</span>
            </div>
            <div className={styles.reviewList}>
              {extraCards.map((card) => (
                <div key={card.teacherId} className={styles.reviewRow}>
                  <div className={styles.reviewHead}>
                    <span className={styles.reviewName}>{card.nameAr}</span>
                    <Pill variant="dashed">{card.brandName}</Pill>
                  </div>
                  {card.feed.status === "ok" && card.feed.latest ? (
                    <a className={styles.reviewLink} href={card.feed.latest.url} target="_blank" rel="noreferrer">
                      <span>{cleanVideoTitle(card.feed.latest.title)}</span>
                      <span className={styles.muted}>{relativeDay(card.feed.latest.publishedAt)}</span>
                    </a>
                  ) : (
                    <p className={styles.unavailable}>مقدرتش أقرا القناة دلوقتي.</p>
                  )}
                  <div className={styles.pillRow}>
                    {card.whatsappChannel && (
                      <a className={styles.socialPill} href={card.whatsappChannel.joinUrl} target="_blank" rel="noreferrer">
                        قناة واتساب
                      </a>
                    )}
                    <a className={styles.socialPill} href={card.youtube.channelUrl} target="_blank" rel="noreferrer">
                      يوتيوب
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    );
  };

  return (
    <AppShell title="متابعة المدرسين" accent="none" activeRoute="/teachers" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}

export default TeachersScreen;
