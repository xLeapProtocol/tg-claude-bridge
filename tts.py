#!/usr/bin/env python3
"""Offline text-to-speech for the Mini App's call mode (Piper).

    python tts.py --serve      # JSON lines on stdin: {"text": "...", "out": "/path.wav", "lang": "ru"|"en"|""}
                               # answers {"ok": true} or {"error": "..."} per line

Voices live in ./voices (or $PIPER_VOICES): ru_RU-irina-medium and en_US-lessac-medium by default;
download them with  python -m piper.download_voices --data-dir voices ru_RU-irina-medium en_US-lessac-medium
"""
import json
import os
import re
import sys
import wave
import warnings

warnings.filterwarnings("ignore")

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE_DIR = os.environ.get("PIPER_VOICES", os.path.join(HERE, "voices"))
VOICES = {"ru": os.environ.get("PIPER_VOICE_RU", "ru_RU-irina-medium"),
          "en": os.environ.get("PIPER_VOICE_EN", "en_US-lessac-medium")}
_loaded = {}


def voice(lang: str):
    if lang not in _loaded:
        from piper import PiperVoice
        _loaded[lang] = PiperVoice.load(os.path.join(VOICE_DIR, VOICES[lang] + ".onnx"))
    return _loaded[lang]


def synth(text: str, out: str, lang: str = ""):
    if lang not in VOICES:
        lang = "ru" if re.search(r"[а-яё]", text, re.I) else "en"
    with wave.open(out, "wb") as wf:
        voice(lang).synthesize_wav(text, wf)


def serve():
    for line in sys.stdin:
        try:
            req = json.loads(line)
            synth(req["text"], req["out"], req.get("lang") or "")
            res = {"ok": True}
        except Exception as e:  # keep serving
            res = {"error": f"{type(e).__name__}: {e}"}
        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    if "--serve" in sys.argv:
        serve()
    else:
        synth(" ".join(a for a in sys.argv[1:] if not a.startswith("--")) or "Привет", "out.wav")
