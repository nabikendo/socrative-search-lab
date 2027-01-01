# Piloto do vidro novo (LiquidGlass 2.0)

Tela isolada em `/vidro-piloto` para comparar o vidro atual do Atlas com a
biblioteca [LiquidGlass](https://github.com/shayann07/liquidglass)
(`@shayxo.dev/liquidglass` 2.0.0 no npm, licença Apache-2.0, compatível com o
GPL-3.0 do Atlas). Não substitui o visual de nenhuma tela: prova, professor e
início continuam como estão e nem carregam esse código.

## Por que pela web, e não pelo Android

A biblioteca também tem versão Compose, mas ela exige `compileSdk` 37.1,
AGP 9.3.1 e Compose 1.13. O Atlas Android está em `compileSdk`/`targetSdk` 34,
sem Compose (Java + WebView): seria um salto grande de ferramentas só para
testar um efeito. Como as telas do Atlas já são web (computador/Electron,
celular e tablet pelo navegador/WebView), o componente web
`<liquid-glass>` entra sem salto nenhum — uma dependência de tela, no mesmo
lugar do KaTeX e do pdf.js.

## O que o piloto faz

- Cartão do vidro atual (`.glassy`) ao lado do mesmo cartão em
  `<liquid-glass>`, sobre fundo colorido e listrado, para ver a diferença.
- Barra em cápsula parecida com a da tela inicial.
- Controles: clareza (−1 a 1), tipo (normal/transparente/lente), reação ao
  toque e ligar/desligar a dobra da imagem (desligado mostra o vidro fosco).
- A linha de estado diz o que este navegador está desenhando de verdade:
  dobrando a imagem, fosco ou só a cor.
- Botões dentro do vidro contam toques, para provar que clique e foco
  continuam funcionando.

## Limites honestos

- Dobrar a imagem (refração) só no Chromium: Chrome, Edge, Electron do Atlas
  e WebView do Android. Firefox e Safari mostram vidro fosco (desfoque).
- Só o motor HTML da biblioteca. O motor exato (`engine="canvas"`, CanvasKit)
  ficou fora: são 7,3 MB de WebAssembly a mais, e ele só dobra uma imagem
  dada, não a página viva.
- Custo: cerca de 78 kB de JavaScript sem minificar, embutido no build e só
  no pacote desta tela. Nada é baixado da Internet (a aula é sem Internet).
- Nenhuma permissão nova, nenhum dado de aluno, nenhum toque no modo prova
  ou no anti-cola.
- A biblioteca é nova (2.0.0); por isso a versão está travada exata no
  `package.json`, e o piloto é uma tela que dá para apagar sem rastro:
  `vidro-piloto.html`, `src/vidro-piloto.js`, `test/vidro-piloto.test.js`,
  uma linha no `vite.config.js`, uma linha no `server.mjs` e a dependência.

## Como abrir

Com o Atlas rodando, abrir `/vidro-piloto` no mesmo endereço das outras
telas. No desenvolvimento: `npm run dev` e abrir `/vidro-piloto.html`.

## Se valer a pena depois

Os candidatos naturais, um de cada vez e com medição em aparelho real, são a
barra de abas do celular e os cartões da tela inicial — nunca a tela da prova
sem teste de desempenho com a turma conectada, porque o efeito gasta GPU.
