"""Render 3D anime-style Samsung smartphone demonstration videos.

Every tutorial in tools/video/spec.json gets a real, animated MP4 built here:
- an anime-style Samsung Android phone (cel shading, metallic frame, punch-hole
  camera, side buttons, floating 3D shadow, glossy glass sweep)
- an animated anime finger that taps, swipes, scrolls, slides and presses
- real phone screens drawn step by step (reusing the scene renderers in
  render_slides.py) with an orange highlight on the exact control
- zoomed-in lesson cards for small buttons and settings
- a calm left panel with the step number, title, gesture and progress dots

The video track is silent. The existing per-language narration MP3 files and
WebVTT subtitles in assets/tutorials/audio and assets/tutorials/subs are
played and switched by the site player, so nothing about the multilingual
narration changes.

Usage:
  python tools/video/render_anime.py            # render every tutorial
  python tools/video/render_anime.py m1v1 m2v4  # render selected tutorials
  python tools/video/render_anime.py --preview m1v1   # save still frames
"""
import json
import math
import os
import subprocess
import sys
from multiprocessing import Pool

from PIL import Image, ImageChops, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import render_slides as rs  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "assets", "tutorials")
FFMPEG = os.path.join(ROOT, ".tools/ffmpeg/ffmpeg-9.1-essentials_build/bin/ffmpeg.exe")

W, H = 960, 540
FPS = 20
SW0, SH0 = 264, 420  # scene canvas (same coordinate system as render_slides)

# Samsung phone geometry on the 960x540 canvas
PH_X, PH_Y, PH_W, PH_H = 350, 24, 300, 466
SCR_X, SCR_Y, SCR_W, SCR_H = 374, 52, 252, 401

# ---------------------------------------------------------------- fonts ----
_FONTS = {}


def font(size, bold=False):
    key = (size, bold)
    if key not in _FONTS:
        name = "C:/Windows/Fonts/segoeuib.ttf" if bold else "C:/Windows/Fonts/segoeui.ttf"
        try:
            _FONTS[key] = ImageFont.truetype(name, size)
        except Exception:
            _FONTS[key] = ImageFont.load_default()
    return _FONTS[key]


