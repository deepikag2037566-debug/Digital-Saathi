import json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CATALOG = os.path.join(os.path.dirname(__file__), 'catalog.mjs')
I18N = os.path.join(os.path.dirname(__file__), 'i18n.json')
OUT = os.path.join(ROOT, 'assets', 'tutorials')
os.makedirs(OUT, exist_ok=True)

W, H = 960, 540
# phone
PX, PY, PW, PH = 330, 20, 300, 500
SX, SY = PX + 18, PY + 40
SW, SH = PW - 36, PH - 80

def font(size, bold=False):
    try:
        name = 'C:/Windows/Fonts/segoeui.ttf' if not bold else 'C:/Windows/Fonts/segoeuib.ttf'
        return ImageFont.truetype(name, size)
    except Exception:
        return ImageFont.load_default()

F_TITLE = font(26, True)
F_SUB = font(16)
F_SMALL = font(13)
F_STEP = font(72, True)
F_BRAND = font(18, True)
F_BTN = font(14, True)

BLUE = (25, 118, 210)
GREEN = (46, 125, 50)
RED = (198, 40, 40)
GREY = (245, 245, 245)
DARK = (33, 33, 33)
LIGHT = (227, 242, 253)
YELLOW = (255, 243, 190)
ORANGE = (251, 140, 0)

def base_image():
    img = Image.new('RGB', (W, H), (240, 246, 252))
    d = ImageDraw.Draw(img)
    # soft gradient
    for i in range(H):
        t = i / H
        r = int(240 - 20*t); g = int(246 - 10*t); b = int(252)
        d.line([(0,i),(W,i)], fill=(r,g,b))
    # brand
    d.text((40, 30), 'Digital Saathi', fill=BLUE, font=F_BRAND)
    d.text((40, 56), 'Visual Tutorial', fill=(90,90,90), font=F_SMALL)
    # phone frame
    d.rounded_rectangle((PX, PY, PX+PW, PY+PH), radius=30, fill=(40,40,44), outline=(20,20,22), width=3)
    # screen
    d.rounded_rectangle((SX, SY, SX+SW, SY+SH), radius=12, fill=(255,255,255))
    # notch
    d.rounded_rectangle((PX+PW//2-40, PY+12, PX+PW//2+40, PY+24), radius=6, fill=(20,20,22))
    return img, d

def screen_box(d):
    return (SX, SY, SX+SW, SY+SH)

def highlight(d, rect, color=ORANGE):
    if not rect: return
    x,y,w,h = rect
    x0,y0 = SX+x, SY+y
    x1,y1 = x0+w, y0+h
    d.rounded_rectangle((x0-6,y0-6,x1+6,y1+6), radius=12, outline=color, width=5)
    # arrow from right
    ax = x1 + 18
    ay = (y0+y1)//2
    d.polygon([(ax, ay-10),(ax+18, ay),(ax, ay+10)], fill=color)
    d.line([(ax+18, ay),(ax+40, ay)], fill=color, width=4)

def row(d, y, label, value=None, focus=False, color=None):
    d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+46), radius=8, fill=(248,248,250))
    d.text((SX+22, SY+y+12), label, fill=DARK, font=F_SMALL)
    if value is not None:
        d.text((SX+SW-22, SY+y+12), value, fill=(100,100,100), font=F_SMALL, anchor='ra')
    if focus:
        highlight(d, (12, y, SW-24, 46), color or ORANGE)

def icon(d, x, y, glyph, label, color=BLUE, focus=False):
    cx, cy = SX+x+28, SY+y+28
    d.ellipse((cx-26, cy-26, cx+26, cy+26), fill=color)
    d.text((cx, cy), glyph, fill=(255,255,255), font=F_BTN, anchor='mm')
    d.text((cx, cy+34), label, fill=DARK, font=F_SMALL, anchor='mt')
    if focus:
        highlight(d, (x, y, 56, 70), ORANGE)

def status_bar(d, time='10:30'):
    d.text((SX+12, SY+8), time, fill=DARK, font=F_SMALL)
    d.text((SX+SW-12, SY+8), '100%  WiFi', fill=DARK, font=F_SMALL, anchor='ra')

