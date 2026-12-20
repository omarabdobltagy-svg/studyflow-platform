/**
 * Which lesson has a real video, and where it lives.
 *
 * The card must never wear a borrowed picture: the photograph on a card is the
 * frame of the video that lesson is actually taught from, keyed by the lesson's
 * own node id. The source id is not enough — one teacher's channel can feed
 * three different lessons, and the same picture on three cards is exactly what
 * he called out.
 *
 * The catalogue is collected lesson by lesson (7 of 137 matched as of
 * 2026-12-20; the rest have no lesson-by-lesson video published yet). A node
 * that is not here gets no frame and no branch: a card with nothing behind it
 * is honest, a card with a borrowed picture is not.
 */
export type LessonVideo = {
  videoId: string;
  /** The video's own title, as published. */
  title: string;
  /** The teacher whose channel carries it. */
  channel: string;
  durationSec: number | null;
};

export const LESSON_VIDEOS: Record<string, LessonVideo> = {
  node_HIS_U1_L1: {
    videoId: "mA61qt-JuV4",
    title: "ملخص شرح الدرس الاول في التاريخ الوطني",
    channel: "المؤرخ احمد عادل",
    durationSec: null,
  },
  node_HIS_U1_L2: {
    videoId: "eiVEbi3CbuY",
    title: "ملخص شرح الدرس التاني في التاريخ الوطني",
    channel: "المؤرخ احمد عادل",
    durationSec: null,
  },
  node_HIS_U2_L1: {
    videoId: "VkG-yalxaP4",
    title: "ملخص شرح الدرس الاول - الوحدة التانية",
    channel: "المؤرخ احمد عادل",
    durationSec: null,
  },
  node_HIS_U2_L2: {
    videoId: "WWfo_z_4HSw",
    title: "ملخص شرح الدرس التاني - الوحدة التانية",
    channel: "المؤرخ احمد عادل",
    durationSec: null,
  },
  node_HIS_U2_L3: {
    videoId: "FwAuy8AAwFM",
    title: "إزاي ثورة ٢٣ يوليو غيرت مصر؟",
    channel: "المؤرخ احمد عادل",
    durationSec: null,
  },
  node_HIS_U3_L1: {
    videoId: "Jr8UWcWxFPU",
    title: "شرح درس حركات التحرر ضد الاحتلال الفرنسي والإيطالي",
    channel: "أ. جمعة السيد",
    durationSec: null,
  },
  node_PROG_U1_L1: {
    videoId: "xUD_vxtH_dM",
    title: "الدرس الأول برمجة — تطور تكنولوجيا المعلومات والتحول الاجتماعي",
    channel: "برمجتهالك",
    durationSec: null,
  },
};

/** Two 16:9 frames, best first. Never hqdefault/sddefault: those are 4:3. */
const FRAMES = ["maxresdefault.jpg", "mqdefault.jpg"];

export function videoFor(nodeId: string): LessonVideo | null {
  return LESSON_VIDEOS[nodeId] ?? null;
}

/** The frame to try first, or null when the lesson has no video. */
export function thumbnailFor(nodeId: string): string | null {
  const video = videoFor(nodeId);
  return video ? `https://i.ytimg.com/vi/${video.videoId}/${FRAMES[0]}` : null;
}

/** The next frame to try when one fails, or null when there is nothing left. */
export function nextThumbnail(src: string | null): string | null {
  if (!src) return null;
  const at = FRAMES.findIndex((frame) => src.endsWith(`/${frame}`));
  if (at < 0 || at + 1 >= FRAMES.length) return null;
  return src.replace(/[^/]+$/, FRAMES[at + 1]);
}
