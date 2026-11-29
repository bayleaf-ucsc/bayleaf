#!/usr/bin/env python3
"""Check that journey-map citations resolve (see JOURNEYS.md, "Story identifiers").

Each map defines stories as bullets beginning `- **slug**` (Pouch also keeps frozen
positional IDs such as `- D10 ok:`). A citation is `<prefix>:<id>` anywhere in a
map. The check fails on citations of a defined prefix whose id is not defined, and
on slugs defined twice in one map. Files in CITING are checked for citations only.
Prefixes in EXTERNAL name maps in other repositories; their slugs are vendored as
one-per-line lists refreshed with the dependency. Run from the repository root:

    python3 scripts/check_journeys.py
    git -C ../lathe show <commit>:JOURNEYS.md | python3 scripts/check_journeys.py --extract-slugs
"""
import re
import sys
from pathlib import Path

MAPS = {
    "journey": "JOURNEYS.md",
    "chat": "chat/JOURNEYS.md",
    "api": "api/JOURNEYS.md",
    "sandbox": "sandbox/JOURNEYS.md",
    "inbox": "inbox/JOURNEYS.md",
    "rooms": "rooms/JOURNEYS.md",
    "pouch": "pouch/JOURNEYS.md",
    "landing": "landing/JOURNEYS.md",
    "commons": "commons/JOURNEYS.md",
}
# Upstream maps, as vendored slug lists (comments start with #).
EXTERNAL = {
    "lathe": "chat/tools/lathe/journeys.slugs",
}
# Other files that cite stories but define none.
CITING = [
    "LANGUAGE.md", "api/scripts/test-campus-pass.mjs", "api/scripts/test-docs.mjs",
    "api/scripts/harness-grants.mjs", "sandbox/test-worker.mjs", "api/scripts/test-sandbox-policy.mjs",
    "pouch/test/boot-browser.mjs", "pouch/test/controlplane-node.mjs", "chat/test_rate_limit_filter.py",
    "chat/image/test_oauth_border.py",
]
SLUG = re.compile(r"^\s*- (?:~~)?\*\*([a-z0-9][a-z0-9-]*)\*\*", re.M)
POSITIONAL = re.compile(r"^\s*- ([A-Z]{1,3}[0-9]+[a-z]?) ", re.M)
# Capture the whole candidate (including stray - or _) so a typo cannot hide behind a valid prefix.
CITE = re.compile(r"\b(" + "|".join([*MAPS, *EXTERNAL]) + r"):([A-Za-z0-9][A-Za-z0-9_-]*)")


def main() -> int:
    root = Path(__file__).resolve().parent.parent
    defined, problems = {}, []
    for prefix, rel in MAPS.items():
        text = (root / rel).read_text()
        slugs = SLUG.findall(text)
        for dup in sorted({s for s in slugs if slugs.count(s) > 1}):
            problems.append(f"{rel}: slug defined twice: {dup}")
        defined[prefix] = set(slugs) | set(POSITIONAL.findall(text))
    for prefix, rel in EXTERNAL.items():
        lines = (root / rel).read_text().splitlines()
        defined[prefix] = {l.strip() for l in lines if l.strip() and not l.startswith("#")}
    for rel in [*MAPS.values(), *CITING]:
        for n, line in enumerate((root / rel).read_text().splitlines(), 1):
            for cprefix, cid in CITE.findall(line):
                if cid not in defined[cprefix]:
                    problems.append(f"{rel}:{n}: unresolved {cprefix}:{cid}")
    print("\n".join(problems) or "all journey citations resolve")
    return 1 if problems else 0


if __name__ == "__main__":
    if sys.argv[1:] == ["--extract-slugs"]:
        print("\n".join(sorted(set(SLUG.findall(sys.stdin.read())))))
        sys.exit(0)
    sys.exit(main())
