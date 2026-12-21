-- Whose data is this account's plan allowed to use?
--
-- The plan carries one student's own book: the paused Arabic subject, the branch
-- cursors, the captured lectures. That belongs to the account it was recorded
-- from, and to nobody else. The seed flag could not answer this — four
-- registered accounts carry a seeded state and the account this data belongs to
-- does not — so the answer lives here, as a fact about the account, instead of
-- as an id inside the planner.
--
-- Default 0: an account is not personal until this row says so. A database that
-- has not run this migration reads undefined, which is also 0.
ALTER TABLE accounts ADD COLUMN personal_scope INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_accounts_personal_scope ON accounts (personal_scope);

-- The account the seed constants in core/seed/omar-progress.ts describe.
UPDATE accounts SET personal_scope = 1 WHERE id = 'u_c06f671284584e6a';
