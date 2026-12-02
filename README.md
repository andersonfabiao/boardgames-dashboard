# Boardgames Dashboard

Dashboard público para Azul e 7 Wonders. O histórico compartilhado é lido do Supabase; o arquivo `data/partidas.json` continua como cópia pública de contingência.

## Inserir uma partida

Use **Área do administrador** no site e informe o e-mail e a senha do administrador cadastrados no Supabase Auth. Após entrar, aparecem os controles de **Nova partida** e **Importar**. As novas partidas são gravadas na tabela `public.matches` (e novos jogadores em `public.players`) e ficam visíveis para todos. O formulário não oferece edição ou exclusão.

A tabela permite leitura pública, mas só uma sessão autenticada listada no esquema privado do banco pode inserir. A checagem administrativa usa uma função RPC protegida e o RLS continua sendo a barreira de escrita. A chave incluída em `supabase-config.js` é publicável e limitada pelas políticas; nunca use uma chave `sb_secret_` no navegador.

## Supabase

- Projeto: `boardgames-dashboard` (São Paulo)
- Tabelas: `public.matches` e `public.players`
- Lista administrativa privada: `private.boardgames_admins`
- Esquema e políticas: `supabase/migrations/20261127131706_boardgames_schema.sql` e `supabase/migrations/20261201100000_players_table.sql`
- Dados históricos para reimportação: `supabase/seed.csv` (131 partidas)
- Auth: link por e-mail, com URLs de retorno para GitHub Pages e `localhost:8000`

Para reimportar o histórico, use Table Editor → `matches` → **Import data from CSV** e selecione `supabase/seed.csv`. A importação inicial já foi feita.

Para autorizar outro administrador em uma nova instalação, adicione seu e-mail à tabela privada pelo SQL Editor: `insert into private.boardgames_admins(email) values (lower('admin@example.com'));` (substitua pelo e-mail autorizado). Essa lista não é publicada com o site.

## Desenvolvimento

Execute `py -m http.server 8000` e abra `http://localhost:8000`. O site usa Chart.js, Supabase JS e fontes do Google Fonts via CDN.

O dashboard inclui evolução de pontuação, partidas e vitórias por jogador, médias, recordes, aproveitamento, diferença entre primeiro e segundo, gráficos de rosca, pontos por categoria, partidas por local e mapa. O mapa vetorial em `assets/paraiba-base.svg` usa limites estaduais do [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/), cujos dados são de domínio público segundo os [termos oficiais](https://www.naturalearthdata.com/about/terms-of-use/).
