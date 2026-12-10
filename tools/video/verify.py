"""Check that every tutorial has a playable video, five narrations and subtitles."""
import json
import os
import subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
FFPROBE = os.path.join(ROOT, ".tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffprobe.exe")
LANGS = ["en", "hi", "kn", "te", "ta"]

spec = json.load(open(os.path.join(HERE, "spec.json"), encoding="utf-8"))
timings = json.load(open(os.path.join(HERE, "timings.json"), encoding="utf-8"))


def dur(path):
    r = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
    return float(r.stdout.strip() or 0)


bad = 0
for t in spec:
    tid = t["id"]
    tm = timings.get(tid)
    video = os.path.join(ROOT, "assets/tutorials", tid + ".mp4")
    problems = []
    if not os.path.exists(video):
        problems.append("no video")
    else:
        vd = dur(video)
        if abs(vd - tm["seconds"]) > 0.6:
            problems.append(f"video {vd:.1f}s != {tm['seconds']:.1f}s")
    for lang in LANGS:
        a = os.path.join(ROOT, "assets/tutorials/audio", f"{tid}.{lang}.mp3")
        s = os.path.join(ROOT, "assets/tutorials/subs", f"{tid}.{lang}.vtt")
        if not os.path.exists(a):
            problems.append("no audio " + lang)
        elif abs(dur(a) - tm["seconds"]) > 0.8:
            problems.append(f"audio {lang} {dur(a):.1f}s")
        if not os.path.exists(s):
            problems.append("no subs " + lang)
    if problems:
        bad += 1
        print(tid, "->", ", ".join(problems))
print("checked", len(spec), "tutorials,", bad, "with problems")
