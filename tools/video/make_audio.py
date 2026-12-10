"""Generate real AI voiceovers (edge-tts neural voices) for every tutorial.

For each tutorial and language, one MP3 per step is synthesized, padded to the
step length, and joined into a single narration track that matches the video
timeline exactly. Also writes WebVTT subtitles and timings.json.
"""
import asyncio
import json
import os
import subprocess
import sys

import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
FFMPEG = os.path.join(ROOT, ".tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe")
FFPROBE = os.path.join(ROOT, ".tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffprobe.exe")
OUT = os.path.join(ROOT, "assets/tutorials")
AUDIO = os.path.join(OUT, "audio")
SUBS = os.path.join(OUT, "subs")
TMP = os.path.join(HERE, "tmp_audio")

LANGS = ["en", "hi", "kn", "te", "ta"]
VOICES = {
    "en": "en-IN-NeerjaNeural",
    "hi": "hi-IN-SwaraNeural",
    "kn": "kn-IN-SapnaNeural",
    "te": "te-IN-ShrutiNeural",
    "ta": "ta-IN-PallaviNeural",
}
RATE = "-8%"  # a little slower for elderly listeners
MIN_STEP = 6.0
GAP = 0.8

spec = json.load(open(os.path.join(HERE, "spec.json"), encoding="utf-8"))
i18n = json.load(open(os.path.join(HERE, "i18n.json"), encoding="utf-8"))

for d in (AUDIO, SUBS, TMP):
    os.makedirs(d, exist_ok=True)

sem = asyncio.Semaphore(2)


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True)


def duration(path):
    r = run([FFPROBE, "-v", "error", "-show_entries", "format=duration",
             "-of", "default=nw=1:nk=1", path])
    return float(r.stdout.strip())


async def synth(text, lang, path):
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        return
    async with sem:
        for attempt in range(8):
            try:
                comm = edge_tts.Communicate(text, VOICES[lang], rate=RATE)
                await comm.save(path)
                if os.path.exists(path) and os.path.getsize(path) > 1000:
                    return
            except Exception as exc:  # noqa: BLE001
                print("  tts retry", lang, attempt + 1, exc, flush=True)
                await asyncio.sleep(3 * (attempt + 1))
        raise RuntimeError("tts failed: " + path)


def step_texts(t, lang):
    if lang == "en":
        return t["steps"]
    pack = i18n.get(lang, {}).get(t["id"])
    if not pack:
        return t["steps"]
    # Never send an empty line to the voice service.
    return [s if s.strip() else t["steps"][i] for i, s in enumerate(pack["steps"])]


async def main():
    timings = {}
    for t in spec:
        tid = t["id"]
        texts = {lang: step_texts(t, lang) for lang in LANGS}
        jobs = []
        for lang in LANGS:
            for i, text in enumerate(texts[lang]):
                jobs.append(synth(text, lang, os.path.join(TMP, f"{tid}_{lang}_{i}.mp3")))
        await asyncio.gather(*jobs)

        # One shared timeline: each step is long enough for the slowest language.
        step_len = []
        for i in range(len(t["steps"])):
            longest = max(duration(os.path.join(TMP, f"{tid}_{l}_{i}.mp3")) for l in LANGS)
            need = longest + GAP
            step_len.append(max(MIN_STEP, round(need * 2 + 0.499) / 2))

        total = sum(step_len)
        timings[tid] = {"steps": step_len, "seconds": total}
        with open(os.path.join(HERE, "timings.json"), "w", encoding="utf-8") as fh:
            json.dump(timings, fh, indent=2)

        for lang in LANGS:
            parts = []
            for i, length in enumerate(step_len):
                src = os.path.join(TMP, f"{tid}_{lang}_{i}.mp3")
                dst = os.path.join(TMP, f"{tid}_{lang}_{i}_pad.mp3")
                r = run([FFMPEG, "-y", "-v", "error", "-i", src,
                         "-af", f"apad=whole_dur={length}",
                         "-t", f"{length}", "-ar", "24000", "-ac", "1",
                         "-c:a", "libmp3lame", "-b:a", "48k", dst])
                if r.returncode != 0:
                    print(r.stderr, flush=True)
                    raise RuntimeError("pad failed " + dst)
                parts.append(dst)
            listfile = os.path.join(TMP, f"{tid}_{lang}.txt")
            with open(listfile, "w", encoding="utf-8") as fh:
                for p in parts:
                    fh.write("file '" + p.replace("\\", "/") + "'\n")
            out = os.path.join(AUDIO, f"{tid}.{lang}.mp3")
            r = run([FFMPEG, "-y", "-v", "error", "-f", "concat", "-safe", "0",
                     "-i", listfile, "-c", "copy", out])
            if r.returncode != 0:
                print(r.stderr, flush=True)
                raise RuntimeError("concat failed " + out)

            # Subtitles in the same language, timed to the same steps.
            cues = []
            start = 0.0
            for i, length in enumerate(step_len):
                end = start + length
                cues.append(f"{vtt_time(start)} --> {vtt_time(end)}\n{texts[lang][i]}\n")
                start = end
            with open(os.path.join(SUBS, f"{tid}.{lang}.vtt"), "w", encoding="utf-8") as fh:
                fh.write("WEBVTT\n\n" + "\n".join(cues))

        print(f"{tid}: {total:.1f}s steps={step_len}", flush=True)

    with open(os.path.join(HERE, "timings.json"), "w", encoding="utf-8") as fh:
        json.dump(timings, fh, indent=2)
    print("ALL AUDIO DONE", flush=True)


def vtt_time(seconds):
    ms = int(round(seconds * 1000))
    h, ms = divmod(ms, 3600000)
    m, ms = divmod(ms, 60000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d}.{ms:03d}"


if __name__ == "__main__":
    asyncio.run(main())
