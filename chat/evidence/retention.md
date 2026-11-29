# Chat retention rollout

Historical evidence moved from [`RETENTION.md`](../RETENTION.md).
Paths in the original notes are relative to that document.

**Initial enforcement (2026-10-18 Pacific):** a read-only inventory found 11
eligible ordinary accounts without stored profile content, saved settings, or
group memberships. With operator approval and no extra rollout grace period,
the account phase deleted those 11 accounts. A complete post-run inventory
confirmed their absence and a reduction from 595 to 584 accounts. No identifying
details are recorded in this public policy.

### 2a. Sunrise Grace Period

The retention policy was announced on **April 28, 2026**. Existing
conversations were treated as active on at least that date, giving every user
a full 90-day window to export their data. This one-time grace period expired
on **July 27, 2026**. The cleanup job no longer contains sunrise logic or reads
`RETENTION_SUNRISE`; inactivity is measured directly from `updated_at`.

Users were notified via email on April 28, 2026, with instructions to export
via Settings > Data Controls > Export Chats.
