"""Fill in translations that fell back to English."""
import json, os, time, urllib.parse, urllib.request

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "i18n.json")
DELIM = "@@@@"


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
            if out:
                return out
        except Exception as exc:  # noqa: BLE001
            print("retry", attempt + 1, exc)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("translate failed")


with open(PATH, encoding="utf-8") as fh:
    data = json.load(fh)

spec = json.load(open(os.path.join(os.path.dirname(PATH), "spec.json"), encoding="utf-8"))
by_id = {t["id"]: t for t in spec}

# m1v1 Hindi came back untranslated.
t = by_id["m1v1"]
bundle = DELIM.join([t["title"], t["desc"]] + t["steps"])
parts = gtranslate(bundle, "hi").split(DELIM)
if len(parts) != 2 + len(t["steps"]):
    parts = [gtranslate(s, "hi") for s in [t["title"], t["desc"]] + t["steps"]]
data["hi"]["m1v1"] = {
    "title": parts[0].strip(),
    "desc": parts[1].strip(),
    "steps": [s.strip() for s in parts[2:]],
}
print("hi m1v1:", data["hi"]["m1v1"]["title"])

with open(PATH, "w", encoding="utf-8") as fh:
    json.dump(data, fh, ensure_ascii=False, indent=2)
print("saved")
