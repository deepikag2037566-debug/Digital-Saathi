"""Fill any empty translated string with a fresh translation."""
import json, os, time, urllib.parse, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
PATH = os.path.join(HERE, "i18n.json")


def gtranslate(text, tl):
    url = "https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=" + tl + "&dt=t"
    for attempt in range(4):
        try:
            req = urllib.request.Request(
                url,
                data=urllib.parse.urlencode({"q": text}).encode(),
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            with urllib.request.urlopen(req, timeout=30) as res:
                data = json.loads(res.read().decode())
            out = "".join(p[0] for p in (data[0] or []) if p and p[0])
            if out.strip():
                return out.strip()
        except Exception as exc:  # noqa: BLE001
            print("retry", attempt + 1, exc)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("translate failed")


data = json.load(open(PATH, encoding="utf-8"))
spec = {t["id"]: t for t in json.load(open(os.path.join(HERE, "spec.json"), encoding="utf-8"))}

for lang in ["hi", "kn", "te", "ta"]:
    for tid, pack in data[lang].items():
        src = spec[tid]
        if not pack["title"].strip():
            pack["title"] = gtranslate(src["title"], lang)
        if not pack["desc"].strip():
            pack["desc"] = gtranslate(src["desc"], lang)
        for i, step in enumerate(pack["steps"]):
            if not step.strip():
                pack["steps"][i] = gtranslate(src["steps"][i], lang)
                print("fixed", lang, tid, i, "->", pack["steps"][i])

json.dump(data, open(PATH, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("saved")
