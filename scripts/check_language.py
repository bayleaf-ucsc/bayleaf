#!/usr/bin/env python3
"""Check retired BayLeaf terms in the public entry points and agent guides."""
import re
from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent
PUBLIC_COPY = (
    "README.md", "GETTING-STARTED.md", "PRIVACY.md", "SUPPORT.md", "USE-CASES.md",
    "landing/index.html", "landing/llms.txt", "sandbox/page.tsx",
    "sandbox/README.md", "api/README.md", "api/RETENTION.md", "api/sandbox-cli/SKILL.md",
    "api/src/apiReference.ts", "api/src/routes/docs.ts", "api/src/routes/llms.ts",
    "api/src/templates/dashboard.tsx", "api/src/templates/landing.tsx",
)
RETIRED = re.compile(
    r"\b(?:lanes?|facets?|credits|quotas?|asleep|sleeps?|vms?"
    r"|temporary (?:inference )?(?:tokens?|keys?)"
    r"|(?:personal|owner|ordinary)[ -](?:api[ -])?keys?)\b",
    re.IGNORECASE,
)
# Code examples, upstream fields and app-specific UI labels can use their own
# vocabulary. Check ambiguous words only in the disallowed BayLeaf senses.
CONTEXTUAL = re.compile(
    r"\b(?:Daytona (?:machine|provider)|sandbox machine|OpenRouter provider"
    r"|keyless Campus Pass|Campus Pass keyless)\b",
    re.IGNORECASE,
)


def main():
    problems = []
    for filename in PUBLIC_COPY:
        fence = False
        comment = False
        for number, line in enumerate((ROOT / filename).read_text().splitlines(), 1):
            if re.match(r"\s*(?:```|\$\{fence\})", line):
                fence = not fence
                continue
            stripped = line.strip()
            if stripped.startswith("/*"):
                comment = True
            if comment:
                comment = "*/" not in stripped
                continue
            if fence or stripped.startswith("//"):
                continue
            prose = re.sub(r"(?:`[^`]*`|\$\{bt\}.*?\$\{bt\})", "", line)
            for term in (*RETIRED.finditer(prose), *CONTEXTUAL.finditer(prose)):
                problems.append(f"{filename}:{number}: retired BayLeaf term: {term[0]}")
    print("\n".join(problems) or "public entry points use BayLeaf language")
    return int(bool(problems))


if __name__ == "__main__":
    raise SystemExit(main())
