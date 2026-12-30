# HANDOFF — próximo desenvolvedor

**Versão:** 0.3.1 (2026-12-30), correções de segurança na branch `correcoes-seguranca`, **aguardando aprovação da autora**; a 0.3.0 está na `main` · **Estado:** cores, texturas e enfeites Y2K na etapa Estilo; 45/45 testes automatizados passando no Chromium.

## Ponto exato de parada
Todas as 10 etapas do plano foram implementadas: identidade e navegação, IndexedDB, editor, coleção/detalhe, impressão/PDF/download, acervo/álbuns/perfil, backup, PWA/offline, animações/acessibilidade/responsividade, testes e documentação. O repositório é `ManuelaMariano/lume`. A `main` alimenta o site: trabalhe em branch e peça o aval da autora antes de juntar. `node tests/comparacao.mjs` gera a comparação visual (original + quatro combinações).

## Como rodar
```bash
npm start                      # http://localhost:8080/lume/
npm install && npx playwright install chromium && npm test
```

## Primeira tarefa a fazer
**Teste de impressão física** (roteiro no fim de `TESTES.md`) e testes no iPhone/Safari. São os riscos principais que não puderam ser verificados aqui. Registre os resultados em `TESTES.md` e ajuste `js/print.js` se precisar.

## Depois
Seguir `ROADMAP.md`. A próxima funcionalidade decidida é a **sincronização com Google Drive** (v0.3) — precisa que a autora crie o Client ID no Google Cloud antes. Antes de qualquer mudança, leia `AGENTS.md` — especialmente as regras para preservar os dados (migrações do IndexedDB e `VERSION` do `sw.js`).

## Para publicar no GitHub Pages
```bash
git remote add origin https://github.com/ManuelaMariano/lume.git
git push -u origin main
```
Depois: Settings → Pages → branch `main`, pasta raiz. Endereço: https://manuelamariano.github.io/lume/
