# Boardgames Dashboard

Site estático para visualizar partidas de Azul e 7 Wonders. Este repositório contém somente a aplicação pública; o histórico real fica no repositório privado e não é copiado para cá.

## Dados privados

1. Obtenha uma cópia local de `data/partidas.json` no repositório privado `boardgames`.
2. Abra o site e selecione **Carregar JSON**.
3. O arquivo é lido no navegador. O histórico importado e as partidas adicionadas ficam no armazenamento local desse navegador; o site não os envia ao GitHub nem sincroniza com outros dispositivos.
4. **Exportar dados** baixa uma cópia atualizada para você guardar no local privado. O JSON original não é editado pelo site.

Não coloque o JSON, a planilha ou outro arquivo com partidas neste repositório público. O `.gitignore` bloqueia os formatos e pastas de dados mais comuns.

## Publicação

O site pode ser publicado pelo GitHub Pages a partir de `main` e da pasta raiz. Para executar localmente, use `py -m http.server 8000` e abra `http://localhost:8000`.

O visual usa fontes do Google Fonts e Chart.js via CDN. Os dados carregados pelo usuário são processados no navegador.
