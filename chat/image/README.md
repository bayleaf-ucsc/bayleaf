# BayLeaf Chat image

The production image for BayLeaf Chat: the pinned upstream Open WebUI standard
image plus BayLeaf's hash-guarded startup patch. `../release.py deploy open-webui`
builds `chat/image/Dockerfile` locally with the repository root as context and
deploys it from public GHCR (see `../AGENTS.md` and `../DESIGN.md` §1). Moved here from `telemetry/otlp/`, where native metrics
first required a BayLeaf-built image (#112).

| File | Role |
|---|---|
| `Dockerfile` | Immutable upstream base digest; copies the files below and patches at build |
| `startup_patch.py` | Container entrypoint: version, environment and source guards, including the pinned OAuth domain-refusal text patch, then execs OWUI. Never starts OWUI after a failed check |
| `source_policy.py`, `runtime.py` | Telemetry source minimization and exporter runtime installed into OWUI |
| `browser_assets.py` | Installs the optional Chat browser-arrival gate from `telemetry/browser/` |
| `upstream/` | Exact, SHA-256-pinned copies of the OWUI release files the patch edits (`SOURCE.json`) |

`upstream/requirements.txt` and `upstream/pyproject.toml` are OWUI's own
dependency pins, so GitHub reports their advisories as Dependabot alerts. They
describe what Chat runs, but they change only with an OWUI release (or a
deliberate BayLeaf override in this Dockerfile). Triage them per OWUI upgrade.

Local checks: `python3 -m unittest discover -s chat/image -p 'test_*.py'`.
Telemetry qualification harnesses also live in `telemetry/otlp/`.

Set `BAYLEAF_QUALIFICATION_OUTPUT` to an existing private temporary directory
when requalifying a new release, so generated proofs do not overwrite historical
evidence. See [v0.13.5 qualification](UPGRADE-0.13.5.md),
[v0.13.3 qualification](UPGRADE-0.13.3.md),
[v0.13.0 qualification](UPGRADE-0.13.0.md) and the previous
[v0.12.4 qualification](UPGRADE-0.12.4.md).

```bash
python3 -m unittest discover -s chat/image -p 'test_browser_assets.py'
uv run --python 3.12 --locked --script telemetry/otlp/qualify_startup.py
docker build -f chat/image/Dockerfile -t bayleaf-chat:local .
```
