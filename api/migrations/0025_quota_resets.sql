-- Allowance resets (issue #194, part 4). Operators grant them with
-- scripts/grant-resets.mjs; only the person redeems one, on the API dashboard,
-- which empties both of their dollar meters (AccountAllowance). Timestamps are
-- UTC epoch seconds. Rows stay as the audit log of grants, redemptions and
-- expiries while the account exists; account retirement deletes them.
-- No foreign key to users: a course roster may be granted before first sign-in.
-- `reason` is operator-only and is never shown to the person or the API.
CREATE TABLE quota_resets (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  granted_by TEXT NOT NULL,
  reason TEXT,
  granted_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  redeemed_at INTEGER,
  expired_at INTEGER,
  CHECK (expires_at > granted_at),
  CHECK (redeemed_at IS NULL OR expired_at IS NULL)
);

-- A person's active resets, soonest expiry first (redemption order, /usage, dashboard).
CREATE INDEX quota_resets_active_by_email ON quota_resets(email, expires_at, granted_at, id)
  WHERE redeemed_at IS NULL AND expired_at IS NULL;

-- The daily sweep that marks unredeemed resets expired.
CREATE INDEX quota_resets_expiry_sweep ON quota_resets(expires_at)
  WHERE redeemed_at IS NULL AND expired_at IS NULL;

-- Account retirement also erases the person's AccountAllowance Durable Object.
-- The outbox keeps it by its opaque object id (hex), never the email, and
-- retries until the erase is confirmed.
ALTER TABLE user_retention_outbox ADD COLUMN allowance_object TEXT;
