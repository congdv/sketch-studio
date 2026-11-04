"""Sketch Studio voice worker: keeps F5-TTS loaded and speaks one sentence per request.

Protocol (JSON lines): stdin {"id", "ref", "refText", "text", "speed", "out"} -> stdout {"id", "ok"[, "error"]}.
Run with the Python that has f5-tts installed (F5_TTS_PYTHON). Device override: F5_DEVICE=cpu|mps.
"""
import json
import os
import sys

# Replies go to a private copy of stdout; library output (tqdm, info) is sent to stderr.
proto = os.fdopen(os.dup(1), "w", buffering=1)
os.dup2(2, 1)

from f5_tts.api import F5TTS  # noqa: E402

tts = F5TTS(device=os.environ.get("F5_DEVICE") or None)
proto.write(json.dumps({"ready": True}) + "\n")

for line in sys.stdin:
    try:
        req = json.loads(line)
    except ValueError:
        continue
    try:
        tts.infer(
            ref_file=req["ref"],
            ref_text=req.get("refText", ""),
            gen_text=req["text"],
            speed=float(req.get("speed", 1.0)),
            file_wave=req["out"],
            show_info=lambda *args, **kwargs: None,
        )
        proto.write(json.dumps({"id": req["id"], "ok": True}) + "\n")
    except Exception as error:  # report, keep the model loaded for the next sentence
        proto.write(json.dumps({"id": req.get("id"), "ok": False, "error": str(error)[:500]}) + "\n")
