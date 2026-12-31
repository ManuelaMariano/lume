# HANDOFF — próximo desenvolvedor

**Versão:** 0.4.0 (2026-12-31), “Álbum de memórias”, na branch `album-de-memorias`. **Não está na `main` nem no site: aguarda a aprovação da autora.** 71 testes automatizados e 47 etapas em celulares emulados passando no Chromium.

## Ponto exato de parada
Salvamento, rascunhos, Meu álbum, Salvar na galeria e backup prontos e testados sem aparelho real. A `main` alimenta o site: trabalhe em branch e peça o aval da autora antes de juntar.

## Como rodar
```bash
npm start                      # http://localhost:8080/lume/
npm install && npx playwright install chromium && npm test
```

## Primeira tarefa a fazer
**Testar em celular de verdade** (roteiro em `TESTES.md`): escolher foto da galeria, guardar, fechar e reabrir, Salvar na galeria e Compartilhar no Android e no iPhone. Depois, a impressão física.

## Cuidados desta versão
- Os rascunhos ficam no store `kv` (`draft:<id>` e `draft-photo:<id>:<foto>`) para não aumentar `DB_VERSION`: um banco mais novo impediria a 0.3.1 de abrir numa eventual volta.
- Nunca guarde um `File` direto no IndexedDB; copie os bytes (`js/photos.js`).
- A autora pediu para não usar Supabase, login, banco externo, APK nem serviços pagos nesta etapa. O item Google Drive do `ROADMAP.md` só anda se ela retomar.
- O `id: "./"` do manifesto vale como a raiz da origem, não `/lume/`. Não mude (trocaria a identidade de quem já instalou), mas qualquer cópia, como `/lume/teste/`, precisa de um `id` próprio.
- Antes de qualquer mudança, leia `AGENTS.md`.

## Para publicar no GitHub Pages
```bash
git remote add origin https://github.com/ManuelaMariano/lume.git
git push -u origin main
```
Depois: Settings → Pages → branch `main`, pasta raiz. Endereço: https://manuelamariano.github.io/lume/