def title_bar(d, text):
    d.rectangle((SX, SY+28, SX+SW, SY+62), fill=BLUE)
    d.text((SX+SW//2, SY+45), text, fill=(255,255,255), font=F_BTN, anchor='mm')

def bottom_nav(d, items):
    y = SY+SH-46
    d.rectangle((SX, y, SX+SW, SY+SH), fill=(245,245,245))
    for i,it in enumerate(items):
        x = SX + (i+0.5)*(SW/len(items))
        d.text((x, y+14), it[0], fill=(120,120,120), font=F_SMALL, anchor='mt')
        d.text((x, y+30), it[1], fill=(120,120,120), font=font(10))

# ---------- screen renderers ----------
def render_home(d, focus):
    status_bar(d)
    # app grid
    apps = [
        ('phone','Phone',GREEN),('messages','Messages',BLUE),('whatsapp','WhatsApp',GREEN),
        ('camera','Camera',GREY and (120,120,120)),('settings','Settings',(90,90,90)),('browser','Chrome',(251,140,0)),
        ('youtube','YouTube',RED),('gallery','Gallery',(156,39,176)),('contacts','Contacts',BLUE),
        ('pay','Pay',(0,137,123)),('playstore','Play Store',GREEN),('clock','Clock',(66,66,66)),
    ]
    fx = None
    for idx,(key,label,color) in enumerate(apps):
        col = idx % 4; rown = idx // 4
        x = 16 + col*68; y = 50 + rown*92
        icon(d, x, y, key[0].upper() if key not in ('whatsapp','chrome') else key[0].upper(), label, color, focus==key or focus=='apps')
        if focus==key: fx=(x,y,56,70)
    # highlight grid when focus apps/swipe/scroll/hold/zoom/homebtn
    if focus in ('apps',):
        highlight(d, (16,50,SW-32,276), ORANGE)
    if focus in ('swipe',):
        d.text((SX+SW//2, SY+SH-60), '<< Swipe >>', fill=ORANGE, font=F_BTN, anchor='mm')
    if focus in ('scroll',):
        d.text((SX+SW//2, SY+SH-60), 'Scroll up/down', fill=ORANGE, font=F_BTN, anchor='mm')
    if focus in ('hold',):
        d.text((SX+SW//2, SY+SH-60), 'Press & hold', fill=ORANGE, font=F_BTN, anchor='mm')
    if focus in ('zoom',):
        d.text((SX+SW//2, SY+SH-60), 'Pinch to zoom', fill=ORANGE, font=F_BTN, anchor='mm')
    if focus in ('status',):
        highlight(d, (12, 8, SW-24, 24), ORANGE)
    if focus in ('homebtn',):
        d.rounded_rectangle((SX+SW//2-40, SY+SH-24, SX+SW//2+40, SY+SH-6), radius=10, fill=ORANGE)
        d.text((SX+SW//2, SY+SH-15), 'Home', fill=(255,255,255), font=font(10), anchor='mm')
    if focus in ('none',):
        pass
    bottom_nav(d, [('home','Home'),('search','Search'),('apps','Apps')])

def render_lock(d, focus):
    status_bar(d)
    d.text((SX+SW//2, SY+110), '10:30', fill=DARK, font=font(46, True), anchor='mm')
    d.text((SX+SW//2, SY+150), 'Monday, 8 Dec', fill=(100,100,100), font=F_SUB, anchor='mm')
    if focus in ('power',):
        d.text((SX+SW//2, SY+200), 'Power button on side', fill=ORANGE, font=F_BTN, anchor='mm')
        # side button
        d.rounded_rectangle((SX+SW+2, SY+180, SX+SW+14, SY+230), radius=4, fill=ORANGE)
    if focus in ('swipe',):
        d.text((SX+SW//2, SY+SH-90), 'Swipe up to unlock', fill=ORANGE, font=F_BTN, anchor='mm')
        d.polygon([(SX+SW//2-12, SY+SH-70),(SX+SW//2, SY+SH-55),(SX+SW//2+12, SY+SH-70)], fill=ORANGE)
    if focus in ('pin',):
        d.text((SX+SW//2, SY+200), 'Enter PIN', fill=DARK, font=F_BTN, anchor='mm')
        for i in range(4):
            d.rounded_rectangle((SX+60+i*52, SY+230, SX+98+i*52, SY+268), radius=8, outline=BLUE, width=2)
        highlight(d, (60, 230, 4*52, 38), ORANGE)
    if focus in ('locked',):
        d.text((SX+SW//2, SY+200), 'Phone locked', fill=GREEN, font=F_BTN, anchor='mm')
        d.text((SX+SW//2, SY+230), 'PIN keeps it safe', fill=(100,100,100), font=F_SMALL, anchor='mm')

def render_settings(d, focus):
    status_bar(d)
    title_bar(d, 'Settings')
    rows = [('Wi-Fi','On'),('Bluetooth','Off'),('Display',''),('Sound',''),('Apps',''),('Battery','80%'),('Privacy',''),('Security','')]
    for i,(label,val) in enumerate(rows):
        row(d, 40+i*48, label, val if val else None, focus==label.lower().replace(' ','') or focus==label.lower())
    if focus in ('wifi',):
        highlight(d, (12, 40, SW-24, 46), ORANGE)
    if focus in ('sound',):
        highlight(d, (12, 40+3*48, SW-24, 46), ORANGE)
    if focus in ('display',):
        highlight(d, (12, 40+2*48, SW-24, 46), ORANGE)

def render_wifi(d, focus):
    status_bar(d)
    title_bar(d, 'Wi-Fi')
    # toggle
    d.text((SX+22, SY+74), 'Wi-Fi', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+SW-60, SY+72, SX+SW-20, SY+96), radius=12, fill=GREEN)
    d.text((SX+SW-40, SY+84), 'ON', fill=(255,255,255), font=font(10,True), anchor='mm')
    nets = [('Home_Network','Connected',GREEN),('Office_WiFi','Secured',None),('Neighbor','Secured',None)]
    for i,(name,status,color) in enumerate(nets):
        y = 110 + i*52
        d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+46), radius=8, fill=(248,248,250))
        d.text((SX+22, SY+y+8), name, fill=DARK, font=F_BTN)
        d.text((SX+22, SY+y+26), status, fill=color or (100,100,100), font=F_SMALL)
        if (focus=='home' and i==0) or (focus=='list' and i==0):
            highlight(d, (12, y, SW-24, 46), ORANGE)
        if focus=='connected' and i==0:
            highlight(d, (12, y, SW-24, 46), GREEN)
    if focus in ('password',):
        d.text((SX+22, SY+270), 'Password', fill=DARK, font=F_BTN)
        d.rounded_rectangle((SX+22, SY+292, SX+SW-22, SY+322), radius=8, fill=(248,248,250), outline=BLUE, width=2)
        d.text((SX+30, SY+300), '••••••••', fill=DARK, font=F_SMALL)
        d.rounded_rectangle((SX+SW-90, SY+330, SX+SW-20, SY+360), radius=8, fill=BLUE)
        d.text((SX+SW-55, SY+345), 'Connect', fill=(255,255,255), font=F_SMALL, anchor='mm')
        highlight(d, (SW-90+22, 330, 70, 30), ORANGE)

def render_display(d, focus):
    status_bar(d)
    title_bar(d, 'Display & Sound')
    # brightness
    d.text((SX+22, SY+74), 'Brightness', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+96, SX+SW-22, SY+116), radius=8, fill=(220,220,220))
    d.rounded_rectangle((SX+22, SY+96, SX+SW//2, SY+116), radius=8, fill=ORANGE)
    d.ellipse((SX+SW//2-8, SY+92, SX+SW//2+8, SY+120), fill=ORANGE)
    if focus in ('brightness','brightnessbar'):
        highlight(d, (12, 96, SW-24, 20), ORANGE)
    # volume
    d.text((SX+22, SY+140), 'Volume', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+162, SX+SW-22, SY+182), radius=8, fill=(220,220,220))
    d.rounded_rectangle((SX+22, SY+162, SX+SW//2+40, SY+182), radius=8, fill=BLUE)
    d.ellipse((SX+SW//2+32, SY+158, SX+SW//2+48, SY+186), fill=BLUE)
    if focus in ('volume',):
        highlight(d, (12, 162, SW-24, 20), ORANGE)
    # side buttons hint
    if focus in ('volume',):
        d.text((SX+SW+10, SY+140), 'Side buttons', fill=ORANGE, font=F_SMALL)
    d.text((SX+22, SY+210), 'Ringtone volume', fill=DARK, font=F_SMALL)
    d.text((SX+22, SY+232), 'Media volume', fill=DARK, font=F_SMALL)

def render_battery(d, focus):
    status_bar(d)
    title_bar(d, 'Battery')
    # phone outline
    cx, cy = SX+SW//2, SY+200
    d.rounded_rectangle((cx-60, cy-110, cx+60, cy+110), radius=18, fill=(240,240,240), outline=DARK, width=3)
    d.rounded_rectangle((cx-10, cy-125, cx+10, cy-110), radius=4, fill=DARK)
    # fill
    fillh = 150 if focus in ('full','charging') else 80
    d.rounded_rectangle((cx-50, cy+110-fillh, cx+50, cy+100), radius=8, fill=GREEN)
    d.text((cx, cy), '80%', fill=DARK, font=F_TITLE, anchor='mm')
    if focus in ('charger','plug'):
        d.text((cx, cy+140), 'Plug in the charger', fill=ORANGE, font=F_BTN, anchor='mm')
        d.rounded_rectangle((cx+70, cy-20, cx+110, cy+20), radius=6, fill=ORANGE)
        d.text((cx+90, cy), 'USB', fill=(255,255,255), font=font(10,True), anchor='mm')
    if focus in ('charging',):
        d.text((cx, cy+140), 'Charging...', fill=GREEN, font=F_BTN, anchor='mm')
    if focus in ('full',):
        d.text((cx, cy+140), 'Unplug when full', fill=GREEN, font=F_BTN, anchor='mm')

def render_contacts(d, focus):
    status_bar(d)
    title_bar(d, 'Contacts')
    names = ['Asha', 'Ramesh', 'Sita', 'Kumar', 'Meena']
    for i,n in enumerate(names):
        y = 70 + i*52
        d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+44), radius=8, fill=(248,248,250))
        d.ellipse((SX+20, SY+y+6, SX+52, SY+y+38), fill=BLUE)
        d.text((SX+36, SY+y+22), n[0], fill=(255,255,255), font=F_BTN, anchor='mm')
        d.text((SX+62, SY+y+14), n, fill=DARK, font=F_SMALL)
        d.text((SX+62, SY+y+30), '98xxxxxx', fill=(120,120,120), font=font(11))
    if focus in ('add',):
        d.ellipse((SX+SW-58, SY+SH-100, SX+SW-18, SY+SH-60), fill=GREEN)
        d.text((SX+SW-38, SY+SH-80), '+', fill=(255,255,255), font=F_TITLE, anchor='mm')
        highlight(d, (SW-58, SH-100, 40, 40), ORANGE)
    if focus in ('list',):
        highlight(d, (12, 70, SW-24, 44), ORANGE)
    if focus in ('search',):
        d.rounded_rectangle((SX+12, SY+40, SX+SW-12, SY+62), radius=8, fill=(240,240,240))
        d.text((SX+22, SY+51), 'Search contacts...', fill=(150,150,150), font=F_SMALL, anchor='lm')
        highlight(d, (12, 40, SW-24, 22), ORANGE)

def render_contactform(d, focus):
    status_bar(d)
    title_bar(d, 'New Contact')
    d.text((SX+22, SY+74), 'Name', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+96, SX+SW-22, SY+128), radius=8, fill=(248,248,250), outline=BLUE, width=2)
    d.text((SX+30, SY+112), 'Asha', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('name',):
        highlight(d, (22, 96, SW-44, 32), ORANGE)
    d.text((SX+22, SY+142), 'Phone', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+164, SX+SW-22, SY+196), radius=8, fill=(248,248,250), outline=BLUE, width=2)
    d.text((SX+30, SY+180), '98765 43210', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('number',):
        highlight(d, (22, 164, SW-44, 32), ORANGE)
    d.rounded_rectangle((SX+SW//2-60, SY+220, SX+SW//2+60, SY+256), radius=10, fill=GREEN)
    d.text((SX+SW//2, SY+238), 'Save', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('save',):
        highlight(d, (SW//2-60, 220, 120, 36), ORANGE)

def render_dialer(d, focus):
    status_bar(d)
    title_bar(d, 'Phone')
    d.text((SX+SW//2, SY+78), '98765 43210', fill=DARK, font=F_TITLE, anchor='mm')
    # keypad
    keys = ['1','2','3','4','5','6','7','8','9','*','0','#']
    for i,k in enumerate(keys):
        col=i%3; rown=i//3
        x=40+col*78; y=100+rown*62
        d.rounded_rectangle((SX+x, SY+y, SX+x+62, SY+y+52), radius=30, fill=(240,240,240))
        d.text((SX+x+31, SY+y+26), k, fill=DARK, font=F_TITLE, anchor='mm')
        if focus=='keypad':
            highlight(d, (x, y, 62, 52), ORANGE)
    # call button
    d.ellipse((SX+SW//2-34, SY+320, SX+SW//2+34, SY+388), fill=GREEN)
    d.text((SX+SW//2, SY+354), 'Call', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('call',):
        highlight(d, (SW//2-34, 320, 68, 68), ORANGE)
    if focus in ('end',):
        d.ellipse((SX+SW//2-34, SY+320, SX+SW//2+34, SY+388), fill=RED)
        d.text((SX+SW//2, SY+354), 'End', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-34, 320, 68, 68), ORANGE)

def render_incoming(d, focus):
    status_bar(d)
    d.text((SX+SW//2, SY+90), 'Incoming call', fill=(100,100,100), font=F_SUB, anchor='mm')
    d.ellipse((SX+SW//2-46, SY+120, SX+SW//2+46, SY+212), fill=BLUE)
    d.text((SX+SW//2, SY+166), 'A', fill=(255,255,255), font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+232), 'Asha', fill=DARK, font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+262), 'Mobile  98765 43210', fill=(100,100,100), font=F_SMALL, anchor='mm')
    if focus=='caller':
        highlight(d, (SW//2-46, 120, 92, 92), ORANGE)
    # answer/end
    d.ellipse((SX+40, SY+330, SX+110, SY+400), fill=GREEN)
    d.text((SX+75, SY+365), 'Answer', fill=(255,255,255), font=font(11,True), anchor='mm')
    d.ellipse((SX+SW-110, SY+330, SX+SW-40, SY+400), fill=RED)
    d.text((SX+SW-75, SY+365), 'Decline', fill=(255,255,255), font=font(11,True), anchor='mm')
    if focus in ('answer',):
        highlight(d, (40, 330, 70, 70), ORANGE)
    if focus in ('end',):
        highlight(d, (SW-110, 330, 70, 70), ORANGE)
    if focus in ('speak',):
        d.text((SX+SW//2, SY+300), 'Hold phone to ear', fill=ORANGE, font=F_BTN, anchor='mm')

def render_sms(d, focus):
    status_bar(d)
    title_bar(d, 'Messages')
    # thread
    d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), fill=(240,240,240), radius=8)
    d.text((SX+22, SY+83), 'To: Asha', fill=DARK, font=F_SMALL, anchor='lm')
    if focus=='compose':
        highlight(d, (12, 70, SW-24, 26), ORANGE)
    # bubbles
    d.rounded_rectangle((SX+SW-150, SY+110, SX+SW-20, SY+140), radius=12, fill=BLUE)
    d.text((SX+SW-85, SY+125), 'Hello!', fill=(255,255,255), font=F_SMALL, anchor='mm')
    d.rounded_rectangle((SX+20, SY+150, SX+160, SY+180), radius=12, fill=(230,230,230))
    d.text((SX+90, SY+165), 'Hi there', fill=DARK, font=F_SMALL, anchor='mm')
    # input
    d.rounded_rectangle((SX+12, SY+SH-52, SX+SW-52, SY+SH-12), radius=20, fill=(240,240,240))
    d.text((SX+22, SY+SH-32), 'Type a message...', fill=(150,150,150), font=F_SMALL, anchor='lm')
    d.ellipse((SX+SW-44, SY+SH-50, SX+SW-14, SY+SH-16), fill=GREEN)
    d.text((SX+SW-29, SY+SH-33), '>', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('type',):
        highlight(d, (12, SH-52, SW-64, 40), ORANGE)
    if focus in ('send',):
        highlight(d, (SW-44, SH-50, 30, 34), ORANGE)

def render_whatsapp(d, focus):
    status_bar(d)
    title_bar(d, 'WhatsApp')
    if focus in ('search',):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+94), radius=18, fill=(240,240,240))
        d.text((SX+22, SY+82), 'Search WhatsApp', fill=(150,150,150), font=F_SMALL, anchor='lm')
        highlight(d, (12, 70, SW-24, 24), ORANGE)
    if focus in ('install',):
        d.text((SX+SW//2, SY+140), 'WhatsApp', fill=DARK, font=F_TITLE, anchor='mm')
        d.ellipse((SX+SW//2-40, SY+180, SX+SW//2+40, SY+260), fill=GREEN)
        d.text((SX+SW//2, SY+220), 'W', fill=(255,255,255), font=F_TITLE, anchor='mm')
        d.rounded_rectangle((SX+SW//2-50, SY+280, SX+SW//2+50, SY+316), radius=10, fill=GREEN)
        d.text((SX+SW//2, SY+298), 'Install', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-50, 280, 100, 36), ORANGE)
    if focus in ('open',):
        d.rounded_rectangle((SX+SW//2-50, SY+280, SX+SW//2+50, SY+316), radius=10, fill=GREEN)
        d.text((SX+SW//2, SY+298), 'Open', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-50, 280, 100, 36), ORANGE)
    if focus in ('chat',):
        for i,n in enumerate(['Asha','Ramesh','Sita']):
            y=70+i*60
            d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+52), radius=8, fill=(248,248,250))
            d.ellipse((SX+20, SY+y+8, SX+52, SY+y+40), fill=GREEN)
            d.text((SX+36, SY+y+24), n[0], fill=(255,255,255), font=F_BTN, anchor='mm')
            d.text((SX+62, SY+y+20), n, fill=DARK, font=F_SMALL)
            d.text((SX+62, SY+y+36), 'Tap to open chat', fill=(120,120,120), font=font(10))
        highlight(d, (12, 70, SW-24, 52), ORANGE)

def render_chat(d, focus):
    status_bar(d)
    title_bar(d, 'Asha')
    # bubbles
    d.rounded_rectangle((SX+SW-160, SY+70, SX+SW-20, SY+100), radius=12, fill=(225,245,254))
    d.text((SX+SW-90, SY+85), 'Hi!', fill=DARK, font=F_SMALL, anchor='mm')
    d.rounded_rectangle((SX+20, SY+110, SX+170, SY+140), radius=12, fill=(240,240,240))
    d.text((SX+95, SY+125), 'Hello', fill=DARK, font=F_SMALL, anchor='mm')
    # input
    d.rounded_rectangle((SX+12, SY+SH-52, SX+SW-52, SY+SH-12), radius=20, fill=(240,240,240))
    d.text((SX+22, SY+SH-32), 'Type a message', fill=(150,150,150), font=F_SMALL, anchor='lm')
    d.ellipse((SX+SW-44, SY+SH-50, SX+SW-14, SY+SH-16), fill=GREEN)
    d.text((SX+SW-29, SY+SH-33), '>', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('type',):
        highlight(d, (12, SH-52, SW-64, 40), ORANGE)
    if focus in ('send',):
        highlight(d, (SW-44, SH-50, 30, 34), ORANGE)
    if focus in ('tick',):
        d.text((SX+SW-30, SY+92), '✓✓', fill=BLUE, font=F_SMALL, anchor='mm')
        highlight(d, (SW-160, 70, 140, 30), GREEN)
    if focus in ('attach',):
        d.ellipse((SX+14, SY+SH-48, SX+40, SY+SH-20), fill=(200,200,200))
        d.text((SX+27, SY+SH-34), '+', fill=DARK, font=F_BTN, anchor='mm')
        highlight(d, (14, SH-48, 26, 28), ORANGE)
    if focus in ('mic',):
        d.ellipse((SX+SW-80, SY+SH-48, SX+SW-52, SY+SH-20), fill=(200,200,200))
        d.text((SX+SW-66, SY+SH-34), 'mic', fill=DARK, font=font(9,True), anchor='mm')
        highlight(d, (SW-80, SH-48, 28, 28), ORANGE)
    if focus in ('video',):
        d.text((SX+SW-12, SY+38), 'video', fill=GREEN, font=font(9,True), anchor='ra')
        highlight(d, (SW-30, 30, 20, 20), ORANGE)

def render_media(d, focus):
    status_bar(d)
    title_bar(d, 'Gallery')
    # grid
    for r in range(2):
        for c in range(3):
            x=16+c*92; y=70+r*92
            d.rounded_rectangle((SX+x, SY+y, SX+x+82, SY+y+82), radius=8, fill=(200,220,240))
            d.text((SX+x+41, SY+y+41), 'img', fill=(100,100,100), font=F_SMALL, anchor='mm')
            if focus=='photo' and r==0 and c==0:
                highlight(d, (x, y, 82, 82), ORANGE)
    if focus in ('gallery',):
        highlight(d, (16, 70, SW-32, 184), ORANGE)
    if focus in ('send',):
        d.rounded_rectangle((SX+SW//2-60, SY+SH-50, SX+SW//2+60, SY+SH-14), radius=10, fill=GREEN)
        d.text((SX+SW//2, SY+SH-32), 'Send', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, SH-50, 120, 36), ORANGE)

def render_voice(d, focus):
    status_bar(d)
    title_bar(d, 'Voice message')
    d.text((SX+SW//2, SY+140), 'Hold to record', fill=DARK, font=F_BTN, anchor='mm')
    d.ellipse((SX+SW//2-60, SY+180, SX+SW//2+60, SY+300), fill=GREEN)
    d.text((SX+SW//2, SY+240), 'MIC', fill=(255,255,255), font=F_TITLE, anchor='mm')
    if focus in ('hold',):
        highlight(d, (SW//2-60, 180, 120, 120), ORANGE)
    if focus in ('send',):
        d.text((SX+SW//2, SY+330), 'Release to send', fill=GREEN, font=F_BTN, anchor='mm')
    if focus in ('cancel',):
        d.text((SX+SW//2, SY+330), 'Slide away to cancel', fill=RED, font=F_BTN, anchor='mm')

def render_videocall(d, focus):
    status_bar(d)
    # camera view
    d.rounded_rectangle((SX+12, SY+40, SX+SW-12, SY+300), radius=10, fill=(30,30,40))
    d.text((SX+SW//2, SY+170), 'Video', fill=(200,200,200), font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+320), 'Asha', fill=DARK, font=F_BTN, anchor='mm')
    if focus in ('ring',):
        d.text((SX+SW//2, SY+340), 'Ringing...', fill=ORANGE, font=F_SMALL, anchor='mm')
    if focus in ('talk',):
        d.text((SX+SW//2, SY+340), 'Connected', fill=GREEN, font=F_SMALL, anchor='mm')
    # end
    d.ellipse((SX+SW//2-34, SY+SH-70, SX+SW//2+34, SY+SH-2), fill=RED)
    d.text((SX+SW//2, SY+SH-36), 'End', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('end',):
        highlight(d, (SW//2-34, SH-70, 68, 68), ORANGE)
    if focus in ('video',):
        highlight(d, (12, 40, SW-24, 260), ORANGE)

def render_browser(d, focus):
    status_bar(d)
    title_bar(d, 'Chrome')
    d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=16, fill=(240,240,240))
    d.text((SX+22, SY+83), 'google.com', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('url','typing'):
        highlight(d, (12, 70, SW-24, 26), ORANGE)
    if focus in ('go',):
        d.text((SX+SW-30, SY+83), 'Go', fill=BLUE, font=F_BTN, anchor='rm')
        highlight(d, (SW-40, 70, 28, 26), ORANGE)
    # page
    d.text((SX+22, SY+110), 'Welcome to the web', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+140, SX+SW-22, SY+160), fill=(230,230,230), radius=4)
    d.rounded_rectangle((SX+22, SY+170, SX+SW-40, SY+190), fill=(230,230,230), radius=4)

def render_search(d, focus):
    status_bar(d)
    title_bar(d, 'Google')
    d.rounded_rectangle((SX+16, SY+70, SX+SW-16, SY+96), radius=20, fill=(240,240,240), outline=BLUE, width=2)
    d.text((SX+26, SY+83), 'how to make tea', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('bar','typing'):
        highlight(d, (16, 70, SW-32, 26), ORANGE)
    # results
    for i in range(3):
        y=110+i*60
        d.text((SX+22, SY+y), 'Result ' + str(i+1), fill=BLUE, font=F_BTN)
        d.rounded_rectangle((SX+22, SY+y+22, SX+SW-22, SY+y+34), fill=(230,230,230), radius=4)
        if focus=='results' and i==0:
            highlight(d, (22, y, SW-44, 40), ORANGE)

def render_website(d, focus):
    status_bar(d)
    title_bar(d, 'Website')
    d.text((SX+22, SY+74), 'Article title', fill=DARK, font=F_BTN)
    for i in range(4):
        d.rounded_rectangle((SX+22, SY+100+i*22, SX+SW-22, SY+112+i*22), fill=(230,230,230), radius=4)
    if focus in ('read',):
        highlight(d, (22, 100, SW-44, 90), ORANGE)
    if focus in ('back',):
        d.text((SX+12, SY+45), '<', fill=(255,255,255), font=F_TITLE, anchor='lm')
        highlight(d, (10, 38, 28, 28), ORANGE)
    if focus in ('lock',):
        d.text((SX+SW-12, SY+45), 'lock', fill=(255,255,255), font=font(10,True), anchor='rm')
        highlight(d, (SW-30, 38, 20, 20), ORANGE)

def render_youtube(d, focus):
    status_bar(d)
    title_bar(d, 'YouTube')
    if focus in ('search','typing'):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+94), radius=18, fill=(240,240,240))
        d.text((SX+22, SY+82), 'Search YouTube', fill=(150,150,150), font=F_SMALL, anchor='lm')
        highlight(d, (12, 70, SW-24, 24), ORANGE)
    if focus in ('play','results','pause','full'):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+200), radius=10, fill=(30,30,40))
        d.text((SX+SW//2, SY+135), 'Play', fill=(255,255,255), font=F_TITLE, anchor='mm')
        if focus=='play':
            highlight(d, (12, 70, SW-24, 130), ORANGE)
        if focus=='pause':
            d.text((SX+SW//2, SY+210), 'Tap to pause', fill=ORANGE, font=F_BTN, anchor='mm')
        if focus=='full':
            d.text((SX+SW-20, SY+190), '[]', fill=(255,255,255), font=F_BTN, anchor='rm')
            highlight(d, (SW-30, 180, 20, 20), ORANGE)
        d.text((SX+22, SY+212), 'Smartphone tutorial', fill=DARK, font=F_SMALL)

def render_download(d, focus):
    status_bar(d)
    title_bar(d, 'Download')
    if focus in ('button',):
        d.rounded_rectangle((SX+SW//2-60, SY+120, SX+SW//2+60, SY+156), radius=10, fill=BLUE)
        d.text((SX+SW//2, SY+138), 'Download', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, 120, 120, 36), ORANGE)
    if focus in ('notification',):
        d.rounded_rectangle((SX+12, SY+180, SX+SW-12, SY+210), radius=8, fill=(255,243,190))
        d.text((SX+22, SY+195), 'Download complete', fill=DARK, font=F_SMALL, anchor='lm')
        highlight(d, (12, 180, SW-24, 30), ORANGE)
    if focus in ('folder',):
        d.text((SX+22, SY+230), 'Files app', fill=DARK, font=F_BTN)
        d.rounded_rectangle((SX+22, SY+256, SX+SW-22, SY+286), radius=8, fill=(248,248,250))
        d.text((SX+30, SY+271), 'document.pdf', fill=DARK, font=F_SMALL, anchor='lm')
        highlight(d, (22, 256, SW-44, 30), ORANGE)
    if focus in ('warning',):
        d.rounded_rectangle((SX+12, SY+300, SX+SW-12, SY+330), radius=8, fill=(255,235,238))
        d.text((SX+22, SY+315), 'Do not open unknown files', fill=RED, font=F_SMALL, anchor='lm')
        highlight(d, (12, 300, SW-24, 30), ORANGE)

def render_services(d, focus):
    status_bar(d)
    title_bar(d, 'Online Service')
    if focus in ('site',):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=16, fill=(240,240,240))
        d.text((SX+22, SY+83), 'www.electricityboard.gov.in', fill=DARK, font=F_SMALL, anchor='lm')
        highlight(d, (12, 70, SW-24, 26), ORANGE)
    if focus in ('lock',):
        d.text((SX+SW-12, SY+83), 'lock', fill=GREEN, font=font(10,True), anchor='rm')
        highlight(d, (SW-30, 70, 20, 26), ORANGE)
    if focus in ('bill',):
        d.rounded_rectangle((SX+SW//2-70, SY+140, SX+SW//2+70, SY+176), radius=10, fill=BLUE)
        d.text((SX+SW//2, SY+158), 'Pay Bill', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-70, 140, 140, 36), ORANGE)
    if focus in ('login',):
        d.rounded_rectangle((SX+SW//2-70, SY+200, SX+SW//2+70, SY+236), radius=10, fill=(200,200,200))
        d.text((SX+SW//2, SY+218), 'Login', fill=DARK, font=F_BTN, anchor='mm')

def render_payapps(d, focus):
    status_bar(d)
    title_bar(d, 'Payment Apps')
    apps = [('GPay','G',BLUE),('PhonePe','P',(90,60,180)),('Paytm','Pm',(0,170,200)),('BHIM','B',ORANGE)]
    for i,(name,g,color) in enumerate(apps):
        col=i%2; rown=i//2
        x=20+col*135; y=80+rown*120
        d.rounded_rectangle((SX+x, SY+y, SX+x+110, SY+y+90), radius=12, fill=(248,248,250))
        d.ellipse((SX+x+35, SY+y+14, SX+x+75, SY+y+54), fill=color)
        d.text((SX+x+55, SY+y+34), g, fill=(255,255,255), font=F_BTN, anchor='mm')
        d.text((SX+x+55, SY+y+72), name, fill=DARK, font=F_SMALL, anchor='mm')
        if focus=='apps':
            highlight(d, (x, y, 110, 90), ORANGE)
    if focus in ('link',):
        d.text((SX+SW//2, SY+330), 'Bank account linked', fill=GREEN, font=F_BTN, anchor='mm')
    if focus in ('upi',):
        d.text((SX+22, SY+330), 'UPI ID: name@bank', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('scan',):
        d.rounded_rectangle((SX+SW//2-60, SY+320, SX+SW//2+60, SY+356), radius=10, fill=BLUE)
        d.text((SX+SW//2, SY+338), 'Scan', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, 320, 120, 36), ORANGE)
    if focus in ('history',):
        d.rounded_rectangle((SX+SW//2-60, SY+360, SX+SW//2+60, SY+396), radius=10, fill=(200,200,200))
        d.text((SX+SW//2, SY+378), 'History', fill=DARK, font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, 360, 120, 36), ORANGE)

def render_upi(d, focus):
    status_bar(d)
    title_bar(d, 'UPI Payment')
    d.text((SX+22, SY+74), 'UPI ID', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+96, SX+SW-22, SY+128), radius=8, fill=(248,248,250), outline=BLUE, width=2)
    d.text((SX+30, SY+112), 'asha@bank', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('id',):
        highlight(d, (22, 96, SW-44, 32), ORANGE)
    d.text((SX+22, SY+142), 'Amount', fill=DARK, font=F_BTN)
    d.rounded_rectangle((SX+22, SY+164, SX+SW-22, SY+196), radius=8, fill=(248,248,250), outline=BLUE, width=2)
    d.text((SX+30, SY+180), 'Rs 10', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('amount',):
        highlight(d, (22, 164, SW-44, 32), ORANGE)
    if focus in ('check',):
        d.text((SX+22, SY+210), 'Check name and amount', fill=ORANGE, font=F_BTN, anchor='lm')
    d.rounded_rectangle((SX+SW//2-60, SY+240, SX+SW//2+60, SY+276), radius=10, fill=GREEN)
    d.text((SX+SW//2, SY+258), 'Pay', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('pay',):
        highlight(d, (SW//2-60, 240, 120, 36), ORANGE)
    if focus in ('never',):
        d.text((SX+22, SY+300), 'Never share UPI PIN', fill=RED, font=F_BTN, anchor='lm')

def render_qr(d, focus):
    status_bar(d)
    title_bar(d, 'Scan QR')
    # qr pattern
    qx, qy, qs = SX+SW//2-70, SY+80, 140
    d.rectangle((qx, qy, qx+qs, qy+qs), fill=(255,255,255), outline=DARK, width=2)
    for i in range(0, qs, 14):
        for j in range(0, qs, 14):
            if (i//14 + j//14) % 2 == 0:
                d.rectangle((qx+i, qy+j, qx+i+12, qy+j+12), fill=DARK)
    if focus in ('code',):
        highlight(d, (SW//2-70, 80, 140, 140), ORANGE)
    if focus in ('scan',):
        d.text((SX+SW//2, SY+240), 'Point camera at QR', fill=ORANGE, font=F_BTN, anchor='mm')
    if focus in ('name',):
        d.text((SX+22, SY+260), 'Shop: Demo Shop', fill=GREEN, font=F_BTN, anchor='lm')
        d.text((SX+22, SY+282), 'Amount: Rs 10', fill=GREEN, font=F_SMALL, anchor='lm')
        highlight(d, (22, 260, SW-44, 40), ORANGE)
    if focus in ('demo',):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=8, fill=(255,243,190))
        d.text((SX+22, SY+83), 'DEMO PAYMENT', fill=ORANGE, font=F_BTN, anchor='lm')
        highlight(d, (12, 70, SW-24, 26), ORANGE)

def render_paysuccess(d, focus):
    status_bar(d)
    title_bar(d, 'Payment')
    d.ellipse((SX+SW//2-50, SY+120, SX+SW//2+50, SY+220), fill=GREEN)
    d.text((SX+SW//2, SY+170), 'OK', fill=(255,255,255), font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+240), 'Payment successful', fill=GREEN, font=F_BTN, anchor='mm')
    d.text((SX+SW//2, SY+264), 'Rs 10 to Demo Shop', fill=DARK, font=F_SMALL, anchor='mm')
    if focus in ('tick',):
        highlight(d, (SW//2-50, 120, 100, 100), ORANGE)
    if focus in ('amount',):
        highlight(d, (SW//2-80, 240, 160, 40), ORANGE)
    if focus in ('receipt',):
        d.text((SX+22, SY+300), 'Reference: 123456', fill=(100,100,100), font=F_SMALL, anchor='lm')

def render_history(d, focus):
    status_bar(d)
    title_bar(d, 'History')
    items = [('Demo Shop','Rs 10','Success'),('Electricity','Rs 500','Success'),('Mobile Recharge','Rs 199','Pending')]
    for i,(name,amt,status) in enumerate(items):
        y=70+i*60
        d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+52), radius=8, fill=(248,248,250))
        d.text((SX+22, SY+y+12), name, fill=DARK, font=F_SMALL)
        d.text((SX+22, SY+y+32), amt, fill=DARK, font=font(11))
        col = GREEN if status=='Success' else ORANGE
        d.text((SX+SW-22, SY+y+22), status, fill=col, font=F_SMALL, anchor='ra')
        if focus in ('row',) and i==0:
            highlight(d, (12, y, SW-24, 52), ORANGE)
        if focus in ('status',) and i==0:
            highlight(d, (SW-90, y, 78, 52), ORANGE)
    if focus in ('list',):
        highlight(d, (12, 70, SW-24, 180), ORANGE)
    if focus in ('help',):
        d.text((SX+22, SY+260), 'Call bank if wrong', fill=RED, font=F_SMALL, anchor='lm')

def render_warning(d, focus):
    status_bar(d)
    title_bar(d, 'Payment Request')
    d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+130), radius=10, fill=(255,235,238))
    d.text((SX+22, SY+84), 'Someone requests money', fill=RED, font=F_BTN, anchor='lm')
    d.text((SX+22, SY+108), 'From: Unknown number', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('request',):
        highlight(d, (12, 70, SW-24, 60), ORANGE)
    if focus in ('amount',):
        d.text((SX+22, SY+150), 'Amount: Rs 5,000', fill=RED, font=F_BTN, anchor='lm')
        highlight(d, (22, 150, SW-44, 22), ORANGE)
    if focus in ('check',):
        d.text((SX+22, SY+180), 'Check name and amount', fill=ORANGE, font=F_BTN, anchor='lm')
    # buttons
    d.rounded_rectangle((SX+22, SY+220, SX+SW//2-8, SY+256), radius=10, fill=(200,200,200))
    d.text((SX+SW//4, SY+238), 'Decline', fill=DARK, font=F_BTN, anchor='mm')
    d.rounded_rectangle((SX+SW//2+8, SY+220, SX+SW-22, SY+256), radius=10, fill=RED)
    d.text((SX+3*SW//4, SY+238), 'Pay', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('decline',):
        highlight(d, (22, 220, SW//2-30, 36), ORANGE)

def render_scam(d, focus):
    status_bar(d)
    title_bar(d, 'Messages')
    # message bubble
    d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+150), radius=10, fill=(255,235,238))
    d.text((SX+22, SY+84), 'You won a lottery!', fill=RED, font=F_BTN, anchor='lm')
    d.text((SX+22, SY+108), 'Click this link now', fill=DARK, font=F_SMALL, anchor='lm')
    d.text((SX+22, SY+128), 'Send Rs 500 to claim', fill=DARK, font=F_SMALL, anchor='lm')
    if focus in ('message','fake','urgent','link','unknown',):
        highlight(d, (12, 70, SW-24, 80), ORANGE)
    if focus in ('report',):
        d.rounded_rectangle((SX+SW//2-60, SY+170, SX+SW//2+60, SY+206), radius=10, fill=RED)
        d.text((SX+SW//2, SY+188), 'Report 1930', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, 170, 120, 36), ORANGE)
    if focus in ('delete',):
        d.rounded_rectangle((SX+SW//2-60, SY+220, SX+SW//2+60, SY+256), radius=10, fill=(200,200,200))
        d.text((SX+SW//2, SY+238), 'Delete', fill=DARK, font=F_BTN, anchor='mm')
        highlight(d, (SW//2-60, 220, 120, 36), ORANGE)

def render_phishing(d, focus):
    status_bar(d)
    title_bar(d, 'Chrome')
    url = 'www.sbi-bank-login-secure.com'
    d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=16, fill=(255,235,238))
    d.text((SX+22, SY+83), url, fill=RED, font=F_SMALL, anchor='lm')
    if focus in ('link','address',):
        highlight(d, (12, 70, SW-24, 26), ORANGE)
    if focus in ('lock',):
        d.text((SX+SW-12, SY+83), 'no lock', fill=RED, font=font(10,True), anchor='rm')
        highlight(d, (SW-40, 70, 30, 26), ORANGE)
    # real
    d.rounded_rectangle((SX+12, SY+110, SX+SW-12, SY+136), radius=16, fill=(232,245,233))
    d.text((SX+22, SY+123), 'www.sbi.co.in  (lock)', fill=GREEN, font=F_SMALL, anchor='lm')
    if focus in ('close',):
        d.rounded_rectangle((SX+SW//2-50, SY+160, SX+SW//2+50, SY+196), radius=10, fill=RED)
        d.text((SX+SW//2, SY+178), 'Close', fill=(255,255,255), font=F_BTN, anchor='mm')
        highlight(d, (SW//2-50, 160, 100, 36), ORANGE)

def render_otp(d, focus):
    status_bar(d)
    title_bar(d, 'OTP')
    d.text((SX+22, SY+74), 'Enter OTP', fill=DARK, font=F_BTN)
    for i in range(4):
        d.rounded_rectangle((SX+40+i*60, SY+100, SX+88+i*60, SY+148), radius=8, fill=(248,248,250), outline=BLUE, width=2)
        d.text((SX+64+i*60, SY+124), '*', fill=DARK, font=F_TITLE, anchor='mm')
    if focus in ('code',):
        highlight(d, (40, 100, 4*60+8, 48), ORANGE)
    if focus in ('never',):
        d.rounded_rectangle((SX+12, SY+170, SX+SW-12, SY+200), radius=8, fill=(255,235,238))
        d.text((SX+22, SY+185), 'Never share OTP', fill=RED, font=F_BTN, anchor='lm')
        highlight(d, (12, 170, SW-24, 30), ORANGE)
    if focus in ('warning',):
        d.text((SX+22, SY+220), 'Bank never asks for OTP', fill=RED, font=F_SMALL, anchor='lm')
    if focus in ('upi',):
        d.text((SX+22, SY+240), 'Check amount before paying', fill=ORANGE, font=F_SMALL, anchor='lm')

def render_privacy(d, focus):
    status_bar(d)
    title_bar(d, 'Privacy')
    rows = [('Profile','Public'),('Address','Private'),('Phone','Private'),('Aadhaar','Private')]
    for i,(k,v) in enumerate(rows):
        y=70+i*52
        d.rounded_rectangle((SX+12, SY+y, SX+SW-12, SY+y+44), radius=8, fill=(248,248,250))
        d.text((SX+22, SY+y+14), k, fill=DARK, font=F_SMALL)
        col = RED if v=='Public' else GREEN
        d.text((SX+SW-22, SY+y+14), v, fill=col, font=F_SMALL, anchor='ra')
        if focus in ('profile',) and i==0:
            highlight(d, (12, y, SW-24, 44), ORANGE)
        if focus in ('share',) and i==0:
            highlight(d, (12, y, SW-24, 44), ORANGE)
    if focus in ('lock',):
        d.text((SX+22, SY+290), 'Keep phone locked', fill=GREEN, font=F_BTN, anchor='lm')
    if focus in ('update',):
        d.text((SX+22, SY+312), 'Update apps regularly', fill=GREEN, font=F_SMALL, anchor='lm')

def render_fraudcall(d, focus):
    status_bar(d)
    d.text((SX+SW//2, SY+90), 'Incoming call', fill=(100,100,100), font=F_SUB, anchor='mm')
    d.ellipse((SX+SW//2-46, SY+120, SX+SW//2+46, SY+212), fill=RED)
    d.text((SX+SW//2, SY+166), '!', fill=(255,255,255), font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+232), 'Unknown number', fill=DARK, font=F_TITLE, anchor='mm')
    d.text((SX+SW//2, SY+262), 'Says bank/police', fill=(100,100,100), font=F_SMALL, anchor='mm')
    if focus in ('caller',):
        highlight(d, (SW//2-46, 120, 92, 92), ORANGE)
    if focus in ('warning',):
        d.text((SX+22, SY+290), 'Do not share code', fill=RED, font=F_BTN, anchor='lm')
        highlight(d, (22, 290, SW-44, 22), ORANGE)
    d.ellipse((SX+SW//2-34, SY+SH-70, SX+SW//2+34, SY+SH-2), fill=RED)
    d.text((SX+SW//2, SY+SH-36), 'Hang up', fill=(255,255,255), font=F_BTN, anchor='mm')
    if focus in ('report',):
        d.text((SX+22, SY+312), 'Call 1930', fill=RED, font=F_SMALL, anchor='lm')

def render_safebrowse(d, focus):
    status_bar(d)
    title_bar(d, 'Browser')
    if focus in ('lock',):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=16, fill=(232,245,233))
        d.text((SX+22, SY+83), 'https://  lock', fill=GREEN, font=F_SMALL, anchor='lm')
        highlight(d, (SW-30, 70, 20, 26), ORANGE)
    if focus in ('address',):
        d.rounded_rectangle((SX+12, SY+70, SX+SW-12, SY+96), radius=16, fill=(240,240,240))
        d.text((SX+22, SY+83), 'Check address', fill=DARK, font=F_SMALL, anchor='lm')
        highlight(d, (12, 70, SW-24, 26), ORANGE)
    if focus in ('popup',):
        d.rounded_rectangle((SX+40, SY+120, SX+SW-40, SY+200), radius=10, fill=(255,235,238))
        d.text((SX+SW//2, SY+150), 'Download now!', fill=RED, font=F_BTN, anchor='mm')
        d.text((SX+SW//2, SY+175), 'Close [X]', fill=DARK, font=F_SMALL, anchor='mm')
        highlight(d, (40, 120, SW-80, 80), ORANGE)
    if focus in ('update',):
        d.text((SX+22, SY+220), 'Update browser', fill=GREEN, font=F_SMALL, anchor='lm')
    if focus in ('help',):
        d.text((SX+22, SY+240), 'Call bank official number', fill=RED, font=F_SMALL, anchor='lm')

RENDERERS = {
    'home': render_home, 'lock': render_lock, 'settings': render_settings, 'wifi': render_wifi,
    'display': render_display, 'battery': render_battery, 'contacts': render_contacts,
    'contactform': render_contactform, 'dialer': render_dialer, 'incoming': render_incoming,
    'sms': render_sms, 'whatsapp': render_whatsapp, 'chat': render_chat, 'media': render_media,
    'voice': render_voice, 'videocall': render_videocall, 'browser': render_browser,
    'search': render_search, 'website': render_website, 'youtube': render_youtube,
    'download': render_download, 'services': render_services, 'payapps': render_payapps,
    'upi': render_upi, 'qr': render_qr, 'paysuccess': render_paysuccess, 'history': render_history,
    'warning': render_warning, 'scam': render_scam, 'phishing': render_phishing, 'otp': render_otp,
    'privacy': render_privacy, 'fraudcall': render_fraudcall, 'safebrowse': render_safebrowse,
}

def draw_step(tutorial, step_idx, step_text):
    img, d = base_image()
    scene = tutorial['scenes'][step_idx]
    screen, focus = scene.split(':', 1)
    fn = RENDERERS.get(screen, render_home)
    fn(d, focus)
    # step badge on left
    d.text((120, 150), str(step_idx+1), fill=BLUE, font=F_STEP, anchor='mm')
    d.text((120, 210), 'Step', fill=(90,90,90), font=F_SUB, anchor='mm')
    # title
    d.text((40, 470), tutorial['title'][:46], fill=DARK, font=F_BTN)
    d.text((40, 495), f"Step {step_idx+1} of {len(tutorial['steps'])}", fill=(100,100,100), font=F_SMALL)
    # brand pill
    d.rounded_rectangle((W-180, H-40, W-40, H-12), radius=12, fill=BLUE)
    d.text((W-110, H-26), 'Digital Saathi', fill=(255,255,255), font=font(12,True), anchor='mm')
    return img

def main():
    # load catalog via node? Instead parse with a tiny JS eval by importing through node export.
    import subprocess
    # We'll receive catalog path as JSON via node
    pass

if __name__ == '__main__':
    # Expect a JSON file with tutorials
    spec = sys.argv[1]
    with open(spec) as f:
        tutorials = json.load(f)
    for t in tutorials:
        tid = t['id']
        frames = []
        for i in range(len(t['steps'])):
            img = draw_step(t, i, t['steps'][i])
            frame_path = os.path.join(OUT, f'{tid}_step{i}.png')
            img.save(frame_path)
            frames.append(frame_path)
        # poster = first step
        poster_path = os.path.join(ROOT, 'assets', 'tutorials', f'{tid}.jpg')
        Image.open(frames[0]).convert('RGB').save(poster_path, 'JPEG', quality=85)
        print('rendered', tid)
    print('DONE')
