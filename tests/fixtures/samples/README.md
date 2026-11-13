# Test-only sample scans

These gzipped meshes are **not** stored in git. The publish pack includes every tracked file, and `.cursorignore` does not remove them from that pack, so they must stay untracked. Do not `git add` them.

| File | Role |
|---|---|
| `pruefplatte.stl.gz`, `freiform.stl.gz` | Scan-like parts. Regenerate with `python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform`. |
| `flansch.stl.gz` | Shaft/flange. Nominal data is the tracked `flansch.json`. |
| `inseldemo.stl.gz` | Islands demo. Regenerate with `python3 scripts/make_islanddemo.py tests/fixtures/samples`. |
| `beispielteil.stl.gz` | Training block used by model-lock and the geometry tests. Regenerate with `python3 scripts/make_sample.py tests/fixtures/samples`, then gzip. |

`flansch.json` is tracked (it is small). The `.stl.gz` files are not. Vitest skips a case when its mesh is absent. With the local files present, those cases run. model-lock loads `beispielteil.stl.gz` from this folder and does not change its baselines.

If this folder does not contain them, regenerate:

```bash
python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
```

Vitest cases that need these files skip when they are absent. With the committed files present, those cases run.
