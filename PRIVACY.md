# Privacidade — lume.

## Onde ficam os dados
- Fotos, ingressos, álbuns, categorias, perfil e preferências ficam **somente no IndexedDB do navegador**, no aparelho em uso.
- O rascunho do que você está criando também fica nesse armazenamento, com as fotos escolhidas, até você guardar a memória ou descartar.
- Não existe conta, servidor, banco remoto, analytics, rastreadores ou upload automático.
- O app pode pedir ao navegador armazenamento persistente (`navigator.storage.persist`) para reduzir o risco de limpeza automática.
- As fotos **originais** são guardadas como estão (podem conter metadados da câmera). As muito grandes (acima de 4096 px ou 10 MB) são reduzidas no próprio aparelho, e essa cópia não leva os metadados. O lume. lê apenas data, modelo da câmera, ISO, abertura, velocidade e distância focal; **coordenadas GPS nunca são lidas nem exibidas**.
- Imagens geradas para baixar ou compartilhar (PNG, JPEG, stories, post, PDF) são redesenhadas no Canvas e **não levam EXIF nem localização**.
- Links de música abrem páginas externas, sujeitas às políticas desses sites. O QR Code é gerado localmente e aponta só para o link informado.

## Riscos de perda
Trocar de aparelho ou de navegador, usar navegação privada, limpar os dados do site ou desinstalar o app pode apagar as memórias. **Faça backups periódicos.**

## Como exportar
Perfil → **Fazer backup do Lume**. O arquivo contém as fotos originais, os dados em JSON e um manifesto versionado. Guarde-o em local seguro e não o envie a outras pessoas: as fotos vão como foram tiradas e podem conter data, câmera e **localização (GPS)**. Para mostrar um ingresso a alguém, use Compartilhar ou Salvar na galeria no próprio ingresso.

## Como restaurar
Perfil → **Restaurar backup** → escolha o ZIP → confira o resumo → **Mesclar** ou **Substituir**. Se a restauração falhar, a coleção atual permanece intacta.

## Como excluir
- Um ingresso: abra-o → Excluir (fotos usadas em outros ingressos ou álbuns são mantidas).
- Uma foto solta: Acervo → foto → Excluir.
- Tudo: Perfil → **Apagar todos os dados** (pede para digitar APAGAR).
- Também é possível limpar os dados do site nas configurações do navegador.
