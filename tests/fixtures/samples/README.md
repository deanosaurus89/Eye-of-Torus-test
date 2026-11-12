# Test-only sample scans

`pruefplatte.stl.gz` and `freiform.stl.gz` are stored in git. They are excluded only from the Cursor app publish pack (`.cursorignore`), because of the upload size limit. Do not gitignore them and do not delete them from the repository.

If a local checkout is missing them, regenerate into this folder:

```bash
python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
```

Vitest cases that need these files skip when they are absent. With the committed files present, those cases run.
