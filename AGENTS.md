# AGENTS — instruções para agentes de programação (Codex, Claude, Copilot etc.)

## Antes de tudo
1. Leia `HANDOFF.md` (ponto de parada) e `CONTEXTO.md` (arquitetura e decisões).
2. Rode `npm run check` e `npm test` antes e depois de mudar código.

## Comandos
| Ação | Comando |
|---|---|
| Servir localmente em `/lume/` | `npm start` → http://localhost:8080/lume/ |
| Testes de aceitação (Playwright) | `npm install && npx playwright install chromium && npm test` (ou `CHROME_PATH=... npm test`) |
| Rodar só alguns testes | `ONLY="impress|backup" npm test` |
| Checagens rápidas | `npm run check` |
| Atualizar lista de cache offline | `npm run precache` (obrigatório ao adicionar/remover arquivos) |
| Capturas do README | `node tests/screenshots.mjs` |
| Regenerar ícones / demo / fixtures | `python3 tools/make-icons.py assets/icons`, `python3 tools/make-demo-images.py assets/demo`, `python3 tools/make-test-fixtures.py` (Pillow) |

Não há build. O que está no repositório é o que vai para o GitHub Pages.

## Convenções
- JavaScript moderno em módulos ES, sem framework. Textos da interface em **português do Brasil**.
- **Conteúdo do usuário só com `textContent`** (use `el()` de `utils.js`). `innerHTML`/`html:` apenas para SVG estático do próprio app.
- O visual do ingresso muda **somente** em `js/tickets.js` (`layoutTicket`). Tela, PNG e PDF dependem dele.
- Datas são strings `AAAA-MM-DD`. Nunca converta com `new Date('AAAA-MM-DD')` (desloca o fuso).
- Ícones: adicione em `js/icons.js` (traço 2px, grade 24). Nada de emojis como ícones de navegação.
- Dependências novas: copie o arquivo para `vendor/`, a licença para `vendor/licenses/`, atualize `THIRD-PARTY-NOTICES.md` e rode `npm run precache`. Nada de CDN.
- Commits pequenos em **Conventional Commits** (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`), versionamento semântico em `package.json`, `sw.js` (`VERSION`) e `CHANGELOG.md`.

## Cuidados para preservar os dados das pessoas
- **Nunca** apague ou recrie o banco `lume`. Mudou o esquema? Aumente `DB_VERSION` em `database.js` e acrescente `MIGRATIONS[n]` — não edite migrações antigas.
- Gravações relacionadas sempre numa única `tx()`. Não faça `await` de operações que não sejam do IndexedDB dentro de uma transação (ela fecha sozinha).
- Ao excluir memórias, preserve fotos usadas por outras memórias ou álbuns (`deleteMemory`).
- Restauração de backup: valide tudo antes, grave numa transação; em falha, nada muda.
- Formato do backup: `BACKUP_FORMAT` em `backup.js`. Mudou? Aumente e mantenha leitura das versões antigas.
- Ao publicar, aumente `VERSION` em `sw.js`; o SW só limpa caches `lume-app-*`, nunca o IndexedDB.
- Não adicione rastreadores, analytics, uploads ou chamadas a serviços externos. Não versione fotos reais ou backups.

## Ao terminar uma tarefa
Atualize `CHANGELOG.md`, `HANDOFF.md`, `TESTES.md` (resultados reais) e, se mudou arquitetura, `CONTEXTO.md`.
