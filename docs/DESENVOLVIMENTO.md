# Para quem desenvolve o Atlas

```bash
git clone https://github.com/nabikendo/socrative-search-lab.git
cd socrative-search-lab
npm install
npm run dev     # desenvolvimento com recarga automática (Vite)
npm test        # testes automáticos
npm start       # compila e inicia o servidor (porta 8080)
```

Requer Node.js **24 ou mais novo** (recomendado: **26 LTS**; os pacotes ZIP já trazem o Node 26, e os instaladores do Windows e do Linux trazem o Electron 43, que embute o Node 24). Variáveis opcionais: `PORT`, `ATLAS_PIN`, `ATLAS_DATA_DIR`, `ATLAS_EXPORT_DIR` (pasta das cópias automáticas). Em vez de variáveis de ambiente, dá para criar um arquivo `atlas.env` ao lado do `server.mjs`, com linhas como `PORT=8080` e `ATLAS_PIN=123456`.

Scripts úteis: `npm test`, `npm run test:coverage` (cobertura de testes), `npm run dev:server` (reinicia sozinho ao salvar).

```text
server.mjs        servidor HTTP, rotas e regras de acesso
lib/              banco SQLite (node:sqlite), DOCX, IA em nuvem, presença, limpeza, modo de teste, SGE (sge-import.mjs lê todas as turmas) e dados do ENEM (lib/enem-data)
shared/           regras de prova, notas, embaralhamento, leitura de listas e matrizes ENEM/SAEB (usadas no servidor e no navegador)
src/professor/    painel do professor (Início, Turma, Provas, Banco, Descritores, ENEM, Resultados, Ajuda e Ajustes)
src/prova.js      tela do aluno, com fila offline
src/quiz*.js      quiz ao vivo: celular do aluno (quiz.js) e telão (quiz-telao.js); as regras ficam em lib/live-quiz.mjs
src/styles/       sistema de design (claro e escuro, sem fontes externas): hig.css traz o Liquid Glass e material.css, o Material 3
desktop/          aplicativo para computador (Electron): janela, perfis, atualizações, firewall e janela do SGE
android/          aplicativo Android: roda o Atlas no próprio celular (WebView e Node) ou abre o do computador
build/            ícones (build/icones traz os desenhos; `node scripts/icones.mjs` gera os demais) e arquivos da loja de aplicativos do Linux
public/matrizes/  PDF oficial da Matriz de Referência do ENEM
scripts/          verificação do Node e montagem dos pacotes prontos (package.sh)
.github/workflows desktop-windows.yml (instaladores Windows e Linux), android.yml (APK), pacotes.yml (pacotes ZIP), ci.yml (testes)
test/             testes automáticos
docs/             GUIA.md (guia do professor), NOVIDADES.md (o que mudou em cada versão), AUDIT.md (auditoria de segurança), ROADMAP.md (próximos passos)
```

## Pacotes prontos (ZIP)

O fluxo `.github/workflows/pacotes.yml` roda os testes, monta os pacotes para Windows, Mac (Apple e Intel) e Linux, com o Node.js dentro, e os anexa à página Releases. A publicação de uma versão estável (veja abaixo) já dispara esse fluxo sozinha. Também dá para rodar manualmente em **Actions → Pacotes prontos para usar → Run workflow**, informando a versão (por exemplo, `v1.6.0`).

## Publicar o aplicativo Android

O projeto fica em `android/` (Java, sem bibliotecas externas) e é compilado por `.github/workflows/android.yml` a cada mudança nessa pasta na branch `main`. Para anexar o APK à release da versão do `package.json`, use `[publish atlas apk]` na mensagem do commit ou rode o fluxo em **Actions → Atlas Android → Run workflow** marcando *publish*. A assinatura vem dos segredos `ATLAS_KEYSTORE_B64` e `ATLAS_KEYSTORE_PASSWORD` do repositório; guarde uma cópia da chave, pois sem ela as próximas versões não instalam por cima das anteriores. Os celulares só avisam da versão nova depois que o `Atlas-Android-….apk` está anexado à release estável mais recente.

## Publicar o instalador do Windows e do Linux

O instalador (Electron) é gerado por `.github/workflows/desktop-windows.yml` a cada push na branch `main` que mexa no código. Ele roda os testes, empacota, abre o app empacotado para conferir o painel e só então publica, se a mensagem do commit tiver uma marca:

- `[publish atlas stable]` com versão `1.2.0` no `package.json`: cria a release estável (publica `latest.yml` e também `beta.yml`, para quem está no canal beta atualizar);
- `[publish atlas beta]` com versão `1.2.0-beta.N`: cria um pré-lançamento.

No mesmo fluxo, o job Linux gera o `.deb` e o AppImage, instala o `.deb` num Ubuntu limpo, confere o painel e anexa os dois arquivos (com `latest-linux.yml`/`beta-linux.yml`) à mesma release. Antes de uma estável, o `build.publish` do `package.json` deve estar com `channel: latest` e `releaseType: release`. A cada versão, acrescente as novidades em `docs/NOVIDADES.md` e as notas em `build/linux/br.com.atlas.provas.metainfo.xml` (é o que a loja de aplicativos do Linux mostra; o teste `test/linux-metainfo.test.js` cobra). O ícone fica em `build/icon.svg`; os PNG de `build/icon.png` e `build/icons/` são gerados a partir dele.

A versão precisa ser nova: o GitHub recusa uma tag que já existe, e o atualizador só oferece versões maiores.
