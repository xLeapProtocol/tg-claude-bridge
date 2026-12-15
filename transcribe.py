#!/usr/bin/env python3
"""Local speech-to-text with faster-whisper (English, Russian, or auto-detect).

One-shot:   .venv/bin/python transcribe.py <audio_path> [en|ru|auto]
Server:     .venv/bin/python transcribe.py --serve
            reads JSON lines {"path": ..., "lang": "en"|"ru"|"auto"} on stdin,
            writes JSON lines {"text": ..., "lang": ...} or {"error": ...}.
            The model stays loaded between requests, so dictation is quick.

WHISPER_MODEL (default "small") picks the model; "small" handles Russian far
better than "base" and still runs in a few seconds on a CPU. Models are
downloaded to ~/.cache/huggingface on first use.
"""
import json
import os
import sys

from faster_whisper import WhisperModel

MODEL = os.environ.get("WHISPER_MODEL", "small")
_model = None


def model():
    global _model
    if _model is None:
        _model = WhisperModel(MODEL, device="cpu", compute_type="int8",
                              cpu_threads=max(1, (os.cpu_count() or 4) - 2))
    return _model


def transcribe(path: str, lang: str = "auto") -> dict:
    language = lang if lang in ("en", "ru") else None
    segments, info = model().transcribe(
        path, language=language, beam_size=3, vad_filter=True,
        # Nudges punctuation/casing; bilingual so mixed speech stays readable.
        initial_prompt="Hello. Привет. Here is my message.")
    text = "".join(s.text for s in segments).strip()
    return {"text": text, "lang": info.language}


def serve():
    model()
    print(json.dumps({"ready": True, "model": MODEL}), flush=True)
    for line in sys.stdin:
        try:
            req = json.loads(line)
            out = transcribe(req["path"], req.get("lang", "auto"))
        except Exception as e:  # noqa: BLE001
            out = {"error": str(e)}
        print(json.dumps(out, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--serve":
        serve()
    elif len(sys.argv) > 1:
        r = transcribe(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else "auto")
        print(f"[lang={r['lang']}] {r['text']}" if r["text"] else "[no speech detected]")
    else:
        print(__doc__)
        sys.exit(1)
