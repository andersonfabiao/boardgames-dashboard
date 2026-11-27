# Boardgames Dashboard

Dashboard público de Azul e 7 Wonders. O histórico fica em `data/partidas.json`, é carregado automaticamente pelo site e inclui nomes, pontuações e coordenadas de locais. Esses dados foram publicados com autorização do grupo.

## Atualizar o histórico compartilhado

O formulário **Nova partida** salva partidas adicionais no navegador em uso. Para que todos os visitantes recebam uma atualização, exporte o histórico pelo botão **Exportar dados**, substitua `data/partidas.json` pelo arquivo exportado e envie a alteração para o branch `main`. O GitHub Pages publica a atualização automaticamente.

Os registros adicionais do navegador ficam em armazenamento local e não se sincronizam automaticamente com outros dispositivos. Para uma próxima partida, podemos ligar o formulário a uma base compartilhada com controle de acesso.

## Desenvolvimento

Para executar localmente, use `py -m http.server 8000` e abra `http://localhost:8000`. O site usa Chart.js e fontes do Google Fonts via CDN.

O dashboard inclui evolução de pontuação, partidas e vitórias por jogador, médias, recordes, aproveitamento, diferença entre primeiro e segundo, gráficos de rosca, pontos por categoria, partidas por local e mapa. O mapa vetorial em `assets/paraiba-base.svg` usa limites estaduais do [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/); seus dados estão em domínio público conforme os [termos oficiais](https://www.naturalearthdata.com/about/terms-of-use/).
