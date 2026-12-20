/**
 * Which lesson has a real video, and where it lives.
 *
 * The card must never wear a borrowed picture: the photograph on a card is the
 * thumbnail of the video that lesson is actually taught from, keyed by the
 * lesson's own node id. The source id is not enough — one teacher's channel can
 * feed three different lessons, and the same picture on three cards is exactly
 * what he called out.
 *
 * The catalogue is still being collected. This table is its first two rows, and
 * it is data: adding a lesson is a line here, not a change to the card.
 */
export const LESSON_VIDEOS: Record<string, string> = {
  node_HIS_U2_L2: "WWfo_z_4HSw",
  node_HIS_U2_L3: "FwAuy8AAwFM",
};

/** Two 16:9 frames, best first. Never hqdefault/sddefault: those are 4:3. */
const FRAMES = ["maxresdefault.jpg", "mqdefault.jpg"];

export function videoIdFor(nodeId: string): string | null {
  return LESSON_VIDEOS[nodeId] ?? null;
}

/** The frame to try first, or null when the lesson has no video. */
export function thumbnailFor(nodeId: string): string | null {
  const id = videoIdFor(nodeId);
  return id ? `https://i.ytimg.com/vi/${id}/${FRAMES[0]}` : null;
}

/** The next frame to try when one fails, or null when there is nothing left. */
export function nextThumbnail(src: string | null): string | null {
  if (!src) return null;
  const at = FRAMES.findIndex((frame) => src.endsWith(`/${frame}`));
  if (at < 0 || at + 1 >= FRAMES.length) return null;
  return src.replace(/[^/]+$/, FRAMES[at + 1]);
}
