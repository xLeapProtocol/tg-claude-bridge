#!/usr/bin/env python3
"""Text-to-speech for the Mini App's call mode.

    python tts.py --serve      # JSON lines on stdin: {"text": "...", "out": "/path/base", "voice": "irina"}
                               # answers {"ok": true, "path": "...", "mime": "..."} or {"error": "..."}

Voices
  irina      Piper, offline (ru_RU-irina-medium; English text uses en_US-lessac-medium)
  svetlana   Microsoft Edge neural voice, online: ru-RU-SvetlanaNeural (English text: Ava Multilingual)
  indian     Microsoft Edge neural voice, online: en-IN-PrabhatNeural; Russian is transliterated
             to Latin so he reads it with a light Indian accent
  madhur     Microsoft Edge Hindi voice hi-IN-MadhurNeural; Russian is written in Devanagari,
             so it comes out with a strong Indian accent

The online voices send the text to Microsoft's speech service; they are used only when picked.
Piper voices live in ./voices (or $PIPER_VOICES):
  python -m piper.download_voices --data-dir voices ru_RU-irina-medium en_US-lessac-medium
"""
import asyncio
import json
import os
import re
import sys
import wave
import warnings

warnings.filterwarnings("ignore")

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE_DIR = os.environ.get("PIPER_VOICES", os.path.join(HERE, "voices"))
PIPER = {"ru": os.environ.get("PIPER_VOICE_RU", "ru_RU-irina-medium"),
         "en": os.environ.get("PIPER_VOICE_EN", "en_US-lessac-medium")}
EDGE = {"svetlana": {"ru": "ru-RU-SvetlanaNeural", "en": "en-US-AvaMultilingualNeural"},
        "indian": {"ru": "en-IN-PrabhatNeural", "en": "en-IN-PrabhatNeural"},
        "madhur": {"ru": "hi-IN-MadhurNeural", "en": "hi-IN-MadhurNeural"}}
# Voice tweaks: the Indian voice is pitched up (high male voice); override with MADHUR_PITCH, e.g. "+15Hz"
PROSODY = {"madhur": {"pitch": os.environ.get("MADHUR_PITCH", "+30Hz"), "rate": "+5%"}}
_loaded = {}

_TR = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюя",
               ["a", "b", "v", "g", "d", "ye", "yo", "zh", "z", "i", "y", "k", "l", "m", "n", "o", "p", "r",
                "s", "t", "u", "f", "kh", "ts", "ch", "sh", "shch", "", "y", "", "e", "yu", "ya"]))
_CONS = set("бвгджзклмнпрстфхцчшщ")


def translit(text: str) -> str:
    def word(w: str) -> str:
        out = []
        for i, c in enumerate(w):
            lo = c.lower()
            r = _TR.get(lo, c)
            if lo == "е" and i and w[i - 1].lower() in _CONS:
                r = "e"
            out.append(r.capitalize() if c.isupper() and r else r)
        return "".join(out)
    return re.sub(r"\w+", lambda m: word(m.group()), text)


# Russian -> Devanagari, read by a Hindi voice
C = {"б":"ब","в":"व","г":"ग","д":"द","ж":"झ","з":"ज़","й":"य","к":"क","л":"ल","м":"म","н":"न","п":"प","р":"र",
     "с":"स","т":"त","ф":"फ़","х":"ख़","ц":"त्स","ч":"च","ш":"श","щ":"श्च"}
V = {"а":("अ",""),"е":("ए","े"),"ё":("यो","्यो"),"и":("इ","ि"),"о":("ओ","ो"),"у":("उ","ु"),"ы":("इ","ि"),
     "э":("ए","े"),"ю":("यु","्यु"),"я":("या","्या")}
VIRAMA = "्"
def word(w):
    w = w.lower().replace("ь", "").replace("ъ", "")
    out, prev_cons = [], False
    for i, ch in enumerate(w):
        if ch in C:
            if prev_cons: out.append(VIRAMA)
            out.append(C[ch]); prev_cons = True
        elif ch in V:
            indep, sign = V[ch]
            if prev_cons:
                if ch == "а": pass                 # inherent vowel
                else: out.append(sign)
                if ch == "а" and i == len(w) - 1: out.append("ा")   # keep a final "а" audible
            else: out.append(indep)
            prev_cons = False
        else:
            if prev_cons and ch.isalpha(): out.append(VIRAMA)
            out.append(ch); prev_cons = False
    return "".join(out)
def devanagari(text):
    return re.sub(r"[а-яё]+", lambda m: word(m.group()), text, flags=re.I)


def lang_of(text: str) -> str:
    return "ru" if re.search(r"[а-яё]", text, re.I) else "en"


def piper(text: str, base: str) -> tuple[str, str]:
    lang = lang_of(text)
    if lang not in _loaded:
        from piper import PiperVoice
        _loaded[lang] = PiperVoice.load(os.path.join(VOICE_DIR, PIPER[lang] + ".onnx"))
    from piper import SynthesisConfig
    path = base + ".wav"
    with wave.open(path, "wb") as wf:
        _loaded[lang].synthesize_wav(text, wf, syn_config=SynthesisConfig(noise_scale=0.75, noise_w_scale=0.9))
    return path, "audio/wav"


def edge(text: str, base: str, voice: str) -> tuple[str, str]:
    import edge_tts
    lang = lang_of(text)
    if voice == "indian" and lang == "ru":
        text = translit(text)
    elif voice == "madhur" and lang == "ru":
        text = devanagari(text)
    path = base + ".mp3"
    asyncio.run(asyncio.wait_for(edge_tts.Communicate(text, EDGE[voice][lang], **PROSODY.get(voice, {})).save(path), timeout=30))
    if os.path.getsize(path) < 1000:
        raise RuntimeError("empty audio from edge-tts")
    return path, "audio/mpeg"


def synth(text: str, base: str, voice: str = "irina") -> tuple[str, str]:
    if voice in EDGE:
        try:
            return edge(text, base, voice)
        except Exception as e:  # offline / blocked: fall back to the local voice
            sys.stderr.write(f"edge-tts failed ({e}); using piper\n")
    return piper(text, base)


def serve():
    for line in sys.stdin:
        try:
            req = json.loads(line)
            path, mime = synth(req["text"], req["out"], req.get("voice") or "irina")
            res = {"ok": True, "path": path, "mime": mime}
        except Exception as e:  # keep serving
            res = {"error": f"{type(e).__name__}: {e}"}
        sys.stdout.write(json.dumps(res) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    if "--serve" in sys.argv:
        serve()
    else:
        args = [a for a in sys.argv[1:] if not a.startswith("--")]
        v = next((a.split("=", 1)[1] for a in sys.argv if a.startswith("--voice=")), "irina")
        print(synth(" ".join(args) or "Привет", "out", v))
