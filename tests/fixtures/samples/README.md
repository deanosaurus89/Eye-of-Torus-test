# Test scans

`pruefplatte.stl.gz` and `freiform.stl.gz` are tracked in this folder.

| File | Role |
|---|---|
| `pruefplatte.stl.gz`, `freiform.stl.gz` | Scan-like parts used by the geometry tests. |
| `flansch.json` | Nominal data for the flange. The mesh is `public/samples/flansch.stl.gz`. |

`beispielteil.stl.gz`, `flansch.stl.gz` and `inseldemo.stl.gz` are tracked under `public/samples/`. The browser checks look in this folder first, then in `public/samples/`.

Martin's private scans stay in `tests/fixtures/real/` and `private-testdata/`. Do not add those, or any reduced copy of them.
