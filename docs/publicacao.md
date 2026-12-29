# Integração e lançamento

## 1. Receber a primeira versão

> **Feito em 29/12/2026:** a versão 0.2.0 do aplicativo web foi integrada pela branch `integrar-aplicativo` e um pull request. O roteiro abaixo continua válido para as próximas entregas. O instalador Android ainda não existe.

O repositório foi iniciado com as referências de design. Para integrar a primeira versão, clone o histórico atual e abra uma branch.

```sh
git clone https://github.com/ManuelaMariano/lume.git
cd lume
git switch -c integrar-aplicativo
```

Se já houver um clone atualizado, crie a branch nele. Extraia o projeto recebido em uma pasta separada. Compare arquivos de mesmo nome antes de copiar. Preserve as referências em docs/design e concilie README e .gitignore. Evite incluir outro diretório .git ou uma segunda pasta raiz.

```sh
git status --short
git diff
git add -p
```

Use git add com os caminhos dos novos arquivos aprovados. Confira também arquivos que o navegador do GitHub pode aceitar mesmo quando estão no .gitignore. Não publique álbuns, fotos particulares, backups, chaves de assinatura ou senhas.

```sh
git diff --cached --stat
git diff --cached --check
git commit -m "feat: integrar a primeira versão do lume."
git push -u origin integrar-aplicativo
```

Revise a comparação com main em um pull request. Antes de integrar, teste a restauração do acervo e registre o commit da última versão estável. Para desfazer uma alteração já compartilhada, prefira um commit de reversão que mantenha o histórico.

## 2. Web e PWA

- Se a versão final for estática, mantenha index.html na raiz publicada. Em Settings → Pages, escolha Deploy from a branch, main e / (root). Se houver uma etapa de build, configure Pages para publicar apenas a saída gerada por meio de GitHub Actions.
- Confira os caminhos de CSS, fontes, imagens, manifesto, start_url e escopo do service worker no subdiretório /lume/. Não use links temporários do ambiente de desenvolvimento.
- Teste a URL prevista https://manuelamariano.github.io/lume/ no celular e no computador. Após o primeiro carregamento, teste offline, instalação e atualização com um acervo de demonstração.
- Verifique criação, edição, exportação e impressão. Gere uma folha A4 com mais de uma página e confira as medidas do PDF em escala de 100%. Confira o [roteiro de backup](acervo.md).
- Só depois da validação, ative o link **Abrir lume.** no README e inclua o mesmo endereço em About. Registre as plataformas efetivamente testadas.

## 3. Android opcional

A versão instalável pelo navegador pode ser lançada antes do APK. A publicação no Pages não gera o instalador Android.

1. Prepare uma versão Android assinada, preservando o identificador do pacote e a chave de assinatura para futuras atualizações. Guarde a chave e uma cópia segura fora do repositório.
2. Teste instalação e atualização sem perda do acervo em um aparelho de teste. Confira exportação e restauração entre web e Android.
3. Em GitHub Releases, crie uma versão identificada por tag e anexe o arquivo assinado com o nome lume.apk. Inclua notas da versão e uma soma de verificação do arquivo.
4. Depois de verificar o download, adicione o botão de APK ao README. O link direto previsto usa /releases/latest/download/lume.apk e depende de o anexo existir com esse nome na versão estável mais recente.

[GitHub Pages](https://docs.github.com/pt/pages) · [Links de releases](https://docs.github.com/en/repositories/releasing-projects-on-github/linking-to-releases) · [Assinatura Android](https://developer.android.com/studio/publish/app-signing)
