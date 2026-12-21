# Teacher watch — live pull, preview-only channels

Base: `feature/integration` @ `b0fdc5c2`. Branch to create: `feature/mehwar-teacher-live-pull`.
Nothing here is deployed and nothing is pushed to a base branch.

## Apply order

1. `migrations/0008_teacher_feed_cache.sql` — the feed cache table.
2. `migrations/0009_teacher_channel_previews.sql` — adds `preview_only` and
   `unread_count` to `teacher_channel_posts`, and creates `teacher_watch_checks`
   (the record that a check happened and found nothing).
3. Worker files: `edge-worker/teacher-feed.ts`, `edge-worker/teacher-watch-api.ts`.
4. Shared types: `shared/teacher-watch.ts`.
5. Optional data: `node scripts/ingest-teacher-posts.mjs export.json > posts.sql`.

## What the screen shows

- YouTube is the full source: RSS, cleaned title for display, original kept in the link.
- WhatsApp is preview-only. A channel list shows the last post, when it arrived,
  the first ~150 characters, and the unread count. `previewOnly` on the feed and
  `truncated` on the item are set from the stored `preview_only` flag, so the
  screen can say the text is cut instead of pretending it is the whole post.
- A check with no new post is a result: `teacher_watch_checks` stores
  `no_new_post` / `new_post` / `source_unavailable` with a time and a note, and
  the API returns today's `checks` alongside the cards. The card can then say
  «دخلت الساعة كذا، آخر بوست في القناة من كذا، مفيش جديد» instead of going quiet.
- Fresh on open, cached for 10 minutes (one RSS round trip per teacher; the feed
  is small and teachers post a few times a week, so 10 minutes keeps the card
  current without hammering YouTube). On a source failure the card keeps its
  last known item marked with its own timestamp, and never shows old content as
  new: `fetchedAt` stays older than `generatedAt` and `stale` is true.

## What is out of reach, said plainly

The full text of a WhatsApp channel post cannot be read. Only the channel list
preview is available; opening a channel post does not work. So the app never
claims to hold the post, only the preview, and the preview is labelled as such.

## Tests

`vitest run edge-worker/teacher-feed.test.ts edge-worker/teacher-preview.test.ts`
— 13 tests, all passing (feed parsing, cache age, stale handling, preview
mapping, clipping, channel ids).
