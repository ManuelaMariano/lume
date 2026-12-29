# Avisos de terceiros

Todas as dependências estão copiadas localmente (sem CDN). Textos completos das licenças em `vendor/licenses/`.

| Componente | Versão | Arquivo no projeto | Licença | Origem |
|---|---|---|---|---|
| jsPDF | 4.2.1 | `vendor/jspdf.umd.min.js` | MIT — `vendor/licenses/jspdf-MIT.txt` | npm `jspdf` |
| fflate | 0.8.2 | `vendor/fflate.js` (build ESM para navegador) | MIT — `vendor/licenses/fflate-MIT.txt` | npm `fflate` |
| exifr (lite) | 7.1.3 | `vendor/exifr-lite.js` | MIT — `vendor/licenses/exifr-MIT.txt` | npm `exifr` |
| qrcode-generator | 2.0.4 | `vendor/qrcode.js` | MIT — `vendor/licenses/qrcode-generator-MIT.txt` | npm `qrcode-generator` (Kazuhiko Arase) |
| Poppins | @fontsource/poppins 5.x | `assets/fonts/poppins-*.woff2` | SIL OFL 1.1 — `vendor/licenses/OFL-Poppins.txt` | The Poppins Project Authors |
| Doto | @fontsource/doto 5.x | `assets/fonts/doto-*.woff2` | SIL OFL 1.1 — `vendor/licenses/OFL-Doto.txt` | The Doto Project Authors |

“QR Code” é marca registrada da DENSO WAVE INCORPORATED.

Ferramentas só de desenvolvimento (não vão para o site): Playwright 1.63.0 (Apache-2.0) e pdfjs-dist 6.2.108 (Apache-2.0), instaladas via `npm install`.

Material próprio do projeto: logo, estrela cromada, câmera Y2K (`js/art.js`), ícones (`js/icons.js`), sons sintetizados com Web Audio (`js/fx.js`), ícones do app (`tools/make-icons.py`) e imagens de demonstração (`tools/make-demo-images.py`). As imagens de referência em `docs/referencias/` foram fornecidas pela autora e servem apenas como guia de design; **não são usadas na aplicação**.
