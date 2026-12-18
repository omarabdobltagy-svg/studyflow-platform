import React, { useEffect, useMemo, useState } from "react";
import { ArrowUpLeft, BellRing, ExternalLink, Link2, Loader2, Play, Video } from "lucide-react";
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
import { useTeacherWatch } from "../../core/teacherWatch";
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
  /* «م. مازن» is a name with a title in front, not a two-letter name: the
     initials are the first two letters of the name itself. */
  const bare = card.nameAr.replace(/^\s*(?:[أمجد]\.\s*)+/u, "").trim();
  const words = bare.split(/\s+/).filter(Boolean);
  /* «محمد صلاح» and «محمود رضوان» both came out as «مح»: the avatar now takes
     the first letter of the first name and of the last one. */
  const initials = words.length >= 2 ? words[0][0] + words[words.length - 1][0] : bare.slice(0, 2);
  /* The initials, always. The photo the feed offers is not a picture of the
     teacher — it is a generated face — and a made-up face next to a real name
     is worse than a letter: it claims a likeness we do not have. */
  return (
    <span className={styles.avatarWrap}>
      <span className={styles.avatarFallback} aria-label={card.nameAr}>
        {initials}
      </span>
    </span>
  );
}

/**
 * WhatsApp linking is not shipped: the worker has no /api/whatsapp/link route,
 * so the old card's button posted into nothing, failed, and printed the
 * provider's internal "unavailable" line. A control that breaks when pressed is
 * worse than no control, so the section now says plainly what works and what
 * does not. The teacher cards still link to a channel when one is published.
 */
function WhatsAppNotice() {
  return (
    <Card className={styles.linkCard}>
      <div className={styles.linkHead}>
        <div className={styles.linkTitleWrap}>
          <h2 className="t-h3">قنوات واتساب</h2>
          <p className={styles.muted}>الربط المباشر بحساب واتساب لسه مش متاح في النسخة دي.</p>
        </div>
      </div>
      <p className={styles.scopeLine}>
        يوتيوب شغال من غير أي ربط. ولما المدرس ينشر قناة واتساب، هتلاقي لينك الانضمام على كارت المدرس تحت.
      </p>
    </Card>
  );
}


/* A title that mixes Arabic with a time («4:15») reorders the digits around the
   Arabic run: it printed as two stray numbers in the wrong order. Each run of
   digits is isolated as its own left-to-right piece, so the number keeps the
   shape it was written in. */
/**
 * A video title is the channel's own words, shown whole.
 *
 * It used to be cut at every number so each one could be isolated, which broke
 * a time inside a title («4:10» came out as «4 1»): chopping a title to fix its
 * direction damages the title. `dir="auto"` lets the browser read the whole
 * line, so nothing is cut and the RSS text arrives as it was written.
 */
function titleNodes(text: string) {
  return <span dir="auto">{text}</span>;
}



/* The id of the video behind a watch link, taken from the link itself: the feed
   hands a url, and the thumbnail belongs to the id inside it. */
