# Gera imagens de demonstração e ícones do lume. (obras originais, CC0)
import math, random, sys, os
from PIL import Image, ImageDraw, ImageFilter, ImageFont
OUT = sys.argv[1]
random.seed(7)
W, H = 1600, 1200

def vgrad(w, h, stops):
    img = Image.new('RGB', (w, h)); px = img.load()
    for y in range(h):
        t = y / (h - 1)
        for i in range(len(stops) - 1):
            (t0, c0), (t1, c1) = stops[i], stops[i + 1]
            if t0 <= t <= t1:
                k = (t - t0) / (t1 - t0 or 1); c = tuple(int(c0[j] + (c1[j] - c0[j]) * k) for j in range(3)); break
        for x in range(w): px[x, y] = c
    return img

def overlay(base, layer, blur=0):
    if blur: layer = layer.filter(ImageFilter.GaussianBlur(blur))
    base.paste(Image.alpha_composite(base.convert('RGBA'), layer).convert('RGB'))

# 1) Show
img = vgrad(W, H, [(0, (18, 4, 40)), (0.55, (40, 10, 80)), (1, (8, 2, 18))])
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
for cx in (300, 800, 1300):
    d.polygon([(cx - 30, 360), (cx + 30, 360), (cx + 420, H), (cx - 420, H)], fill=(170, 110, 255, 60))
overlay(img, L, 30)
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
d.rectangle((520, 300, 1080, 560), fill=(150, 110, 255, 255)); d.rectangle((160, 330, 380, 520), fill=(120, 80, 240, 230)); d.rectangle((1220, 330, 1440, 520), fill=(120, 80, 240, 230))
overlay(img, L, 18)
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
for i in range(70):
    x, y, r = random.randint(0, W), random.randint(150, 650), random.randint(4, 14)
    d.ellipse((x - r, y - r, x + r, y + r), fill=(230, 200, 255, random.randint(60, 200)))
overlay(img, L, 4)
d = ImageDraw.Draw(img)
for i in range(46):
    x = random.randint(-40, W + 40); y = random.randint(820, 1000); r = random.randint(38, 60)
    d.ellipse((x - r, y - r, x + r, y + r), fill=(6, 2, 12)); d.rounded_rectangle((x - r * 2, y + r * 0.6, x + r * 2, H + 40), radius=int(r), fill=(6, 2, 12))
for i in range(5):
    x = random.randint(100, W - 100); d.line((x, 900, x + random.randint(-40, 40), 640), fill=(6, 2, 12), width=26); d.ellipse((x - 26, 610, x + 26, 670), fill=(6, 2, 12))
img.save(f'{OUT}/show.jpg', quality=86)

# 2) Pôr do sol
img = vgrad(W, H, [(0, (70, 40, 130)), (0.32, (180, 90, 170)), (0.55, (255, 150, 110)), (0.6, (120, 70, 140)), (1, (40, 25, 70))])
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
d.ellipse((900, 560, 1060, 720), fill=(255, 210, 140, 255))
for i in range(12): d.rectangle((860 - i * 8, 735 + i * 22, 1100 + i * 8, 742 + i * 22), fill=(255, 190, 140, 120 - i * 8))
overlay(img, L, 6)
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
for i in range(9):
    y = random.randint(120, 480); x = random.randint(-200, W)
    d.ellipse((x, y, x + random.randint(300, 600), y + random.randint(30, 70)), fill=(255, 170, 200, 90))
overlay(img, L, 25)
d = ImageDraw.Draw(img)
d.polygon([(0, 700), (300, 610), (560, 650), (760, 720), (0, 760)], fill=(30, 15, 45))
def palm(x0, y0, h, lean):
    pts = [(x0 + lean * (t / 20) ** 2 * h * 0.25, y0 - h * t / 20) for t in range(21)]
    for i in range(20): d.line((pts[i], pts[i + 1]), fill=(18, 8, 28), width=int(22 - i * 0.6))
    tx, ty = pts[-1]
    for a in range(0, 360, 32):
        ang = math.radians(a + 10); length = h * 0.42
        ex, ey = tx + math.cos(ang) * length, ty + math.sin(ang) * length * 0.55 + length * 0.25
        mx, my = (tx + ex) / 2, (ty + ey) / 2 - 40
        d.polygon([(tx, ty), (mx, my - 18), (ex, ey), (mx, my + 10)], fill=(18, 8, 28))
