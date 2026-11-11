# Test-only sample scans

`pruefplatte.stl.gz` and `freiform.stl.gz` are not stored in git (Cursor app publish size limit).

Regenerate into this folder:

```bash
python3 scripts/make_scan_parts.py tests/fixtures/samples pruefplatte freiform
```

Vitest cases that need these files skip when they are absent.