# ------------------------------------------------------- scene directions --
# scene -> (gesture, x, y, ...) in 264x420 screen coordinates, plus zoom flag.
# Gestures: tap, drag (x1,y1,x2,y2), swipe_left, swipe_up, scroll, hold, pinch, none
SCENES = {
    "home:none": ("tap", 44, 92, False),
    "home:apps": ("tap", 44, 92, False),
    "home:homebtn": ("tap", 132, 392, False),
    "home:status": ("tap", 132, 14, True),
    "home:swipe": ("swipe_left", 210, 210, 54, 210, False),
    "home:scroll": ("scroll", 132, 306, 132, 168, False),
    "home:hold": ("hold", 112, 92, False),
    "home:zoom": ("pinch", 132, 210, False),
    "home:phone": ("tap", 44, 92, False),
    "home:messages": ("tap", 112, 92, False),
    "home:playstore": ("tap", 180, 270, False),
    "home:browser": ("tap", 112, 180, False),
    "home:youtube": ("tap", 180, 180, False),
    "lock:power": ("tap", 268, 190, True),
    "lock:swipe": ("swipe_up", 132, 352, 132, 150, False),
    "lock:pin": ("tap", 80, 250, True),
    "lock:locked": ("none", 132, 210, False),
    "settings:sound": ("tap", 132, 208, False),
    "settings:wifi": ("tap", 132, 64, True),
    "settings:display": ("tap", 132, 160, False),
    "wifi:list": ("tap", 132, 134, False),
    "wifi:home": ("tap", 132, 134, False),
    "wifi:password": ("tap", 132, 308, True),
    "display:brightness": ("drag", 140, 106, 192, 106, True),
    "display:brightnessbar": ("drag", 96, 106, 196, 106, True),
    "display:volume": ("drag", 112, 172, 176, 172, True),
    "battery:charger": ("tap", 270, 215, True),
    "battery:plug": ("tap", 270, 232, True),
    "battery:charging": ("none", 132, 200, False),
    "battery:full": ("none", 132, 200, False),
    "contacts:list": ("tap", 132, 92, False),
    "contacts:add": ("tap", 226, 340, True),
    "contactform:name": ("tap", 132, 112, True),
    "contactform:number": ("tap", 132, 180, True),
    "contactform:save": ("tap", 132, 238, True),
    "dialer:keypad": ("tap", 71, 126, True),
    "dialer:call": ("tap", 132, 354, True),
    "dialer:end": ("tap", 132, 354, False),
    "incoming:caller": ("none", 132, 168, False),
    "incoming:answer": ("tap", 75, 365, True),
    "incoming:speak": ("none", 132, 250, False),
    "incoming:end": ("tap", 189, 365, False),
    "sms:compose": ("tap", 132, 83, False),
    "sms:type": ("tap", 120, 388, False),
    "sms:send": ("tap", 235, 387, True),
    "whatsapp:search": ("tap", 132, 82, True),
    "whatsapp:install": ("tap", 132, 298, True),
    "whatsapp:open": ("tap", 132, 298, True),
    "whatsapp:chat": ("tap", 132, 96, False),
    "chat:type": ("tap", 110, 388, False),
    "chat:send": ("tap", 235, 387, True),
    "chat:attach": ("tap", 27, 386, True),
    "chat:mic": ("tap", 198, 386, True),
    "chat:video": ("tap", 246, 38, True),
    "media:gallery": ("tap", 57, 111, False),
    "media:photo": ("tap", 57, 111, True),
    "media:send": ("tap", 132, 388, True),
    "voice:hold": ("hold", 132, 240, True),
    "voice:send": ("none", 132, 240, False),
    "voice:cancel": ("drag", 132, 240, 54, 240, False),
    "videocall:ring": ("none", 132, 170, False),
    "videocall:talk": ("none", 132, 170, False),
    "videocall:end": ("tap", 132, 384, False),
    "browser:url": ("tap", 132, 83, True),
    "browser:typing": ("tap", 132, 83, False),
    "browser:go": ("tap", 234, 83, True),
    "search:bar": ("tap", 132, 83, False),
    "search:typing": ("tap", 132, 83, False),
    "search:results": ("tap", 132, 128, False),
    "website:read": ("scroll", 132, 300, 132, 180, False),
    "website:back": ("tap", 22, 52, True),
    "youtube:search": ("tap", 132, 82, True),
    "youtube:typing": ("tap", 132, 82, False),
    "youtube:play": ("tap", 132, 135, False),
    "youtube:results": ("tap", 132, 135, False),
    "youtube:pause": ("tap", 132, 135, False),
    "youtube:full": ("tap", 244, 190, True),
    "download:button": ("tap", 132, 138, True),
    "download:notification": ("none", 132, 195, False),
    "download:folder": ("tap", 132, 271, False),
    "download:warning": ("none", 132, 315, False),
    "services:site": ("tap", 132, 83, True),
    "services:bill": ("tap", 132, 158, False),
    "services:login": ("tap", 132, 218, False),
    "payapps:apps": ("tap", 75, 125, False),
    "payapps:link": ("none", 132, 330, False),
    "payapps:upi": ("none", 132, 330, False),
    "payapps:scan": ("tap", 132, 338, True),
    "payapps:history": ("tap", 132, 378, False),
    "upi:pay": ("tap", 132, 258, False),
    "upi:id": ("tap", 132, 112, True),
    "upi:amount": ("tap", 132, 180, True),
    "upi:check": ("none", 132, 210, False),
    "upi:never": ("none", 132, 300, False),
    "qr:code": ("tap", 132, 150, True),
    "qr:scan": ("none", 132, 240, False),
    "qr:name": ("none", 132, 280, False),
    "qr:demo": ("none", 132, 83, False),
    "paysuccess:tick": ("none", 132, 170, False),
    "paysuccess:amount": ("none", 132, 250, False),
    "paysuccess:receipt": ("none", 132, 300, False),
    "history:list": ("tap", 132, 96, False),
    "history:row": ("tap", 132, 96, True),
    "history:status": ("tap", 216, 96, True),
    "history:help": ("none", 132, 260, False),
    "warning:request": ("none", 132, 100, False),
    "warning:amount": ("none", 132, 150, True),
    "warning:check": ("none", 132, 180, False),
    "warning:decline": ("tap", 66, 238, True),
    "scam:message": ("none", 132, 110, False),
    "scam:fake": ("none", 132, 110, False),
    "scam:urgent": ("none", 132, 110, False),
    "scam:unknown": ("none", 132, 110, False),
    "scam:link": ("none", 132, 110, False),
    "scam:report": ("tap", 132, 188, True),
    "scam:delete": ("tap", 132, 238, False),
    "phishing:link": ("tap", 132, 83, True),
    "phishing:address": ("tap", 132, 83, True),
    "phishing:close": ("tap", 132, 178, True),
    "otp:code": ("tap", 64, 124, True),
    "otp:never": ("none", 132, 185, True),
    "otp:warning": ("none", 132, 220, False),
    "otp:upi": ("none", 132, 240, False),
    "privacy:profile": ("tap", 132, 92, False),
    "privacy:share": ("tap", 132, 92, False),
    "privacy:lock": ("none", 132, 290, False),
    "privacy:update": ("none", 132, 312, False),
    "fraudcall:caller": ("none", 132, 166, False),
    "fraudcall:warning": ("tap", 132, 384, False),
    "fraudcall:report": ("tap", 132, 384, False),
    "safebrowse:lock": ("tap", 242, 83, True),
    "safebrowse:address": ("tap", 132, 83, True),
    "safebrowse:popup": ("tap", 132, 175, True),
    "safebrowse:update": ("none", 132, 220, False),
    "safebrowse:help": ("none", 132, 240, False),
}

