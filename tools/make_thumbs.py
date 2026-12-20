#!/usr/bin/env python3
"""Make small, compressed copies of the Event, Portrait and Services photos.

The strip/grid and the Services panels show these small copies (media/thumbs/<name>.jpg);
the full-size photo only loads when someone taps a photo to enlarge it.
Run:  python3 tools/make_thumbs.py        (needs Pillow: pip install pillow)
Only missing or outdated copies are made, so it is quick to re-run.
"""
import json, os, sys
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LISTS = ["content/event-photos.json", "content/portrait-photos.json", "content/services.json"]
OUT = os.path.join(ROOT, "media", "thumbs")
LONG_EDGE, QUALITY = 1200, 72

os.makedirs(OUT, exist_ok=True)
made = skipped = 0
for lst in LISTS:
    path = os.path.join(ROOT, lst)
    if not os.path.exists(path):
        continue
    for p in json.load(open(path)):
        src = (p.get("img") or "").strip()
        if not src.startswith("/media/images/"):
            continue
        sp = os.path.join(ROOT, src.lstrip("/"))
        if not os.path.exists(sp):
            print("missing:", src); continue
        name = os.path.splitext(os.path.basename(src))[0]
        dp = os.path.join(OUT, name + ".jpg")
        if os.path.exists(dp) and os.path.getmtime(dp) >= os.path.getmtime(sp):
            skipped += 1; continue
        im = ImageOps.exif_transpose(Image.open(sp))
        if im.mode not in ("RGB",):
            im = im.convert("RGB")
        im.thumbnail((LONG_EDGE, LONG_EDGE), Image.LANCZOS)
        im.save(dp, "JPEG", quality=QUALITY, optimize=True, progressive=True)
        made += 1
print("made", made, "skipped", skipped)
