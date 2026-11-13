"""Refresh byte sizes in public/samples/index.json.

The shipped list is the three parts already in that file (formdemo, multifeature,
cadsample). This script does not add the test-only meshes back into the menu.
"""
import json, os
d = "public/samples"
path = f"{d}/index.json"
items = json.load(open(path))
for it in items:
    p = os.path.join(d, it["file"])
    if os.path.exists(p):
        it["bytes"] = os.path.getsize(p)
json.dump(items, open(path, "w"), ensure_ascii=False, indent=1)
print([it["key"] for it in items])