function youtubeIdOf(url: string): string {
  const match = /(?:v=|youtu\.be\/|\/embed\/|\/shorts\/)([A-Za-z0-9_-]{11})/.exec(url ?? "");
  return match ? match[1] : "";
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/* «جديد» is a marker, not an action: two days at most, and never the colour of
   a button, so it cannot be read as something to press. */
const NEW_WINDOW_MS = 48 * 60 * 60 * 1000;

function TeacherCardView({ card, seenAt }: { card: TeacherWatchCard; seenAt: Record<string, string> }) {
  const latest = card.feed.latest;
  const lastSeen = seenAt[card.teacherId];
  const publishedMs = latest ? Date.parse(latest.publishedAt) : NaN;
  const isNew = Boolean(
    latest &&
      Number.isFinite(publishedMs) &&
      Date.now() - publishedMs <= NEW_WINDOW_MS &&
      (!lastSeen || publishedMs > Date.parse(lastSeen)),
  );

  return (
    <Card className={styles.teacherCard}>
      <div className={styles.teacherHead}>
        <TeacherAvatar card={card} />
        <div className={styles.teacherId}>
          <h3 className={styles.teacherName}>{card.nameAr}</h3>
          <div className={styles.pillRow}>
            <Pill variant="dashed">{card.subjectName}</Pill>
            <Pill>{card.brandName}</Pill>
            {isNew && <span className={styles.newBadge}>جديد</span>}
          </div>
        </div>
      </div>

      <section className={styles.cardSection}>
        <div className={styles.rowHead}>
          <span className={styles.rowTitle}>
            <Video size={16} /> آخر فيديو
          </span>

        </div>
        {card.feed.status === "ok" && latest ? (
          <a className={styles.videoRow} href={latest.url} target="_blank" rel="noreferrer">
            <span className={styles.thumbWrap}>
              {/* The video's own thumbnail, straight from the id in the feed:
                  a picture of the thing being linked, not a decoration. If it
                  does not load, the tile behind it stays the brand colour. */}
              <img
                className={styles.thumb}
                src={`https://i.ytimg.com/vi/${youtubeIdOf(latest.url || latest.videoId)}/hqdefault.jpg`}
                alt=""
                loading="lazy"
                referrerPolicy="no-referrer"
              />
              <span className={styles.playBadge} aria-hidden="true">
                <Play size={18} strokeWidth={2.2} fill="currentColor" />
              </span>
            </span>
            <span className={styles.videoText}>
              <span className={styles.videoTitle}>{titleNodes(cleanVideoTitle(latest.title))}</span>
              <span className={styles.videoMeta}>{relativeDay(latest.publishedAt)}</span>
            </span>
            <span className={styles.watchCta}>
              اتفرج
              <ArrowUpLeft size={15} />
            </span>
          </a>
        ) : (
          <p className={styles.unavailable}>
            مقدرتش أقرا القناة دلوقتي. مفيش فيديو معروض عشان ما نعرضش حاجة قديمة على إنها جديدة.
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
              <span>{card.nameAr}</span>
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
            المنصة مش ناشرة جدول. مفيش مواعيد نجيبها من غير ما نخترعها.{" "}
            <a className={styles.inlineLink} href={card.platform.url} target="_blank" rel="noreferrer">
              شوف منصة {card.platform.name}
            </a>
          </p>
        )}
      </section>

      {card.socials.length > 0 && (
        <div className={styles.pillRow}>
          {card.socials
            /* The platform's own page was printed twice: once as the schedule
               link and once as a pill beside it. One link to the platform. */
            .filter(
              (social) =>
                hostOf(social.url) !== hostOf(card.platform.url) &&
                /* «صفحة بسطتهالك» next to «منصة بسطتهالك» read as the same
                   button twice: the platform's own page wears the platform's
                   name, and it is already linked above. */
                !social.label.includes(card.platform.name),
            )
            .map((social) => (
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
  const { data: snapshot, isLoading, isError, refetch } = useBootstrap();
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
          message="مش قادرين نحمّل شاشتك دلوقتي. جرّب تاني."
          onRetry={() => void refetch()}
        />
      );
    }
    return (
      <div className={styles.stack}>
        <p className={styles.intro}>
          كل مدرس في مادة: قنواته، آخر اللي نزل، وتنبيه أول ما ينزل جديد. يوتيوب شغال من غير أي ربط.
        </p>

        <section className={styles.section}>
          <div className={styles.sectionHead}>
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

        <section className={styles.section}>
          <div className={styles.sectionHead}>
            <h2 className="t-h3">كروت المدرسين</h2>
            {watch.isFetching && <Loader2 size={16} className={styles.spin} />}
          </div>

          {watch.isError && (
            <p className={styles.unavailable}>
              مش قادرين نحمّل كروت المدرسين دلوقتي.{" "}
              <button type="button" className={styles.retry} onClick={() => void watch.refetch()}>
                جرّب تاني
              </button>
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
                  علّم إنك شفت آخر فيديو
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
                      <span>{titleNodes(cleanVideoTitle(card.feed.latest.title))}</span>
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

        <WhatsAppNotice />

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
                      {titleNodes(cleanVideoTitle(alert.title))}
                    </a>
                    <p className={styles.alertReason}>{alert.reasonAr}</p>
                  </div>
                );
              })}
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
