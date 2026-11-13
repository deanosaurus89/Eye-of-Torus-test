# Test-only sample scans

`pruefplatte.stl.gz` and `freiform.stl.gz` stay committed on `main`.

For Cursor app publish, the pack upload limit requires them out of the git index on the publish branch (`.cursorignore` alone does not shrink the pack for tracked files). They remain on disk after `git rm --cached` so local vitest can still run; regenerate if missing:

```bash
python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
```

Vitest cases that need these files skip when they are absent.
