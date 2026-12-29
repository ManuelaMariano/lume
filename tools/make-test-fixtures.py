# Gera as imagens de teste em tests/fixtures (requer Pillow).  Uso: python3 tools/make-test-fixtures.py
from PIL import Image, ImageDraw
import os
OUT = os.path.join(os.path.dirname(__file__), '..', 'tests', 'fixtures')
img = Image.new('RGB', (1200, 800), (90, 40, 150)); d = ImageDraw.Draw(img)
for i in range(0, 1200, 40): d.line((i, 0, i, 800), fill=(110, 60, 170), width=2)
d.polygon([(200, 400), (500, 150), (500, 300), (1000, 300), (1000, 500), (500, 500), (500, 650)], fill=(255, 230, 120))
ex = img.getexif(); ex[0x0112] = 6; ex[0x010F] = 'Exemplo'; ex[0x0110] = 'Camera Teste 2000'
sub = ex.get_ifd(0x8769); sub[0x9003] = '2026:09:14 21:30:00'; sub[0x8827] = 400; sub[0x829D] = 2.8; sub[0x829A] = 1/125
img.save(f'{OUT}/exif-orientacao-6.jpg', exif=ex.tobytes(), quality=90)
Image.new('RGB', (320, 200), (200, 120, 220)).save(f'{OUT}/baixa-resolucao.jpg', quality=85)
p = Image.new('RGB', (1800, 1200), (240, 180, 90)); ImageDraw.Draw(p).ellipse((600, 300, 1200, 900), fill=(120, 20, 160)); p.save(f'{OUT}/grande.png')
open(f'{OUT}/corrompido.jpg', 'wb').write(b'\xff\xd8\xff\xe0' + b'not really a jpeg' * 20)
open(f'{OUT}/texto.txt', 'w').write('isto não é imagem')
print('fixtures ok')
