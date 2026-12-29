import math, sys
from PIL import Image, ImageDraw, ImageFilter
OUT = sys.argv[1]
def bez(p0, p1, p2, p3, n=40):
    return [tuple((1-t)**3*p0[i] + 3*(1-t)**2*t*p1[i] + 3*(1-t)*t**2*p2[i] + t**3*p3[i] for i in range(2)) for t in [k/n for k in range(n+1)]]
def star_pts(cx, cy, s):
    # mesmo desenho de STAR_PATH (100x100)
    P = [((50,0),(54,34),(66,46),(100,50)), ((100,50),(66,54),(54,66),(50,100)), ((50,100),(46,66),(34,54),(0,50)), ((0,50),(34,46),(46,34),(50,0))]
    pts = []
    for seg in P: pts += bez(*seg)
    return [(cx + (x-50)*s/100, cy + (y-50)*s/100) for x, y in pts]
def icon(size, maskable=False):
    S = size * 4
    img = Image.new('RGBA', (S, S), (0,0,0,0))
    bg = Image.new('RGBA', (S, S))
    px = bg.load()
    for y in range(S):
        t = y / S
        c = (int(160 + (86-160)*t), int(70 + (7-70)*t), int(239 + (143-239)*t), 255)
        for x in range(S): px[x, y] = c
    mask = Image.new('L', (S, S), 0)
    if maskable: ImageDraw.Draw(mask).rectangle((0,0,S,S), fill=255)
    else: ImageDraw.Draw(mask).rounded_rectangle((0,0,S-1,S-1), radius=int(S*0.23), fill=255)
    img.paste(bg, (0,0), mask)
    d = ImageDraw.Draw(img)
    k = 0.62 if maskable else 0.8
    # órbita
    ell = Image.new('RGBA', (S, S), (0,0,0,0)); ed = ImageDraw.Draw(ell)
    w = S*0.86*k/0.8; h = S*0.3*k/0.8
    ed.ellipse((S/2-w/2, S/2-h/2, S/2+w/2, S/2+h/2), outline=(230,210,255,200), width=max(2, S//110))
    ell = ell.rotate(18, resample=Image.BICUBIC)
    img.alpha_composite(ell)
    # estrela cromada
    st = star_pts(S/2, S/2, S*0.78*k)
    shade = Image.new('RGBA', (S, S), (0,0,0,0)); ImageDraw.Draw(shade).polygon([(x+S*0.012, y+S*0.02) for x, y in st], fill=(40,0,70,110))
    img.alpha_composite(shade.filter(ImageFilter.GaussianBlur(S*0.015)))
    chrome = Image.new('RGBA', (S, S)); cp = chrome.load()
    stops = [(0,(255,255,255)),(0.3,(185,185,198)),(0.5,(255,255,255)),(0.72,(124,124,140)),(1,(233,233,242))]
    for y in range(S):
        for x in range(0, S, 1):
            t = min(1, max(0, ((x + y) / (2*S) - 0.5) * 1/k + 0.5))
            for i in range(len(stops)-1):
                if stops[i][0] <= t <= stops[i+1][0]:
                    a = (t - stops[i][0]) / (stops[i+1][0]-stops[i][0]); c = tuple(int(stops[i][1][j] + (stops[i+1][1][j]-stops[i][1][j])*a) for j in range(3)); break
            cp[x, y] = c + (255,)
    sm = Image.new('L', (S, S), 0); ImageDraw.Draw(sm).polygon(st, fill=255)
    img.paste(chrome, (0,0), sm)
    return img.resize((size, size), Image.LANCZOS)
for name, size, m in [('icon-192.png',192,False),('icon-512.png',512,False),('icon-maskable-512.png',512,True),('apple-touch-icon.png',180,True),('favicon-32.png',32,False)]:
    icon(size, m).save(f'{OUT}/{name}')
print('icons ok')
