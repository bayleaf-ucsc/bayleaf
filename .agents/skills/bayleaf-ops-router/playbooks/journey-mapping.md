---
description: Create or maintain a BayLeaf journey map and its need-anchored tests.
status: rough
last-reviewed: 2026-11-29
---

# Journey mapping

1. Read `JOURNEYS.md`, `LANGUAGE.md` and the nearest existing map. Start in
   order: **world** (what people are trying to do), **factions** (who can act,
   under what authority), **literacy** (what they need to know), **terrain**
   (where they go and which trust roots, stores or credentials they cross).
2. Trace the ordinary path and a failed or refused path. Check live contracts,
   source and test observations as available. Mark documentary readings `?`
   when behavior has not been checked; use `gap` for a missing need and `ok`
   only with evidence. Name what evidence covers.
3. Give the surface map entrances, returns, exits and an **Upward** section
   for observations that change the platform map. Use permanent semantic
   story slugs; preserve old IDs when renaming a heading or retiring a story.
   Cite related stories as `prefix:slug`. Register new maps in
   `scripts/check_journeys.py`.
4. Test a person's observable outcome at its normal entry point. For a
   refusal, assert the reason and the way forward. Cite the story in the
   test. Label existing assertions on incidental HTML, limits, or transport
   choices `pin:` when they protect a current implementation rather than a need.
5. Keep procedure current and put dated runs under the surface's `evidence/`.
   Run `python3 scripts/check_journeys.py` and the relevant suites. Update
   story statuses to match the scope of what the suites establish.