palm(180, 1200, 820, 1.2); palm(420, 1200, 640, -0.8); palm(1450, 1200, 760, -1.1)
d.rectangle((0, 1150, W, H), fill=(18, 8, 28))
img.save(f'{OUT}/por-do-sol.jpg', quality=86)

# 3) Margaridas
img = vgrad(W, H, [(0, (10, 28, 16)), (1, (22, 50, 28))])
d = ImageDraw.Draw(img)
for i in range(1600):
    x = random.randint(0, W); y = random.randint(0, H); h = random.randint(40, 140)
    g = random.randint(50, 120); d.line((x, y, x + random.randint(-20, 20), y - h), fill=(20, g, 35), width=random.randint(2, 5))
def daisy(cx, cy, r):
    L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dd = ImageDraw.Draw(L)
    for a in range(0, 360, 18):
        ang = math.radians(a); px, py = cx + math.cos(ang) * r * 0.62, cy + math.sin(ang) * r * 0.62 * 0.8
        petal = Image.new('RGBA', (int(r * 1.3), int(r * 0.42)), (0, 0, 0, 0)); pd = ImageDraw.Draw(petal)
        pd.ellipse((0, 0, petal.width - 1, petal.height - 1), fill=(250, 250, 245, 255))
        petal = petal.rotate(-a, expand=True)
        L.alpha_composite(petal, (int(px - petal.width / 2), int(py - petal.height / 2)))
    dd.ellipse((cx - r * 0.3, cy - r * 0.26, cx + r * 0.3, cy + r * 0.26), fill=(250, 200, 40, 255))
    img.paste(Image.alpha_composite(img.convert('RGBA'), L).convert('RGB'))
for cx, cy, r in [(520, 520, 150), (930, 700, 170), (1240, 420, 120), (300, 860, 110), (1400, 900, 130), (760, 300, 90)]:
    d.line((cx, cy, cx + random.randint(-30, 30), H), fill=(40, 110, 50), width=8); daisy(cx, cy, r)
img.save(f'{OUT}/margaridas.jpg', quality=86)

# 4) Roda-gigante
img = vgrad(W, H, [(0, (40, 30, 110)), (0.6, (120, 80, 170)), (1, (60, 40, 90))])
L = Image.new('RGBA', (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(L)
cx, cy, R = 820, 600, 470
d.ellipse((cx - R, cy - R, cx + R, cy + R), outline=(255, 170, 230, 255), width=8)
d.ellipse((cx - R * 0.8, cy - R * 0.8, cx + R * 0.8, cy + R * 0.8), outline=(255, 150, 220, 200), width=5)
for k in range(16):
    a = math.radians(k * 22.5); x, y = cx + math.cos(a) * R, cy + math.sin(a) * R
    d.line((cx, cy, x, y), fill=(255, 190, 240, 220), width=4)
    for t in range(1, 10):
        px, py = cx + math.cos(a) * R * t / 10, cy + math.sin(a) * R * t / 10
        d.ellipse((px - 5, py - 5, px + 5, py + 5), fill=(255, 220, 250, 255))
    d.rounded_rectangle((x - 26, y - 8, x + 26, y + 40), radius=10, fill=(255, 140, 210, 255))
overlay(img, L, 2)
G = L.filter(ImageFilter.GaussianBlur(16)); overlay(img, G)
d = ImageDraw.Draw(img)
d.polygon([(cx, cy), (cx - 330, H), (cx - 290, H)], fill=(30, 20, 50)); d.polygon([(cx, cy), (cx + 330, H), (cx + 290, H)], fill=(30, 20, 50))
for i in range(18):
    x = random.randint(-50, 300); y = random.randint(700, 1200); r = random.randint(40, 110)
    d.ellipse((x - r, y - r, x + r, y + r), fill=(20, 15, 30))
img.save(f'{OUT}/roda-gigante.jpg', quality=86)
print('demo ok')
