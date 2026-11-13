# Test-only sample scans

`pruefplatte.stl.gz` and `freiform.stl.gz` are **not** stored in git. They are local fixtures (about 13 MB each). The publish pack includes every tracked file, and `.cursorignore` does not remove them from that pack, so they must stay untracked. Do not `git add` them.

If this folder does not contain them, regenerate:

```bash
python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
```

Vitest cases that need these files skip when they are absent. With the committed files present, those cases run.
