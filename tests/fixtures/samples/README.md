# Test meshes

These gzipped meshes are **not** stored in git (see `.gitignore`). Keep them untracked. Do not `git add` them. Vitest and the browser checks load them from here when the file is present, and skip when it is absent.

| File | Role |
|---|---|
| `pruefplatte.stl.gz`, `freiform.stl.gz` | Scan-like parts used by the geometry tests. Regenerate with `python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform`. |
| `beispielteil.stl.gz` | Training block used by model-lock and the geometry tests. Regenerate with `python3 scripts/make_sample.py tests/fixtures/samples`, then gzip. |
| `flansch.stl.gz` | Shaft and flange. Nominal data is the tracked `flansch.json`. |
| `inseldemo.stl.gz` | Island demo. Regenerate with `python3 scripts/make_islanddemo.py tests/fixtures/samples`. |

`flansch.json`, `freiform.json`, `pruefplatte.json` and the thumbnails in this folder are tracked. Martin's private scans stay in `tests/fixtures/real/` and `private-testdata/`. Do not add those, or any reduced copy of them.
