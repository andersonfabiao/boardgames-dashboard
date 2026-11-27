# Boardgames Dashboard

Site estático para visualizar partidas de Azul e 7 Wonders. Este repositório contém somente a aplicação pública; o histórico real fica no repositório privado e não é copiado para cá.

## Dados privados

1. Para carregar os resultados, selecione **Carregar dados** e escolha o JSON privado do repositório `boardgames` ou a planilha original `.xlsx`.
2. Prefira a planilha quando quiser o mapa: as coordenadas estão na aba `Localização` e são associadas às partidas no próprio navegador.
3. O arquivo selecionado é lido localmente. O histórico importado e as partidas adicionadas ficam no armazenamento local desse navegador; o site não os envia ao GitHub nem sincroniza com outros dispositivos.
4. **Exportar dados** baixa uma cópia atualizada em JSON para você guardar no local privado. O arquivo original não é editado pelo site.

Não coloque o JSON, a planilha ou outro arquivo com partidas neste repositório público. O `.gitignore` bloqueia os formatos e pastas de dados mais comuns.

## Publicação

O site pode ser publicado pelo GitHub Pages a partir de `main` e da pasta raiz. Para executar localmente, use `py -m http.server 8000` e abra `http://localhost:8000`.

O dashboard mostra evolução de pontuação, partidas e vitórias por jogador, recordes, aproveitamento, diferença entre primeiro e segundo, gráficos de rosca, pontos por categoria e partidas por local. Ao carregar a planilha, o mapa usa as coordenadas da aba `Localização`; ele é desenhado localmente sobre um mapa vetorial estático e não consulta serviços de mapas.

O leitor de Excel (SheetJS), Chart.js e as fontes visuais são carregados por CDN; o conteúdo do arquivo selecionado não é enviado a esses serviços. O contorno cartográfico em `assets/paraiba-base.svg` foi preparado a partir dos limites estaduais do [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/), cujos dados estão em domínio público.
