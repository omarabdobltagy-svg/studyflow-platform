-- What the student agreed to, and when his free fortnight ends.
--
-- Two facts about an account that used to live only in a checkbox on a screen:
--   consent  — he accepted the terms and privacy text, and a guardian agreed for
--              him. Both are recorded with the version they accepted, because a
--              consent you cannot date and cannot name is not a record.
--   trial    — the first fourteen days are free. The end date is written once,
--              at sign-up, and never recomputed from "now", so a trial cannot
--              restart by reopening the app.
--
-- A NULL terms_version is an account from before this existed: it is treated as
-- "has not accepted v1" and is asked once, on its next visit. Nothing here locks
-- an account out by itself.

ALTER TABLE accounts ADD COLUMN terms_version TEXT;
ALTER TABLE accounts ADD COLUMN terms_accepted_at TEXT;
ALTER TABLE accounts ADD COLUMN guardian_consent_at TEXT;
-- The guardian's own number, when the student gave one. Kept so a request from
-- that number can be recognised later; never shown back in full.
ALTER TABLE accounts ADD COLUMN guardian_phone TEXT;

-- The free window. NULL means "no trial recorded" (an account from before this
-- migration); sign-up fills it for every new account.
ALTER TABLE accounts ADD COLUMN trial_ends_at TEXT;

-- Waiting for a track that does not exist yet ("الثانوية العامة" / "نظام تاني").
-- A student who is not on the served track registers, and waits inside the
-- product instead of being turned away at the door.
ALTER TABLE accounts ADD COLUMN waitlist_track TEXT;
ALTER TABLE accounts ADD COLUMN waitlist_since TEXT;
