# Test meshes

These gzipped meshes are tracked in this folder. Vitest and the browser checks load them from here.

| File | Role |
|---|---|
| `pruefplatte.stl.gz`, `freiform.stl.gz` | Scan-like parts used by the geometry tests. |
| `beispielteil.stl.gz` | Training block used by model-lock and the geometry tests. |
| `flansch.stl.gz` | Shaft and flange. Nominal data is `flansch.json`. |
| `inseldemo.stl.gz` | Island demo. |

Martin's private scans stay in `tests/fixtures/real/` and `private-testdata/`. Do not add those, or any reduced copy of them.
