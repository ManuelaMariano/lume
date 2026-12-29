# Cuidados com o acervo

Este documento descreve os critérios de segurança do acervo.

> **Estado (v0.2.0):** backup ZIP, restauração com prévia (mesclar ou substituir), lembrete de backup e os critérios 1–4 abaixo estão implementados e cobertos por testes automatizados — ver [TESTES.md](../TESTES.md). O critério 5 (aba de rede) e o teste em aparelhos reais ainda precisam ser feitos manualmente. O banco se chama `lume` e o cache do Service Worker usa o prefixo `lume-app-`.

## Para quem guarda as fotos

- Mantenha as fotos originais. Ao criar ingressos, exporte também uma cópia do acervo para um local seguro fora do navegador.
- Faça outra cópia antes de trocar de aparelho, navegador, endereço do site ou versão do aplicativo. O modo privado pode descartar os dados ao encerrar a sessão.
- Ao restaurar, confira se as fotos abrem e se os versos e álbuns foram recuperados antes de remover a cópia anterior.
- Uma imagem do ingresso serve para compartilhar. O backup precisa conter as fotos, os textos e as relações entre eles para permitir edições futuras.
- O arquivo de backup contém informações pessoais. Mantenha-o fora de repositórios, issues e anexos públicos.

## Critérios para liberar uma atualização

1. Use um nome estável e exclusivo para a base IndexedDB do lume. A versão do esquema pode mudar sem trocar o nome da base. Migre os registros em transações e, se algo falhar, preserve os dados da versão anterior.
2. Mantenha os arquivos do aplicativo separados dos dados pessoais. O service worker deve limpar apenas caches antigos com prefixo próprio. Nunca apague todos os bancos ou caches da origem.
3. Exporte um ZIP com manifesto versionado, registros e fotos reais. Verifique tipos, tamanhos, IDs e vínculos na importação. Ofereça uma prévia antes de mesclar ou substituir. Um arquivo inválido não pode apagar a coleção.
4. Teste com dois ingressos que usam a mesma foto. Exclua um deles, atualize o aplicativo e confirme que a foto do outro ainda abre. Exporte, restaure em um perfil limpo e confira os arquivos, o texto do verso, os recortes e os favoritos.
5. Confira na aba de rede do navegador que nenhuma foto, EXIF ou história sai do dispositivo sem ação de compartilhamento. Não inclua dados pessoais nas capturas usadas no README.

## Limites do armazenamento local

Os dados dependem do navegador, do perfil e da origem. Caminhos diferentes no mesmo domínio podem compartilhar a mesma origem. Em GitHub Pages, outros projetos servidos em manuelamariano.github.io podem compartilhar o armazenamento. Um nome de banco diferente evita colisões acidentais, mas não isola acessos. Para fotos pessoais, avalie uma origem exclusiva e não carregue scripts de terceiros sem revisão.

O navegador pode remover dados sob pressão de espaço. Solicitar armazenamento persistente pode reduzir esse risco, sem garantir a recuperação após exclusão manual. Uma versão APK com armazenamento próprio pode exigir importação do backup.

[Referência sobre armazenamento no navegador](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
