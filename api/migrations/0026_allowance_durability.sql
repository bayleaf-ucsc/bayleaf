-- Crash-safe dollar allowances (issue #194 follow-up). Additive only: apply
-- before deploying the Worker that reads these columns and tables.

-- Reset redemption gets a durable operation identity. `claim_id` names one
-- redemption attempt; the AccountAllowance object keeps a receipt under the same
-- id, so a retried or reconciled claim applies at most once. `applied_at` is set
-- once the meters are known to have been emptied. A claimed row without it is an
-- interrupted redemption, which the daily reconciler settles either way.
ALTER TABLE quota_resets ADD COLUMN claim_id TEXT;
ALTER TABLE quota_resets ADD COLUMN applied_at INTEGER;
-- Redemptions made before this migration completed in one request.
UPDATE quota_resets SET applied_at = redeemed_at WHERE redeemed_at IS NOT NULL;
CREATE UNIQUE INDEX quota_resets_claim ON quota_resets(claim_id) WHERE claim_id IS NOT NULL;
CREATE INDEX quota_resets_unapplied ON quota_resets(redeemed_at)
  WHERE redeemed_at IS NOT NULL AND applied_at IS NULL;

-- Account retirement erases the meter object only if it still belongs to the
-- retired account generation, so a person who signs up again at the same email
-- before the erase is retried keeps their own new meters.
ALTER TABLE user_retention_outbox ADD COLUMN allowance_generation TEXT;

-- The latest time (epoch ms) any Worker saw ALLOWANCES_ENABLED off. When the
-- flag comes back on, an account whose meters predate this value takes a fresh
-- counter reading instead of charging spend made while metering was off.
CREATE TABLE allowance_epoch (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  disabled_seen_at INTEGER NOT NULL
);

-- Anonymous daily counts of deferred settlement reads that ran late, were
-- retried, were skipped or failed. No email, key hash, account or request id:
-- only the UTC day, the outcome and a count. Kept 90 days.
CREATE TABLE allowance_settlements (
  day TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('overdue', 'retried', 'skipped', 'failed')),
  n INTEGER NOT NULL CHECK (n >= 0),
  PRIMARY KEY (day, outcome)
);