BAR_SCENES = {"display:brightness", "display:brightnessbar", "display:volume"}

GESTURE_LABEL = {
    "tap": "Tap the button",
    "drag": "Slide slowly",
    "swipe_left": "Swipe left",
    "swipe_up": "Swipe up",
    "scroll": "Scroll slowly",
    "hold": "Press and hold",
    "pinch": "Pinch to zoom",
    "none": "Look and learn",
}

SKIN = (255, 214, 178)
SKIN_SHADE = (242, 168, 126)
SKIN_OUTLINE = (92, 48, 32)
NAIL = (255, 236, 230)
ORANGE = (255, 176, 64)
ORANGE_DEEP = (255, 132, 24)

# ------------------------------------------------------------ static art ----
ART = {}


def _rounded_mask(size, radius):
    m = Image.new("L", size, 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, size[0] - 1, size[1] - 1), radius=radius, fill=255)
    return m


def build_art():
    if ART:
        return ART
    # --- anime background: indigo night sky, warm halo, desk platform ---
    bg = Image.new("RGB", (W, H))
    bd = ImageDraw.Draw(bg)
    for y in range(H):
        t = y / (H - 1)
        r = int(18 + 58 * t + 28 * t * t)
        g = int(20 + 22 * t + 8 * t * t)
        b = int(66 + 78 * t + 44 * t * t)
        bd.line([(0, y), (W, y)], fill=(r, g, b))
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    cx, cy = PH_X + PH_W // 2, 250
    for rad in range(360, 40, -24):
        a = int(9 * (1 - rad / 380))
        gd.ellipse((cx - rad, cy - rad * 0.82, cx + rad, cy + rad * 0.82), fill=(255, 186, 120, a))
    for rad in range(300, 60, -30):
        a = int(7 * (1 - rad / 320))
        gd.ellipse((cx - rad, cy - rad * 0.9, cx + rad, cy + rad * 0.9), fill=(120, 170, 255, a))
    bg = Image.alpha_composite(bg.convert("RGBA"), glow).convert("RGB")
    bd = ImageDraw.Draw(bg, "RGBA")
    # calm diagonal anime light streaks
    for i in range(9):
        x = -160 + i * 150
        a = 10 if i % 2 else 16
        bd.polygon([(x, 0), (x + 54, 0), (x - 90, H), (x - 144, H)], fill=(170, 190, 255, a))
    # bokeh and sparkles
    import random
    rnd = random.Random(7)
    for _ in range(34):
        bx = rnd.randint(0, W)
        by = rnd.randint(0, H - 60)
        br = rnd.randint(3, 16)
        bd.ellipse((bx - br, by - br, bx + br, by + br), fill=(255, 240, 220, rnd.randint(8, 22)))
    for sx, sy, sr in ((300, 70, 9), (690, 74, 11), (700, 430, 8), (286, 380, 7), (640, 40, 6), (330, 450, 6)):
        bd.polygon([(sx, sy - sr * 2), (sx + sr // 2, sy - sr // 2), (sx + sr * 2, sy),
                    (sx + sr // 2, sy + sr // 2), (sx, sy + sr * 2), (sx - sr // 2, sy + sr // 2),
                    (sx - sr * 2, sy), (sx - sr // 2, sy - sr // 2)], fill=(255, 244, 214, 190))
    # desk platform under the floating phone
    bd.ellipse((PH_X - 30, 486, PH_X + PH_W + 40, 534), fill=(10, 10, 30, 135))
    bd.ellipse((PH_X - 6, 494, PH_X + PH_W + 14, 528), fill=(74, 70, 150, 150), outline=(150, 160, 240, 90), width=2)
    ART["bg"] = bg

    # --- phone body (front + 3D side extrusion) ---
    body = Image.new("RGBA", (PH_W + 16, PH_H + 16), (0, 0, 0, 0))
    bdraw = ImageDraw.Draw(body)
    # extruded 3D side / thickness
    bdraw.rounded_rectangle((11, 9, PH_W + 11, PH_H + 9), radius=46, fill=(10, 14, 28, 255))
    bdraw.rounded_rectangle((11, 9, PH_W + 11, PH_H + 9), radius=46, outline=(86, 102, 150, 255), width=2)
    # metallic gradient face
    face = Image.new("RGBA", (PH_W, PH_H), (0, 0, 0, 0))
    fd = ImageDraw.Draw(face)
    for y in range(PH_H):
        t = y / (PH_H - 1)
        if t < 0.5:
            k = t / 0.5
            col = (int(64 + 34 * k), int(82 + 34 * k), int(124 + 44 * k))
        else:
            k = (t - 0.5) / 0.5
            col = (int(98 - 62 * k), int(116 - 68 * k), int(168 - 84 * k))
        fd.line([(0, y), (PH_W, y)], fill=col + (255,))
    fmask = _rounded_mask((PH_W, PH_H), 46)
    face.putalpha(fmask)
    body.alpha_composite(face, (0, 0))
    bdraw.rounded_rectangle((0, 0, PH_W - 1, PH_H - 1), radius=46, outline=(188, 204, 240, 255), width=3)
    bdraw.rounded_rectangle((4, 4, PH_W - 5, PH_H - 5), radius=43, outline=(38, 50, 86, 255), width=2)
    # inner black glass bezel
    bdraw.rounded_rectangle((17, 18, PH_W - 17, PH_H - 18), radius=36, fill=(6, 8, 16, 255), outline=(30, 38, 62, 255), width=2)
    # SAMSUNG wordmark on the lower bezel
    f = font(11, True)
    bdraw.text((PH_W // 2 + 4, SCR_Y - PH_Y + SCR_H + 18), "SAMSUNG", font=f, fill=(176, 188, 220, 235), anchor="mm")
    ART["body"] = body

    # --- screen mask and glass shine strip ---
    ART["screen_mask"] = _rounded_mask((SCR_W, SCR_H), 24)
    gloss = Image.new("RGBA", (SCR_W + 420, SCR_H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(gloss)
    gx = 210
    gd.polygon([(gx, 0), (gx + 52, 0), (gx - 78, SCR_H), (gx - 130, SCR_H)], fill=(255, 255, 255, 46))
    gd.polygon([(gx + 74, 0), (gx + 92, 0), (gx - 38, SCR_H), (gx - 56, SCR_H)], fill=(255, 255, 255, 30))
    ART["gloss"] = gloss

    # --- punch-hole camera ---
    cam = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    cd = ImageDraw.Draw(cam)
    cd.ellipse((1, 1, 15, 15), fill=(6, 8, 14, 255), outline=(42, 52, 82, 255), width=1)
    cd.ellipse((5, 5, 9, 9), fill=(36, 52, 96, 200))
    ART["cam"] = cam

    # --- side buttons ---
    pbtn = Image.new("RGBA", (10, 60), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pbtn)
    pd.rounded_rectangle((1, 1, 8, 58), radius=4, fill=(150, 168, 208, 255), outline=(40, 52, 86, 255), width=1)
    pd.line([(3, 6), (3, 53)], fill=(220, 232, 255, 200), width=2)
    ART["power_btn"] = pbtn
    vbtn = Image.new("RGBA", (10, 96), (0, 0, 0, 0))
    vd = ImageDraw.Draw(vbtn)
    vd.rounded_rectangle((1, 1, 8, 94), radius=4, fill=(150, 168, 208, 255), outline=(40, 52, 86, 255), width=1)
    vd.line([(3, 6), (3, 89)], fill=(220, 232, 255, 200), width=2)
    ART["vol_btn"] = vbtn
    return ART


# ------------------------------------------------------ screen rendering ----
def draw_scene_scene(scene, sx=0, sy=0, width=SW0):
    """Draw a scene into a 264x420 RGB canvas with the scene origin at (sx, sy)."""
    name, focus = scene.split(":", 1)
    fn = rs.RENDERERS.get(name, rs.render_home)
    canvas = Image.new("RGB", (width, SH0), (245, 245, 250))
    d = ImageDraw.Draw(canvas)
    old = (rs.SX, rs.SY, rs.SW, rs.SH)
    rs.SX, rs.SY, rs.SW, rs.SH = sx, sy, SW0, SH0
    try:
        fn(d, focus)
    finally:
        rs.SX, rs.SY, rs.SW, rs.SH = old
    return canvas


def base_screen(scene):
    return draw_scene_scene(scene)


def swipe_home_screen(shift):
    """Home screen sliding to the next page. shift runs 0 .. 264."""
    shift = int(round(shift))
    canvas = Image.new("RGB", (SW0, SH0), (245, 245, 250))
    d = ImageDraw.Draw(canvas)
    old = (rs.SX, rs.SY, rs.SW, rs.SH)
    rs.SW, rs.SH = SW0, SH0
    try:
        rs.SX, rs.SY = -shift, 0
        rs.render_home(d, "none")
        if shift > 0:
            rs.SX, rs.SY = SW0 - shift, 0
            rs.render_home(d, "none")
    finally:
        rs.SX, rs.SY, rs.SW, rs.SH = old
    return canvas


def scroll_screen(scene, offset):
    name, focus = scene.split(":", 1)
    fn = rs.RENDERERS.get(name, rs.render_home)
    canvas = Image.new("RGB", (SW0, SH0), (245, 245, 250))
    d = ImageDraw.Draw(canvas)
    old = (rs.SX, rs.SY, rs.SW, rs.SH)
    rs.SX, rs.SY, rs.SW, rs.SH = 0, -int(round(offset)), SW0, SH0
    try:
        fn(d, focus)
    finally:
        rs.SX, rs.SY, rs.SW, rs.SH = old
    return canvas


# --------------------------------------------------------------- helpers ----
def clamp01(v):
    return 0.0 if v < 0 else 1.0 if v > 1 else v


def ease_out(p):
    return 1 - (1 - clamp01(p)) ** 3


def ease_io(p):
    p = clamp01(p)
    return p * p * (3 - 2 * p)


def lerp(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def map_scr(sx, sy, bob=0.0):
    if sx > SW0:
        cx = PH_X + PH_W - 3  # side button on the phone frame
    else:
        cx = SCR_X + max(0.0, min(1.0, sx / SW0)) * SCR_W
    cy = SCR_Y + max(0.0, min(1.0, sy / SH0)) * SCR_H + bob
    return (cx, cy)


def wrap_text(draw, text, fnt, max_width):
    words = text.split()
    lines, cur = [], ""
    for word in words:
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= max_width or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


# ------------------------------------------------------------- hand art -----
def draw_hand(od, tip, press=0.0, anchor=(856, 612), hide=False):
    if hide:
        return
    tx, ty = tip
    ax, ay = anchor
    dx, dy = ax - tx, ay - ty
    dist = math.hypot(dx, dy)
    if dist < 4:
        return
    ux, uy = dx / dist, dy / dist
    # palm / wrist blob at the lower right
    od.ellipse((ax - 150, ay - 112, ax + 150, ay + 120), fill=SKIN, outline=SKIN_OUTLINE, width=5)
    # finger shaft with bold anime outline
    sx_, sy_ = tx + ux * 12, ty + uy * 12
    od.line([(sx_, sy_), (ax, ay)], fill=SKIN_OUTLINE, width=62)
    od.line([(sx_, sy_), (ax, ay)], fill=SKIN, width=52)
    # cel-shade stripe on the lower edge
    px_, py_ = -uy, ux
    if py_ < 0:
        px_, py_ = -px_, -py_
    ox, oy = px_ * 14, py_ * 14
    od.line([(sx_ + ox, sy_ + oy), (ax + ox, ay + oy)], fill=SKIN_SHADE, width=13)
    # fingertip with a small squash when pressing
    rx = 29 + press * 3
    ry = 29 - press * 8
    od.ellipse((tx - rx, ty - ry + press * 2, tx + rx, ty + ry + press * 2), fill=SKIN, outline=SKIN_OUTLINE, width=4)
    # fingernail
    nx, ny = tx - ux * 3 - px_ * 4, ty - uy * 3 - py_ * 4
    od.ellipse((nx - 9, ny - 11, nx + 9, ny + 11), fill=NAIL, outline=(162, 102, 84), width=2)
    # soft highlight along the finger
    hx1, hy1 = sx_ + ux * 22 - px_ * 10, sy_ + uy * 22 - py_ * 10
    hx2, hy2 = sx_ + ux * 130 - px_ * 10, sy_ + uy * 130 - py_ * 10
    od.line([(hx1, hy1), (hx2, hy2)], fill=(255, 240, 222), width=6)
    # knuckle crease
    kx, ky = tx + ux * 88, ty + uy * 88
    od.line([(kx - px_ * 17, ky - py_ * 17), (kx + px_ * 17, ky + py_ * 17)], fill=(182, 108, 80), width=3)


def draw_ripple(od, center, prog, color=ORANGE):
    if prog is None or prog < 0 or prog > 1:
        return
    cx, cy = center
    for k in (0.0, 0.35):
        q = prog - k
        if q < 0 or q > 0.85:
            continue
        q = q / 0.85
        r = 14 + 44 * q
        a = int(230 * (1 - q))
        od.ellipse((cx - r, cy - r, cx + r, cy + r), outline=color + (a,), width=4)


# ----------------------------------------------------------- frame pieces ---
def build_panel(tutorial, step_idx, gesture):
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    # brand pill
    d.rounded_rectangle((26, 22, 300, 58), radius=18, fill=(255, 176, 64, 245))
    d.text((163, 40), "Digital Saathi · 3D Demo", font=font(14, True), fill=(34, 22, 52, 255), anchor="mm")
    # step card
    d.rounded_rectangle((26, 78, 126, 176), radius=20, fill=(255, 142, 34, 250), outline=(255, 224, 176, 255), width=3)
    d.text((76, 95), "STEP", font=font(12, True), fill=(70, 32, 10, 255), anchor="mm")
    d.text((76, 130), str(step_idx + 1), font=font(46, True), fill=(255, 250, 240, 255), anchor="mm")
    d.text((76, 164), "of " + str(len(tutorial["steps"])), font=font(12, True), fill=(90, 42, 12, 230), anchor="mm")
    # title
    f_title = font(25, True)
    lines = wrap_text(d, tutorial["title"], f_title, 278)
    if len(lines) > 3:
        f_title = font(21, True)
        lines = wrap_text(d, tutorial["title"], f_title, 278)
    y = 198
    for line in lines[:3]:
        d.text((26, y), line, font=f_title, fill=(255, 255, 255, 255), stroke_width=4, stroke_fill=(24, 18, 58, 230))
        y += 32 if f_title.size >= 25 else 27
    # gesture chip
    y = max(y + 12, 294)
    label = GESTURE_LABEL.get(gesture, "Tap the button")
    tw = int(d.textlength(label, font=font(16, True)))
    d.rounded_rectangle((26, y, 26 + tw + 58, y + 40), radius=20, fill=(255, 238, 214, 240), outline=(255, 176, 64, 255), width=3)
    d.ellipse((40, y + 11, 58, y + 29), fill=(255, 142, 34, 255))
    d.text((70, y + 20), label, font=font(16, True), fill=(72, 34, 12, 255), anchor="lm")
    # step dots
    dy = y + 66
    total = len(tutorial["steps"])
    for i in range(total):
        cx = 38 + i * 30
        if i == step_idx:
            d.ellipse((cx - 11, dy - 11, cx + 11, dy + 11), fill=ORANGE + (255,), outline=(255, 255, 255, 255), width=3)
        else:
            d.ellipse((cx - 7, dy - 7, cx + 7, dy + 7), fill=(255, 255, 255, 95))
    d.text((26, 496), "Samsung smartphone demo", font=font(14), fill=(214, 222, 255, 205), stroke_width=2, stroke_fill=(20, 18, 50, 160))
    return ov


def build_zoom_card(scr, tx, ty):
    cw, ch = 66, 52
    x0 = int(max(0, min(SW0 - cw, tx - cw / 2)))
    y0 = int(max(0, min(SH0 - ch, ty - ch / 2)))
    crop = scr.crop((x0, y0, x0 + cw, y0 + ch)).resize((194, 150), Image.LANCZOS)
    card = Image.new("RGBA", (220, 196), (0, 0, 0, 0))
    cd = ImageDraw.Draw(card)
    cd.rounded_rectangle((0, 0, 219, 195), radius=18, fill=(18, 22, 50, 245), outline=ORANGE + (255,), width=4)
    cm = _rounded_mask((194, 150), 14)
    card.paste(crop, (13, 32), cm)
    cd.rounded_rectangle((12, 8, 78, 26), radius=9, fill=ORANGE + (255,))
    cd.text((45, 17), "ZOOM", font=font(11, True), fill=(40, 22, 8, 255), anchor="mm")
    return card


def step_info(tutorial, idx):
    scene = tutorial["scenes"][idx]
    info = SCENES.get(scene) or ("tap", 132, 210, False)
    return scene, info


# ------------------------------------------------------------- animation ----
def gesture_at(info, u, D):
    """Return the finger animation state for local step time u."""
    g = info[0]
    tx, ty = info[1], info[2]
    if g == "none":
        hover = math.sin(u * 2.0) * 4
        return {
            "tips": [(tx + 14, ty + 20 + hover)],
            "press": 0.1,
            "ripple": None,
            "scroll": 0.0,
            "swipe": 0.0,
            "pulse": 0.5 + 0.5 * math.sin(u * 3.4),
        }
    period = max(4.4, min(6.6, D * 0.58))
    p = u % period
    if g == "tap":
        st = (tx + 92, ty + 128)
        a = ease_out(clamp01(p / 0.85))
        tip = lerp(st, (tx, ty), a)
        press = 0.0
        ripple = None
        if 0.85 <= p < 1.25:
            press = math.sin((p - 0.85) / 0.4 * math.pi)
        if 0.87 <= p < 1.77:
            ripple = (p - 0.87) / 0.9
        if p >= 1.25:
            lift = clamp01((p - 1.25) / 0.4)
            tip = (tx + 6 * lift, ty + 8 * lift + math.sin(u * 2.4) * 1.5)
        return {"tips": [tip], "press": press, "ripple": ripple, "scroll": 0.0, "swipe": 0.0, "pulse": 0.5 + 0.5 * math.sin(u * 4.2)}
    if g in ("drag", "swipe_left", "swipe_up", "scroll"):
        sx, sy, ex, ey = info[1], info[2], info[3], info[4]
        st = (sx + 80, sy + 74)
        press = 0.0
        ripple = None
        scroll = 0.0
        swipe = 0.0
        if p < 0.7:
            tip = lerp(st, (sx, sy), ease_out(p / 0.7))
            prog = 0.0
        elif p <= 2.3:
            q = ease_io((p - 0.7) / 1.6)
            tip = lerp((sx, sy), (ex, ey), q)
            press = 0.85
            prog = q
        else:
            tip = (ex + 10, ey + 28)
            prog = 1.0
        if p > period - 0.9:
            prog = 1 - ease_io((p - (period - 0.9)) / 0.9)
        if 0.7 <= p < 1.6:
            ripple = (p - 0.7) / 0.9
        if g == "scroll":
            scroll = prog
        if g == "swipe_left" or g == "swipe_up":
            swipe = prog
        return {"tips": [tip], "press": press, "ripple": ripple, "scroll": scroll, "swipe": swipe, "pulse": 0.6}
    if g == "hold":
        st = (tx + 78, ty + 96)
        a = ease_out(clamp01(p / 0.8))
        tip = lerp(st, (tx, ty), a)
        press = 0.0
        ripple = None
        if p >= 0.8:
            press = 0.95
            tip = (tx + 1, ty + 3)
            ripple = ((p - 0.8) % 1.3) / 1.3
        return {"tips": [tip], "press": press, "ripple": ripple, "scroll": 0.0, "swipe": 0.0, "pulse": 0.6}
    if g == "pinch":
        spread = 16 + 24 * math.sin(clamp01(p / 1.6) * math.pi)
        return {
            "tips": [(tx - spread, ty - spread * 0.45), (tx + spread, ty + spread * 0.45)],
            "press": 0.6,
            "ripple": None,
            "scroll": 0.0,
            "swipe": 0.0,
            "pulse": 0.6 + 0.4 * math.sin(u * 4),
        }
    return {"tips": [(tx, ty)], "press": 0.0, "ripple": None, "scroll": 0.0, "swipe": 0.0, "pulse": 0.5}


def draw_frame(tutorial, step_idx, u, D, t_global, st):
    art = build_art()
    scene, info = st["scene"], st["info"]
    gesture = info[0]
    tx, ty = info[1], info[2]
    bob = math.sin(t_global * 1.55) * 2.3
    img = art["bg"].copy()
    d = ImageDraw.Draw(img, "RGBA")
    # soft floating shadow
    d.ellipse((PH_X + 26, 492 - bob * 1.4, PH_X + PH_W - 22, 530 - bob * 1.4), fill=(8, 8, 24, 150))

    # --- phone body ---
    by = PH_Y + int(round(bob))
    img.paste(art["body"], (PH_X, by), art["body"])
    # side buttons
    img.paste(art["power_btn"], (PH_X + PH_W - 2, by + 156), art["power_btn"])
    img.paste(art["vol_btn"], (PH_X - 7, by + 108), art["vol_btn"])

    # --- phone screen (changes with the action) ---
    gs = gesture_at(info, u, D)
    frame_scr = st["screen264"]
    if scene == "home:swipe" and gs["swipe"] > 0:
        frame_scr = swipe_home_screen(gs["swipe"] * SW0)
    elif scene in ("home:scroll", "website:read") and gs["scroll"] > 0:
        frame_scr = scroll_screen(scene, gs["scroll"] * 34)
    if frame_scr is st["screen264"]:
        scaled = st["scaled"]
    else:
        scaled = frame_scr.resize((SCR_W, SCR_H), Image.LANCZOS)
    sy = SCR_Y + int(round(bob))
    img.paste(scaled, (SCR_X, sy), art["screen_mask"])
    # smooth glass shine sweeping across the display
    gx = int(((t_global * 44) % 430))
    gloss = art["gloss"].crop((gx, 0, gx + SCR_W, SCR_H))
    gl_mask = ImageChops.multiply(gloss.getchannel("A"), art["screen_mask"])
    img.paste(gloss.convert("RGB"), (SCR_X, sy), gl_mask)
    # punch-hole camera
    img.paste(art["cam"], (SCR_X + SCR_W // 2 - 8, sy + 4), art["cam"])

    # --- overlay: zoom connector, highlight, ripple, zoom card, hand, panel ---
    ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    od = ImageDraw.Draw(ov)
    target = map_scr(tx, ty, bob)
    # highlight box around the control being explained
    bw, bh = (150, 24) if scene in BAR_SCENES else (58, 46)
    if gesture in ("pinch",):
        bw, bh = 86, 86
    x0, y0 = map_scr(tx - bw / 2, ty - bh / 2, bob)
    x1, y1 = map_scr(tx + bw / 2, ty + bh / 2, bob)
    pulse = 0.5 + 0.5 * math.sin(t_global * 5.2)
    for grow, alpha in ((3 + pulse * 4, 80), (0, 235)):
        od.rounded_rectangle((x0 - grow, y0 - grow, x1 + grow, y1 + grow), radius=13,
                             outline=ORANGE + (int(alpha),), width=4 if grow > 1 else 3)

    # zoomed-in lesson card for small controls
    if st["zoom_card"] is not None:
        appear = clamp01((u - 0.35) / 0.55)
        if appear > 0.05:
            zx = 706 + int((1 - ease_out(appear)) * 32)
            zy = 60
            # connector from card to the exact control
            lx, ly = zx, zy + 120
            if appear > 0.6:
                od.line([(lx, ly), (target[0], target[1])], fill=ORANGE + (210,), width=3)
                od.ellipse((target[0] - 5, target[1] - 5, target[0] + 5, target[1] + 5), fill=(255, 255, 255, 240), outline=ORANGE + (255,), width=2)
            ov.alpha_composite(st["zoom_card"], (zx, zy))

    # tap ripple on the control
    draw_ripple(od, target, gs["ripple"])

    # special glow for the side power / volume buttons
    focus = scene.split(":", 1)[1]
    if focus in ("power", "charger", "plug"):
        gx0, gy0 = PH_X + PH_W - 8, by + 150
        od.rounded_rectangle((gx0 - 4 - pulse * 3, gy0 - 4, gx0 + 18 + pulse * 3, gy0 + 68), radius=10,
                             outline=ORANGE + (220,), width=3)
    if focus == "volume":
        gx0, gy0 = PH_X - 14, by + 102
        od.rounded_rectangle((gx0 - 3 - pulse * 3, gy0 - 4, gx0 + 20 + pulse * 3, gy0 + 106), radius=10,
                             outline=ORANGE + (220,), width=3)

    # animated anime hand / fingers
    if gesture == "pinch":
        for i, tip in enumerate(gs["tips"]):
            ct = map_scr(tip[0], tip[1], bob)
            draw_hand(od, ct, gs["press"], anchor=(842 + i * 90, 636 - i * 12))
    else:
        for tip in gs["tips"]:
            ct = map_scr(tip[0], tip[1], bob)
            draw_hand(od, ct, gs["press"])

    # left information panel
    img.paste(st["panel"], (0, 0), st["panel"])
    out = Image.alpha_composite(img.convert("RGBA"), ov).convert("RGB")
    return out


# ------------------------------------------------------------ per tutorial --
def build_steps(tutorial):
    steps = []
    for i in range(len(tutorial["steps"])):
        scene, info = step_info(tutorial, i)
        scr = base_screen(scene)
        zoom_card = build_zoom_card(scr, info[1], info[2]) if info[-1] else None
        steps.append({
            "scene": scene,
            "info": info,
            "screen264": scr,
            "scaled": scr.resize((SCR_W, SCR_H), Image.LANCZOS),
            "zoom_card": zoom_card,
            "panel": build_panel(tutorial, i, info[0]),
        })
    return steps


def render_tutorial(job):
    tutorial, timings, preview_dir = job
    build_art()
    tid = tutorial["id"]
    tm = timings[tid]
    steps = build_steps(tutorial)
    out_path = os.path.join(OUT, f"{tid}.mp4")
    poster_path = os.path.join(OUT, f"{tid}.jpg")

    if preview_dir:
        want = [0.05, 1.05, 2.6, 4.4]
        starts = []
        acc = 0.0
        for D in tm["steps"]:
            starts.append(acc)
            acc += D
        for wi, when in enumerate(want):
            when = min(when, acc - 0.15)
            # pick the step that contains this time
            si = 0
            for k, s0 in enumerate(starts):
                if when >= s0:
                    si = k
            u = when - starts[si]
            frame = draw_frame(tutorial, si, u, tm["steps"][si], when, steps[si])
            frame.save(os.path.join(preview_dir, f"{tid}_t{wi}.png"))
        return tid + " preview"

    cmd = [
        FFMPEG, "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-an", "-c:v", "libx264", "-preset", "veryfast", "-crf", "27",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t_global = 0.0
    poster_saved = False
    try:
        for si, D in enumerate(tm["steps"]):
            n = max(1, int(round(D * FPS)))
            st = steps[si]
            for fi in range(n):
                u = fi / FPS
                frame = draw_frame(tutorial, si, u, D, t_global + u, st)
                if si == 0 and not poster_saved and u >= 1.15:
                    frame.save(poster_path, "JPEG", quality=88)
                    poster_saved = True
                proc.stdin.write(frame.tobytes())
            t_global += n / FPS
        proc.stdin.close()
        code = proc.wait()
    except BrokenPipeError:
        code = proc.wait()
    if not poster_saved:
        frame.save(poster_path, "JPEG", quality=88)
    if code != 0:
        return f"FAILED {tid} ffmpeg exit {code}"
    return f"rendered {tid} {t_global:.1f}s"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    preview = "--preview" in sys.argv
    spec = json.load(open(os.path.join(HERE, "spec.json"), encoding="utf-8"))
    timings = json.load(open(os.path.join(HERE, "timings.json"), encoding="utf-8"))
    if args:
        spec = [t for t in spec if t["id"] in args]
    os.makedirs(OUT, exist_ok=True)
    preview_dir = None
    if preview:
        preview_dir = os.path.join(os.environ.get("TEMP", "/tmp"), "anime_preview")
        os.makedirs(preview_dir, exist_ok=True)
        for t in spec:
            print(render_tutorial((t, timings, preview_dir)), flush=True)
        print("PREVIEW DONE", preview_dir)
        return
    jobs = [(t, timings, None) for t in spec]
    workers = min(6, max(1, (os.cpu_count() or 2) - 1), len(jobs))
    with Pool(workers) as pool:
        for msg in pool.imap_unordered(render_tutorial, jobs):
            print(msg, flush=True)
    print("ALL VIDEO DONE", flush=True)


if __name__ == "__main__":
    main()
