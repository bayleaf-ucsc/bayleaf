-- Apply before the Worker. Leave older approvals unbound: the current key
-- may already differ from the approved one. Polling treats NULL as expired.
ALTER TABLE claim_codes ADD COLUMN approved_token_hash TEXT;
