# Changelog

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/); versionamento [SemVer](https://semver.org/lang/pt-BR/).

## [0.4.0] — aguardando aprovação
### Corrigido
- **Falha ao guardar ingressos com foto.** O app guardava uma referência ao arquivo da galeria; se o sistema o movia, apagava ou retirava a permissão, o navegador recusava a gravação e repetir nunca funcionava. Agora os bytes são copiados na escolha da foto.
- Conexão com o banco encerrada pelo sistema deixava o app sem salvar até recarregar. Agora ela é reaberta e a gravação repetida.
- Foto original ilegível não impede mais abrir, exportar nem fazer backup: usa-se a versão reduzida, com aviso.
- Botões fixos do editor paravam no meio da tela no motor WebKit.
- Início vazio ficava mais largo que telas de 320 px e o “Pular” do tutorial não respondia ao toque.
- Texto “null” na revisão de memórias sem algumas informações; Esc rápido não fechava janelas.

### Adicionado
- Rascunho automático, que volta depois de fechar ou recarregar, e “Continue de onde parou” no Início.
- Conferência da gravação antes de confirmar, com Tentar novamente, Salvar imagem no dispositivo e Recuperar rascunho em caso de falha.
- **Meu álbum**: páginas por mês, contagem, lista ou grade, busca por lugar, filtro por categoria, ordem e tela ampliada.
- **Salvar na galeria** em um toque (JPEG) e “Mais formatos”; nomes como `lume-show-2026-12-30.jpg`.
- “Baixar fotos do álbum” (ZIP com JPEGs) e estado do armazenamento no Perfil.
- 26 testes em `tests/album.mjs` e jornada em celulares emulados em `tests/celular.mjs`.

### Alterado
- “Salvar ingresso” virou “Guardar memória ♡”; a aba Ingressos virou Álbum (os endereços antigos continuam valendo).
- Fotos acima de 4096 px ou 10 MB são reduzidas ao entrar; o backup é montado sem carregar tudo na memória e valida números e espaço ao restaurar.
- O Service Worker abre a página e os arquivos sempre da mesma versão e só mexe no próprio cache.
- Banco (versão 1) e formato de backup (2) não mudaram: dá para voltar à 0.3.1 sem perder dados.

## [0.3.1] — 2026-12-30
### Segurança
- fflate 0.8.4: um ZIP malformado travava a aba ao restaurar ([GHSA-px8p-9vwx-vf98](https://github.com/advisories/GHSA-px8p-9vwx-vf98)). Agora é recusado com mensagem.
- O Service Worker só guarda a própria página do app como cópia offline. Antes, abrir um endereço inexistente dentro de `/lume/` substituía o app sem internet.
- `npm start` escuta só neste computador (use `HOST=0.0.0.0` para testar no celular), não serve pastas ocultas e não cai com endereço inválido.

### Adicionado
- Aviso, ao fazer backup, de que as fotos originais podem conter o local gravado pela câmera.

### Alterado
- Mesclar um backup mantém as fotos e categorias que já existem com o mesmo ID; só os itens novos entram.

## [0.3.0] — 2026-12-30
### Adicionado
- Etapa Estilo em três grupos: **Cores**, **Texturas** e **Enfeites**. O formato do ingresso, o verso e o recorte da foto não mudam.
- 12 paletas novas; “Ajustar cores” para fundo, canhoto, borda, texto e detalhes; conta-gotas da foto calculado no aparelho; aviso e correção de texto com pouco contraste; “Voltar às cores do tema”.
- 10 texturas vetoriais estáticas, com intensidade, “Liso” e aplicação no papel, no canhoto ou nos dois. Ficam atrás do conteúdo.
- 25 enfeites vetoriais originais, com arrastar, tamanho, rotação, espelhar, duplicar, remover, posições prontas, ampliar a prévia e teclado. Eles desviam de textos, códigos, picote e área de corte.
- “Desfazer” e “Remover enfeites”.
- Favorito visível na coleção mesmo sem a estrela decorativa (só na tela).

### Alterado
- Backup no formato 2 (cores próprias, textura, enfeites e semente). Backups do formato 1 continuam aceitos; versões anteriores do app recusam o formato 2 e pedem atualização.
- `npm test` roda em processos paralelos (`tests/run.mjs`).

## [0.2.0] — 2026-12-29
### Adicionado
- Diálogo “Guardar uma cópia”: compartilha o ZIP pelo menu do sistema (Google Drive, iCloud, WhatsApp, e-mail) quando o navegador permite, ou baixa o arquivo.
- Lembrete de backup no Início (3+ ingressos; sem backup, há 30+ dias ou 5+ mudanças), com opção “Depois” (7 dias).
- Aviso, no primeiro ingresso salvo, de que os dados ficam só neste navegador.
- Data do último backup e mudanças pendentes no Perfil.

### Corrigido
- Foco não voltava ao card ao fechar o detalhe quando a lista era redesenhada.

## [0.1.0] — 2026-12-29
Primeira versão completa e utilizável.

### Adicionado
- Identidade visual Y2K: logo “lume.”, estrela cromada, câmera prateada, banner “Nova memória”, barra inferior com 4 abas.
- IndexedDB com migrações versionadas: memórias, fotos (original + tela + miniatura), álbuns, categorias, perfil e configurações.
- Editor em 4 etapas com várias fotos, capa, recorte (arrasto, zoom, rotação, teclado), EXIF (orientação e data), validação em pt-BR.
- Modelo central do ingresso 3:1 (SVG na tela, Canvas no PNG/PDF) com 6 temas, 3 fontes, 6 filtros, 3 bordas, adesivos, código de barras e QR Code local no verso.
- Tela Ingressos: coluna única, busca, filtros por ano/categoria/favoritos, seleção múltipla, carregamento progressivo, favorito pela estrela.
- Detalhe com virada 3D, Imprimir em destaque, Editar, Favoritar, Compartilhar, Baixar, Duplicar e Excluir (com confirmação).
- Impressão: P/M/G/personalizado, A4 retrato/paisagem, margens, espaçamento, cópias, linhas de corte, frente e verso com ajuste da virada, prévia real, `window.print()`, PDF em mm, folha de teste, alerta de ppp.
- Exportação PNG, JPEG, stories, post e PDF; Web Share API com arquivos.
- Acervo com álbuns, filtros, visualizador com EXIF (sem GPS).
- Perfil local, estatísticas, preferências, instalação, tutorial, privacidade, créditos.
- Backup/restauração ZIP com validação, mesclar/substituir e transação única.
- Demonstração com dados fictícios separados.
- PWA com manifesto, ícones, Service Worker com cache versionado e uso offline.
- 24 testes de aceitação Playwright, checagens estáticas e documentação de continuidade.
