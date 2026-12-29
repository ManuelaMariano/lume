# HANDOFF — próximo desenvolvedor

**Versão:** 0.2.0 (2026-12-29) · **Estado:** primeiro marco + guarda de backup (compartilhar/lembrete), 25/25 testes automatizados passando no Chromium.

## Ponto exato de parada
Todas as 10 etapas do plano foram implementadas: identidade e navegação, IndexedDB, editor, coleção/detalhe, impressão/PDF/download, acervo/álbuns/perfil, backup, PWA/offline, animações/acessibilidade/responsividade, testes e documentação. Nada foi publicado: o repositório `ManuelaMariano/lume` **não foi criado** e nada foi enviado ao GitHub.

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
