# Atlas — provas em rede local

O Atlas deixa você aplicar provas na sala de aula **sem Internet**. O seu computador funciona como "servidor": os alunos abrem a prova pelo navegador do celular, tablet ou Chromebook, conectados ao mesmo Wi‑Fi. Nada precisa ser instalado nos aparelhos dos alunos.

| Professor | Aluno |
| --- | --- |
| Mantém turmas e históricos separados, importa a turma do Diário de Classe ou do SGE, reutiliza questões, relaciona itens às habilidades do ENEM e aos descritores do SAEB, consulta provas e gabaritos oficiais do ENEM, abre provas e acompanha a turma ao vivo. Pode habilitar feedback imediato e relatórios individuais em PDF. | Digita o código e o número da lista, confirma o nome e responde **uma questão por vez**, com grade de questões, marcação para revisar e rascunho. As respostas são salvas a cada alteração, mesmo se o Wi‑Fi cair. |

![Prova do aluno no computador](docs/img/aluno-desktop.png)

<p>
  <img src="docs/img/aluno-entrada.png" alt="Entrada do aluno" width="230" />
  <img src="docs/img/aluno-prova.png" alt="Prova no celular" width="230" />
  <img src="docs/img/documento.png" alt="Documento PDF dentro da prova" width="230" />
</p>

![Painel de resultados](docs/img/resultados.png)

> As imagens mostram dados de exemplo e são de versões anteriores; o visual da versão atual é um pouco diferente.

**Versão atual: 1.17.0** (estável), para **Windows**, **Linux** e **Android**. Aplicada e testada com turmas de até **40 alunos** ao mesmo tempo. Veja as [novidades da 1.17.0](#novidades-da-versão-1170): no estilo de vidro, uma gota acompanha o dedo na barra de abas e o topo desfoca aos poucos.

---

## Sumário

1. [O que você precisa](#1-o-que-você-precisa)
2. [Instalação (uma vez só)](#2-instalação-uma-vez-só)
3. [Dia a dia: aplicar uma prova](#3-dia-a-dia-aplicar-uma-prova)
4. [Como as notas funcionam](#4-como-as-notas-funcionam)
5. [Sala de aula com rede ruim](#5-sala-de-aula-com-rede-ruim)
6. [Problemas comuns](#6-problemas-comuns)
7. [Segurança e privacidade](#7-segurança-e-privacidade)
8. [Dados, backup e atualização](#8-dados-backup-e-atualização)
9. [Para quem desenvolve](#9-para-quem-desenvolve)
10. [Matriz de Referência do ENEM](#matriz-de-referência-do-enem)
11. [Provas e gabaritos do ENEM](#provas-e-gabaritos-do-enem)
12. [Novidades da versão 1.17.0](#novidades-da-versão-1170)
13. [Novidades da versão 1.16.0](#novidades-da-versão-1160)
14. [Novidades da versão 1.15.0](#novidades-da-versão-1150)
15. [Novidades da versão 1.14.0](#novidades-da-versão-1140)
16. [Novidades da versão 1.13.0](#novidades-da-versão-1130)
17. [Novidades da versão 1.12.0](#novidades-da-versão-1120)
18. [Novidades da versão 1.11.0](#novidades-da-versão-1110)
19. [Novidades da versão 1.10.0](#novidades-da-versão-1100)
20. [Novidades da versão 1.9.0](#novidades-da-versão-190)
21. [Novidades da versão 1.8.0](#novidades-da-versão-180)
22. [Novidades da versão 1.7.0](#novidades-da-versão-170)
23. [Novidades da versão 1.6.0](#novidades-da-versão-160)
24. [Novidades da versão 1.5.1](#novidades-da-versão-151)
25. [Novidades da versão 1.5.0](#novidades-da-versão-150)
26. [Novidades da versão 1.4.0](#novidades-da-versão-140)
27. [Licença](#licença)

---

## 1. O que você precisa

- Um **computador** (Windows, Mac ou Linux) que ficará ligado durante a prova.
- Um **roteador Wi‑Fi** (pode estar sem Internet). O computador e os aparelhos dos alunos precisam estar **na mesma rede**.
- **Internet apenas na primeira instalação**, para baixar o programa. Depois, funciona totalmente offline.
- No **Windows** e no **Linux** (Ubuntu, Linux Mint, Linux Educacional), só o instalador do Atlas. Nos pacotes ZIP e no código-fonte, o Atlas usa o **Node.js** (os pacotes já o trazem; veja abaixo).

## 2. Instalação (uma vez só)

Você não precisa usar terminal, comandos nem saber programar.

### Windows: instalador (recomendado)

1. Abra a página **[Releases](../../releases/latest)** e baixe **`Atlas-Setup-…-x64.exe`** (a versão estável mais recente).
2. Dê dois cliques no instalador. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**.
3. Abra o **Atlas** pelo menu Iniciar. Na primeira vez ele pergunta se deve **liberar a rede para os alunos** (Firewall do Windows): clique em **Liberar agora** e aceite o aviso do administrador. Para refazer depois: menu **Atlas › Liberar no Firewall do Windows**.
4. O painel do professor abre na própria janela do Atlas, sem navegador e **sem janela preta**, e **sem pedir PIN neste computador**. Na primeira vez aparecem as **boas-vindas** com dicas (reveja em **Ajuda › Rever boas-vindas**). O **PIN** só é pedido quando o painel é aberto de outro aparelho da rede; ele está em **Atlas › Mostrar PIN do perfil principal**. Para exigir o PIN também neste computador: **Ajustes › Segurança**.

O instalador já inclui tudo e funciona **sem Internet**. Para atualizar, veja a seção 8.

### Linux (Ubuntu, Linux Mint, Linux Educacional): instalador .deb (recomendado)

Funciona como no Windows: baixar, dar dois cliques e instalar. Não precisa abrir o terminal.

1. Abra a página **[Releases](../../releases/latest)** e baixe **`Atlas-…-amd64.deb`**. Ele vai para a pasta **Downloads**.
2. Abra a pasta **Downloads** e dê **dois cliques** no arquivo. Abre a loja de programas do sistema (*Central de Aplicativos* no Ubuntu, *Instalador de pacotes* no Linux Mint).
3. Clique em **Instalar** e digite a **sua senha** (a mesma que você usa para entrar no computador). Espere terminar.
4. Abra o **Atlas** pelo menu de aplicativos: clique no menu (ou na tecla com o logotipo do Windows) e digite **Atlas**. Para deixar à mão, clique com o botão direito no ícone e escolha **Adicionar aos favoritos** (ou **Adicionar ao painel**).
5. Se o firewall do computador estiver ligado, o Atlas pergunta na primeira vez se deve **liberar a rede para os alunos**: clique em **Liberar agora** e digite a sua senha. Para refazer depois: menu **Atlas › Liberar no firewall do Linux**.

> Se o dois-cliques abrir outro programa (por exemplo, o de arquivos compactados), clique com o **botão direito** no arquivo → **Abrir com** → **Instalar software** / **Instalador de pacotes**.
>
> No Linux, o endereço dos alunos termina em **`:8080`** (por exemplo, `http://192.168.0.10:8080`). Use sempre o endereço mostrado no painel ou o QR Code.

O instalador já inclui tudo e funciona **sem Internet**. O Atlas avisa sozinho quando há versão nova e pede a sua senha para instalar.

### Outras distribuições Linux: AppImage

Para Fedora, openSUSE e outras distribuições (no Ubuntu e no Mint, prefira o `.deb` acima):

1. Na página **[Releases](../../releases/latest)**, baixe **`Atlas-…-x86_64.AppImage`**.
2. Clique com o botão direito no arquivo → **Propriedades** → **Permissões** → marque **Permitir executar o arquivo como programa**.
3. Dê dois cliques no arquivo para abrir o Atlas.

Se não abrir, falta um componente do sistema (FUSE). Peça ajuda à TI ou instale-o no terminal: `sudo apt install libfuse2` (no Ubuntu 24.04: `sudo apt install libfuse2t64`).

### Celular Android: aplicativo do aluno e do professor

Na página **[Releases](../../releases/latest)**, baixe **`Atlas-Android-…apk`** e instale (na primeira vez, o Android pede para permitir a instalação). Depois disso, o Atlas se atualiza sozinho, por dentro do aplicativo.

**Só com o celular:** o Atlas abre direto no **Início**. Prepare turmas e provas com calma: enquanto ele está desligado, só o próprio celular entra. Na hora da prova, toque em **Ligar o Atlas**, e aparece o endereço para os alunos, no mesmo Wi‑Fi. Abrir uma prova ou um quiz também liga. **Desligar** tira os alunos da rede, e o que eles responderam continua guardado.

**Junto com o computador:** no Início, toque em **Conectar ao computador**.

1. Conecte o celular ao mesmo Wi‑Fi do computador.
2. Toque em **Procurar na rede**: o aplicativo acha o Atlas do computador sozinho (ou digite o endereço mostrado na tela dele).
3. **Abrir o painel do professor** pede o PIN e abre o painel. **Entrar na prova como aluno** abre a prova. **Testar a conexão** confere a rede.

A tela fica acesa durante a prova, e o aviso de saída da página funciona normalmente (sair do aplicativo conta como sair da prova). Requer Android 8 ou mais novo.

**Aparência:** em **Ajustes › Aparência** ficam o estilo (Liquid Glass ou Material 3), o ícone do app, o tema, o tamanho da letra e o alto contraste. A escolha vale neste celular, também na prova e no painel do computador abertos pelo aplicativo.

**Padronização no Android:** nos Ajustes do aplicativo ficam também tema AMOLED, taxa da tela (60/90/120 Hz, conforme o aparelho), modo economia, reduzir animações, privacidade na tela, biometria só nos Ajustes, sons e vibração, idioma das telas do app, backup das configurações, diagnóstico, busca no app, atalhos do ícone e Sobre/Agradecimentos. Nada disso bloqueia a prova nem manda dados de aluno para fora do aparelho.

**Versão nova:** com Internet, o aplicativo procura uma vez por dia e mostra **Atlas … disponível** no Início. Toque em **Atualizar**: ele baixa ali mesmo, confere o arquivo e abre a confirmação do Android. Na primeira vez, o Android também pede para você permitir que o Atlas instale a própria atualização. Provas, turmas e respostas continuam no celular. Para procurar na hora, use **Ajustes › Rede e sobre › Buscar atualização**. Com o Atlas ligado para os alunos, ele não atualiza, para não derrubar a prova.

### Outros sistemas (Mac, ou Windows/Linux sem instalador): pacote pronto

1. Abra a página **[Releases](../../releases/latest)** deste repositório (barra lateral direita, no GitHub).
2. Em **Assets**, baixe o arquivo do seu computador:
   - **Windows (sem instalar):** `Atlas-Windows.zip`
   - **Mac com chip Apple (M1, M2, M3…):** `Atlas-Mac-AppleSilicon.zip`
   - **Mac mais antigo (Intel):** `Atlas-Mac-Intel.zip`
   - **Linux:** `Atlas-Linux.zip`
3. Extraia o ZIP (botão direito → **Extrair tudo**) e guarde a pasta onde for fácil de achar, por exemplo em *Documentos*.
4. Dê dois cliques em **`Iniciar-Atlas`** (Windows) ou **`Iniciar-Atlas.command`** (Mac). No Mac, na primeira vez: botão direito → **Abrir** → **Abrir**.

Esse pacote já inclui tudo, inclusive o Node.js 26 (LTS). Funciona **sem Internet**, mesmo na primeira vez.

### Caminho alternativo: baixar o código

Se ainda não há pacote na página Releases:

1. Nesta página, clique no botão verde **Code** → **Download ZIP** e extraia.
2. Dê dois cliques em `Iniciar-Atlas` (ou `Iniciar-Atlas.command`).
3. Se pedir o **Node.js**, o Atlas abre a página [nodejs.org](https://nodejs.org/): baixe o botão **LTS**, instale clicando em *Avançar* e dê dois cliques em `Iniciar-Atlas` de novo.
4. Na primeira vez, a janela preta mostra a preparação (alguns minutos, **com Internet**). Depois, o painel do professor abre sozinho no navegador.

> Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações → Executar assim mesmo**. O arquivo apenas inicia o Atlas.
>
> Na primeira execução o Windows pode perguntar sobre o **Firewall**. Marque **Redes privadas** e clique em **Permitir acesso**. Sem isso os alunos não conseguem abrir a prova.
>
> No Mac, se aparecer um aviso sobre o arquivo `node` dentro da pasta `runtime`, abra **Ajustes do Sistema → Privacidade e Segurança** e clique em **Abrir mesmo assim**.

## 3. Dia a dia: aplicar uma prova

### Antes da aula

- **Atlas instalado (Windows ou Linux):** abra o **Atlas** pelo menu de aplicativos. O painel do professor abre na própria janela, sem pedir PIN neste computador. Deixe o Atlas aberto durante toda a aula; fechar a janela desliga a prova para os alunos.
- **Pacote ZIP ou código:** dê dois cliques em `Iniciar-Atlas`. **Deixe a janela preta aberta** durante toda a aula; para encerrar, basta fechá-la. O navegador abre em `/professor`: digite o **PIN** que aparece na janela preta (6 números). O PIN é sempre o mesmo e fica guardado no arquivo `data/pin.txt`.

### Passo 1: Turma (só na primeira vez)

Na aba **Turma**, importe a lista de alunos. Aceita **PDF do diário de classe**, planilha **.xlsx**, **.csv** ou texto colado, no formato `número;nome;turma`. No Diário da SEDUC-TO, a turma do cabeçalho é aplicada aos alunos de todas as páginas. O Atlas mostra uma prévia e destaca números repetidos; confira antes de importar. Cada turma fica salva separadamente, e importar uma lista não apaga as outras.

**Todas as turmas num arquivo só:** no **SGE Diário**, use **Relatórios › Salvar lista** (no computador) ou **Compartilhar lista**, no fim de **Lançar aula** (no celular), e importe aqui o arquivo que ele gerou. O Atlas mostra as turmas novas, as que vão mudar e quem entra ou sai de cada uma. Só depois da sua confirmação ele guarda uma cópia de segurança e grava todas. O mesmo arquivo serve para o EducLib. Não abra e salve o arquivo no Excel antes: ele pode trocar `13.01` por uma data.

**Importar do SGE (Atlas instalado no Windows ou no Linux):** na aba **Turma**, clique em **Importar do SGE**. O site do SGE abre numa janela do próprio Atlas: entre com o **seu usuário e senha** (o Atlas não vê nem guarda a senha). Pronto: depois do login, o Atlas percorre **todas as suas turmas**, abre **Estudantes** de cada uma, lê os números de chamada e os nomes e **salva sozinho**. Você não precisa abrir nenhuma turma nem voltar ao Atlas. Uma barra mostra o andamento; no fim aparece uma grade com cada turma: **Nova**, **Atualizada**, **Sem mudanças** ou **Não lida** (com o motivo).

- Turmas que já existem no Atlas com o mesmo nome (ou o mesmo código, como `13.01`) são atualizadas; as outras são criadas com o código curto. O histórico das provas é mantido.
- Transferidos e remanejados ficam de fora. Listas paginadas são lidas inteiras.
- Antes da primeira gravação, o Atlas guarda uma **cópia de segurança** (Ajustes › Limpeza › Backups de segurança).
- No fim, a janela do SGE fecha e o login é apagado. Não use a janela do SGE enquanto a leitura acontece.
- Se alguma turma não for lida, use **Ler uma turma manualmente** no resumo (abra a turma no SGE e clique em **Ler a turma aberta**: aí você confere antes de salvar).

![Aba Turma](docs/img/turma.png)

### Passo 2: Prova

A aba **Provas** mostra uma lista de cartões, com busca e filtros (Todas, Acontecendo, Rascunhos e Encerradas). Toque num cartão para abrir a prova; a seta **←** volta para a lista e pergunta antes, se houver algo sem salvar.

Para criar uma, toque em **Nova prova** (no celular, no botão **+**):

1. Dê um **título** e escolha a **turma** da prova.
2. Escreva as questões. Em **múltipla escolha**, marque o círculo ao lado da alternativa correta para a correção ser automática. Use **Questão aberta** para respostas escritas.
3. Ajuste o **peso** de cada questão (a nota é a soma dos pesos).
4. Vincule opcionalmente uma **habilidade da Matriz de Referência do ENEM** (H1–H30 de cada área) ou um **descritor do SAEB**. Com uma habilidade do ENEM, o campo **Conteúdo** sugere os objetos de conhecimento da área. O relatório agrupa acertos por habilidade ou descritor.
5. *(Opcional)* Em **Mais opções**, embaixo de cada questão, ficam a habilidade, imagem, conteúdo, dificuldade, explicação da resposta e rubrica. O resumo mostra o que já foi preenchido.
6. *(Opcional)* Em **Opções**, ative **Mostrar feedback após cada questão** e escreva uma explicação para mostrar ao aluno depois que responder.
7. *(Opcional)* Em **Importar ou anexar**, anexe um **PDF ou DOCX** com textos, figuras ou tabelas. Um PDF com texto selecionável também pode ser convertido em questões para revisão. Questões de PDFs escaneados como imagem precisam de OCR externo. O aluno pode abrir o documento durante a prova.
8. *(Opcional)* Em **Opções**, marque **Embaralhar para cada aluno**: cada aluno vê as questões e as alternativas em ordem diferente (e a ordem não muda se ele recarregar a página). Questões com “todas as anteriores” ou “apenas A e B” mantêm a ordem das alternativas.
9. Clique em **Salvar**. Ensaiar, imprimir (**Prova no papel…**), duplicar, criar segunda chamada e excluir ficam no botão **⋯**, no alto da prova. Cada questão salva aparece resumida: toque nela para editar. Excluiu sem querer? Toque em **Desfazer** no aviso que aparece embaixo, em até 10 segundos: a prova volta inteira, com as respostas.

Questões podem ser guardadas e reutilizadas em **Provas › Banco**. Em **Banco › ⋯ › Questões prontas** (no celular, no botão **+**), copie para o seu Banco questões de Química da 1ª, da 2ª e da 3ª série, com gabarito e resolução. **Montar prova** sorteia do Banco as questões que você pedir: escolha os conteúdos, a habilidade e quantas fáceis, médias e difíceis. Dá para trocar ou tirar cada uma antes de levar para a prova, e o Atlas pode evitar as que você já usou. Em **Filtrar**, escolha o assunto; marque **Selecionar** nas que quiser e toque em **Adicionar à prova**: todas vão juntas para a aba Prova. Em **Resultados**, acompanhe alunos online e baixe a planilha ou um relatório individual em PDF.

**Atalho para colar várias questões de uma vez**, uma por linha, em "Colar várias questões em texto":

```text
Qual partícula tem carga negativa? | Próton | *Elétron | Nêutron
Explique a ligação iônica. || peso=2
```

A alternativa com `*` é a correta. `|| peso=2` define o peso (padrão 1).

![Editor de prova](docs/img/prova.png)

### Passo 3: Abrir para os alunos

Clique em **Abrir para os alunos**. O Atlas mostra um resumo para revisar e, ao confirmar, leva a tela até o **código de 4 números**, o **endereço** e o **QR Code**. **Acompanhar no projetor** abre uma janela própria com o código e os contadores, para mostrar à turma. Peça aos alunos que:

1. Conectem o aparelho ao Wi‑Fi da sala.
2. Abram o **QR Code** com a câmera (ou digitem o endereço mostrado, algo como `http://192.168.0.25:8080/prova`).
3. Digitem o **código** e o **número da lista de frequência**.
4. Confirmem o nome e respondam **uma questão por vez**. No computador, os atalhos são: `←` `→` navegar, `1`–`9` escolher a alternativa, `R` marcar para revisar, `Esc` limpar.
5. Ao final, tocam em **Entregar**. O Atlas avisa quais questões ficaram em branco ou marcadas para revisar; tocar duas vezes em **Enviar** não duplica a entrega.

**Na tela do aluno:** barra de progresso, grade para pular para qualquer questão, botões **A−/A+** para o tamanho da letra, **Revisar** (marcação só dele) e um **rascunho** que fica apenas no aparelho do aluno e não é enviado ao professor.

> Os alunos devem usar o endereço com números (o `192.168…`), **nunca** `localhost`.

### Passo 4: Resultados

Na aba **Resultados**, em tempo real, há três partes: **Alunos** (notas e respostas), **Análise** (questões, áreas e recuperação) e **Presença**. Você acompanha:

- quantos alunos estão online e quantos já enviaram, e **quem está fora da página da prova** agora (veja a seção 5);
- a **média** da turma;
- o **desempenho por questão** (% de acerto e o erro mais comum), para ver o que a turma não aprendeu;
- **Análise das questões**, com 10 provas entregues ou mais: compara quem acertou cada questão com o desempenho no resto da prova. Mostra quais separaram bem quem aprendeu, quais ficaram fáceis ou difíceis demais e quais podem estar com o gabarito errado;
- **Prova de recuperação**: o Atlas ordena as questões que a turma menos acertou (no celular, no computador ou no papel corrigido pela câmera), você escolhe quais entram e ele cria o rascunho na aba **Prova**;
- a lista de alunos: toque em um nome para ver as respostas e **dar nota às questões abertas**;
- **Reabrir para o aluno**, caso alguém envie sem querer: em poucos segundos a tela do aluno volta sozinha para a prova, com as respostas mantidas;
- **Exportar › Planilha (CSV)** ou **Planilha (XLSX)**, que abrem direto no Excel, com acentos, vírgulas decimais e data e hora do seu computador (incluem as colunas de saídas da página);
- **Exportar › Notas na planilha:** leva a nota de cada aluno para a sua planilha Google, na aba da turma. Antes de gravar, o Atlas mostra o que vai mudar e não troca uma nota que já existe sem você marcar. Na primeira vez, siga os passos da janela para colar um código na planilha (o Atlas não pede sua senha do Google). Se preferir não ligar nada, a mesma janela devolve a coluna de notas pronta para colar;
- **Imprimir prova** e **Imprimir gabarito** (na prova aberta, **⋯** › **Prova no papel…**), para aplicar no papel se a rede falhar.

### Versões A, B, C e D no papel

Na prova aberta, em **⋯ › Prova no papel… › Versões A, B, C e D**, o Atlas imprime a mesma prova com a ordem das questões e das alternativas trocada:

1. **Provas:** uma por aluno, com o nome e a versão, em rodízio pela lista. Ou uma de cada, para tirar cópia.
2. **Folhas de resposta:** cada folha já traz o aluno e a versão. Entregue a prova e a folha com a mesma letra.
3. **Gabaritos:** uma tabela com o gabarito de cada versão, para corrigir à mão.

Em **Resultados**, abra a prova e, em **⋯ › Corrigir folhas pela câmera**, o Atlas reconhece a versão de cada folha. Não mude as questões depois de imprimir.

### Quiz ao vivo no telão

Na prova aberta, em **⋯ › Quiz ao vivo no telão**, as questões objetivas da prova viram uma disputa rápida. O telão mostra o código, o QR Code e uma pergunta por vez; cada aluno responde no próprio celular. Quem acerta mais rápido ganha mais pontos. O quiz **não vale nota**: não vai para Resultados e some quando você fecha. A prova usada no quiz não pode estar aberta para os alunos.

Para encerrar, abra a prova na aba **Provas** e clique em **Encerrar prova** (ou deixe o horário de encerramento programado). Respostas já salvas são mantidas e uma cópia é guardada automaticamente (seção 5).

### Antes da primeira aula de verdade

Faça um teste com Internet desligada e alguns alunos fictícios: abra a prova em um aparelho, responda, desligue o Wi‑Fi por um minuto (aparece "Sem conexão" e as respostas ficam guardadas no aparelho), religue, envie e baixe a planilha.

### A aba Turma

Os alunos aparecem **numa lista só**. Com mais de uma turma, escolha qual ver nas cápsulas abaixo da busca. Cada aluno tem um menu **⋯** com *Editar nome ou número*, *Histórico de provas*, *Adaptações* e *Transferir de turma*. O **⋯** ao lado do nome da turma tem *Atualizar lista por arquivo*, *Arquivar* e *Excluir*; o **⋯** do topo tem *Importar de um arquivo (nova turma)*, *Criar turma vazia* e *Mostrar turmas arquivadas*. A busca procura o aluno em todas as turmas.

### Prova adaptada (letra maior e tempo extra)

Na aba **Turma**, abra o **⋯** do aluno e toque em **Adaptações**. Dá para combinar:

- **Tempo extra**, de 0 a 180 minutos. Conta depois do fim da prova para a turma. Em prova agendada, é o horário de encerramento. Em prova aberta na hora, é quando você toca em **Encerrar prova**: o Atlas avisa que há tempo extra em andamento e você escolhe **Manter o tempo extra** (para só a turma) ou **Encerrar para todos**.
- **Letra maior** na tela da prova. No papel, **⋯ › Prova no papel… › Imprimir com letra maior** imprime a prova em letra 18, uma cópia por aluno da turma que usa essa opção, e a folha de respostas desse aluno já sai com os textos maiores. A câmera lê do mesmo jeito. Prova feita só de PDF anexado não é ampliada na impressão; na tela, o PDF abre com zoom.
- **Contraste alto** na tela da prova.

A adaptação não aparece para os colegas: tela de entrada, cartão, QR Code, projetor, folha impressa e planilha não dizem quem tem adaptação. O Atlas guarda só a adaptação, sem motivo nem laudo. Vale para alunos de uma turma, não para a lista geral. Se você reimportar a turma com o nome ou o número do aluno diferente, confira as adaptações dele.

### Simulado do ENEM (tempo contado e acertos por área)

Na aba **Prova**, abra **Opções**:

1. Marque **Simulado do ENEM**. Cada questão ganha o campo **Área do ENEM**: Linguagens, Ciências Humanas, Ciências da Natureza ou Matemática. Questão com habilidade do ENEM, ou copiada da aba **ENEM**, já vem com a área. Para as outras, dá para marcar todas de uma vez.
2. Escolha o **Tempo de prova**. Os botões trazem os tempos do ENEM 2026: 5 h 30 min no 1º dia, 5 h no 2º, ou o mesmo ritmo do 2º dia (90 questões em 5 horas) para a quantidade de questões do seu simulado. O tempo também serve para prova comum.

O tempo começa quando você toca em **Abrir para os alunos** e aparece na tela do aluno e no projetor. **Pausar turma** para o relógio. Quem tem tempo extra recebe os minutos a mais. Quando o tempo do aluno acaba, o que ele já respondeu é entregue sozinho.

Em **Resultados**, o cartão **Acertos por área** mostra a média da turma e uma tabela por aluno. As planilhas, os relatórios em PDF e a devolutiva do aluno trazem os mesmos acertos. Com **Embaralhar para cada aluno**, as questões se misturam dentro de cada área.

> São acertos, não a nota do ENEM. A nota oficial usa a Teoria de Resposta ao Item (TRI), que o Atlas não calcula. Redação, questões abertas e questões sem gabarito não entram nos acertos.

### Ajuda (em Ajustes)

- **Primeiros passos:** o guia rápido, **Rever boas-vindas** e os botões **Criar prova de exemplo** e **Criar alunos de teste** (só funciona se a lista de alunos estiver vazia), para você ensaiar sem alunos de verdade.
- **Testar a conexão:** uma lista de verificação que se atualiza sozinha: o Atlas está funcionando, qual endereço os alunos devem usar (e se ele responde), se a porta é a padrão, se há prova aberta, se a turma foi importada, onde ficam as cópias automáticas e **quantos aparelhos de alunos já conectaram**. Se nenhum conectou, ela explica o que conferir (Wi‑Fi, Firewall).
- **Dúvidas frequentes.**

### Presença em tempo real (aba Resultados)

Em **Resultados › Presença**, o painel mostra **“X de Y alunos entraram”** e separa a turma em **Entraram** (verde: em prova ou enviou; amarelo: saiu) e **Não entraram** (vermelho). Atualiza sozinho em segundos. Tem busca por nome ou número, **Exportar chamada** (CSV que abre no Excel), **Liberar dispositivo** para troca de aparelho sem perder respostas, alertas de pedido de ajuda e de aluno tentando entrar em dois aparelhos, e o registro com IP, entrada, saída e trocas.

Na prova, o aluno tem o botão **Pedir ajuda** (a mão, no celular), avisos aos 5 e a 1 minuto do fim e, antes de enviar, a lista das questões em branco e marcadas para revisar.

### Ajustes (última aba, com a engrenagem)

As configurações abrem numa **lista agrupada**, como os Ajustes do celular. A escolha atual aparece ao lado do nome, e **Som de entrega** liga e desliga ali mesmo. Toque numa linha para abrir; a seta **←** volta para a lista.

| Grupo | Itens |
| --- | --- |
| Geral | Aparência · Provas |
| Conta | Perfis · Inteligência artificial |
| Rede e segurança | Segurança · Rede e sobre |
| Dados | Backup e privacidade · Limpeza · Modo de teste |

- **Aparência:** o estilo (**Liquid Glass**, como no iPhone, ou **Material 3**, como no Android), o ícone do app (Prova, Globo, Aurora, Lupa, Coruja ou Tsuru), tema, tamanho da letra, alto contraste, modo compacto e modo apresentação. No Android 12 ou mais novo, o Material 3 usa as cores do seu papel de parede. No computador, o ícone escolhido aparece na janela do Atlas; o atalho da área de trabalho continua com o ícone Prova. No aplicativo Android, só o modo apresentação é do perfil; o resto vale naquele aparelho. No **Material 3**, os botões seguem o visual mais novo do Android: opções em grupo, **Exportar** com uma seta para os outros formatos, barra de andamento em onda e, no celular, um botão **+** com as ações do Banco. Se o aparelho estiver com menos movimento, nada se mexe.
- **Provas:** tempo padrão, embaralhar, gabarito após o envio e som ao receber entrega.
- **Backup e privacidade:** **Baixar backup agora** gera um único arquivo `.atlas` com turmas, provas, respostas e anexos; **Restaurar…** devolve tudo a esse estado (antes da troca o Atlas guarda uma cópia do estado atual). Também ficam aqui as cópias automáticas (frequência e quantidade), o histórico de ações e a anonimização de registros antigos.
- **Perfis** (aplicativo para computador): cada professor tem seu perfil, com turmas, alunos, avaliações, resultados, preferências e IA separados. Dá para criar, renomear, trocar o PIN, abrir e excluir perfis. Ao excluir, o Atlas oferece salvar uma cópia `.atlas` em `Documentos\Atlas\PerfisExcluidos`.
- **Inteligência artificial:** escolha qual IA elabora e qual analisa as questões (aba Descritores). A IA é sempre em nuvem (a local foi removida): ChatGPT, Claude, Gemini, DeepSeek, Groq, OpenRouter, Mistral, xAI ou qualquer serviço compatível com OpenAI funcionam com a sua chave de API. Use **Testar conexão** antes de salvar. A chave fica só neste computador (criptografada no aplicativo para Windows) e nunca é mostrada de novo. Com IA na nuvem, o enunciado, o descritor e o texto-base são enviados ao provedor; dados de alunos nunca são.
- **Segurança:** modo da rede (`http` com proteções, `auto` ou `https`), validade do acesso do aluno e o diagnóstico `/diag/https` para testar os Chromebooks antes de ligar o HTTPS.
- **Limpeza:** limpeza com alcance individual (um aluno ou participante), por prova, por turma ou do perfil inteiro: avaliações em elaboração, reiniciar prova em andamento, desconectar participantes, apagar resultados, redefinir turmas e alunos, limpar cache, restaurar configurações, remover chaves de IA e restaurar o perfil de fábrica. Antes de apagar, o Atlas mostra o que será afetado, pede para digitar **APAGAR** e guarda uma cópia de segurança (as 10 mais recentes).
- **Modo de teste:** cria uma turma, provas e resultados fictícios num banco separado. Uma faixa amarela avisa que o modo está ativo; os dados reais não são lidos nem alterados, e backup, restauração e cópias automáticas ficam bloqueados enquanto ele estiver ligado. Não é possível ativá-lo com uma prova real aberta.

## 4. Como as notas funcionam

| Tipo de questão | Nota |
| --- | --- |
| Múltipla escolha **com** alternativa correta marcada | Automática: o peso inteiro ou zero |
| Múltipla escolha **sem** gabarito, ou questão aberta | Manual, de 0 até o peso da questão |

A nota aparece como `pontos/máximo`, junto com quantas respostas aguardam correção. O gabarito **nunca** é enviado ao aluno.

## 5. Sala de aula com rede ruim

O Atlas funciona sem Internet; o que costuma falhar é a rede da sala (e os Chromebooks da escola, que não aceitam instalar nada, mas abrem a prova pelo navegador). O que ajuda:

- **Roteador próprio:** o Wi‑Fi da escola muitas vezes impede que os aparelhos se enxerguem. Um roteador simples, sem Internet, resolve.
- **Teste dos alunos:** antes da prova, peça que abram o endereço do professor terminado em `/teste`. A página mede a conexão e avisa o professor que o aparelho chegou.
- **Endereço curto:** no Windows, o Atlas usa a porta 80 quando possível, então o endereço fica só `http://192.168.x.x/prova`. No Linux, ou se a 80 estiver ocupada, usa a 8080 (`http://192.168.x.x:8080/prova`) e o diagnóstico avisa; o QR Code sempre leva a porta certa.
- **Firewall:** na primeira abertura o Atlas oferece liberar a rede para os alunos. Para refazer: menu **Atlas › Liberar no Firewall do Windows** (no Linux, **Atlas › Liberar no firewall do Linux**).
- **Computador acordado:** com uma prova aberta, o Atlas instalado impede que o computador entre em suspensão (Windows e Linux).
- **Saiu da página:** o aluno é avisado de que o professor sabe quando ele sai da prova. Em **Resultados** aparece “Fora da prova” em tempo real, quantas vezes saiu e por quanto tempo. Ao abrir o aluno, a lista mostra o horário de cada saída; os números também vão para a planilha e para o relatório individual. Nada é bloqueado no aparelho do aluno, e o Atlas só registra o fato de a página ter perdido o foco (nunca o que o aluno viu). É um sinal para conversar, não prova de colagem: abrir o PDF em outra aba também conta. Saídas muito curtas e saídas durante uma pausa não entram na conta.
- **Tempo restante:** quando a prova tem horário de encerramento, o aluno vê o tempo restante pelo relógio do computador do professor.
- **Cópia automática:** ao encerrar a prova (pelo botão ou pelo horário programado), planilha e backup vão para a pasta **Documentos › Atlas › Copias** (menu **Atlas › Abrir pasta das cópias de provas**). Se a pasta Documentos sincroniza com a nuvem, a cópia já sai do computador. O Atlas guarda as 40 cópias mais recentes e apaga as mais antigas.
- **Plano B no papel:** abra a prova e, em **⋯ › Prova no papel…**, use **Imprimir prova** e **Imprimir gabarito**.
- **Antes de confiar numa prova valendo nota:** teste com um Chromebook da escola de verdade, desligando o Wi‑Fi por um minuto no meio da prova.

## 6. Problemas comuns

**Os alunos não conseguem abrir a página.**
Abra **Ajustes › Ajuda › Testar a conexão** e, se precisar, confira nesta ordem: (1) o computador e os aparelhos estão no **mesmo Wi‑Fi**? (2) os alunos estão usando o endereço com números mostrado no painel, e não `localhost`? (3) o Atlas continua aberto no computador (no pacote ZIP, a janela preta precisa ficar aberta)? (4) no Windows, use **Atlas › Liberar no Firewall do Windows** (no pacote ZIP: Painel de Controle → Firewall do Windows → *Permitir um aplicativo*, marque Node.js); no Linux, use **Atlas › Liberar no firewall do Linux**. (5) algumas redes de escola bloqueiam a comunicação entre aparelhos: use um roteador próprio ou o "ponto de acesso" do celular.

**Esqueci o PIN.**
No instalador (Windows ou Linux): menu **Atlas › Mostrar PIN do perfil principal**. No pacote ZIP: abra o arquivo `data/pin.txt` com o Bloco de Notas; o PIN também aparece na janela preta ao iniciar.

**Aparece "A porta 8080 já está em uso" (pacote ZIP).**
O Atlas já está aberto em outra janela. Feche-a e tente de novo. O instalador (Windows ou Linux) escolhe outra porta sozinho.

**O computador entrou em suspensão e os alunos caíram.**
Com uma prova aberta o Atlas impede a suspensão (instalador do Windows ou do Linux). No pacote ZIP, desative a suspensão do computador durante a aula.

**No Linux, o Atlas não abre depois de instalado.**
Instale pelo arquivo `.deb` (não pelo AppImage) no Ubuntu, Mint ou Linux Educacional: ele já traz tudo o que o sistema exige. Se usou o AppImage, veja o aviso sobre o FUSE na seção 2.

**"Número não encontrado na lista".**
O aluno digitou um número que não está na turma importada. Confira a aba **Turma**.

**"Este número já está em uso em outro aparelho".**
O número fica vinculado ao primeiro aparelho que entrou. Se o aluno trocou de aparelho de verdade, em **Resultados › Presença** toque em **Liberar dispositivo** ao lado do nome dele: o novo aparelho entra com as respostas já salvas e o antigo perde o acesso.

**O aluno enviou sem querer.**
Em **Resultados**, abra o aluno e clique em **Reabrir para o aluno** (o Atlas pede o motivo, que fica no histórico). A tela do aluno volta sozinha para a prova em alguns segundos. Se ele já fechou a página, basta entrar de novo com o código e o número.

**A IA não gera a questão ou diz que o modelo foi desativado.**
Em **Ajustes › Inteligência artificial**, use **Testar conexão**. Se o provedor tiver desativado o modelo, o Atlas mostra o substituto e o botão **Usar … e salvar**. Modelos "flash-lite" respondem em poucos segundos; modelos maiores podem demorar mais de um minuto.

**O PDF anexado não aparece no celular.**
O Atlas desenha o PDF dentro da prova, então deve aparecer (botão **Ver documento**). Se uma página falhar, o aluno pode tocar em **Abrir em outra aba**. Um **DOCX** também funciona.

**Importei a lista do diário em PDF e vieram nomes errados.**
A leitura de PDF depende do formato do diário. Se necessário, cole a lista como texto (`3;Nome do aluno`) ou use uma planilha.

**Preciso trocar a prova depois que alunos já responderam.**
As questões ficam travadas. Use **⋯ › Duplicar** para criar uma cópia e alterar.

## 7. Segurança e privacidade

- O painel do professor exige **PIN** (sessão de 12 h, com limite de tentativas).
- O aluno precisa do **código da prova**. O número fica **vinculado ao primeiro aparelho** que entrar; outro aparelho só entra depois que o professor toca em **Liberar dispositivo** (aba Resultados › Presença). Ao recarregar a página, o mesmo aparelho continua de onde parou.
- **Rede controlada é obrigatória** (hotspot do professor ou Wi‑Fi só da turma, com senha). Em Ajustes › Segurança você escolhe o modo `http` (padrão), `auto` ou `https`, e usa o diagnóstico `/diag/https` para testar os Chromebooks. Detalhes e riscos em [docs/AUDIT.md](docs/AUDIT.md).
- O acesso do aluno vence após **10 minutos sem sinal** (ajustável); o mesmo aparelho renova sozinho.
- Cada aluno envia a prova **uma única vez**; só o professor reabre.
- Textos dos alunos e documentos DOCX são exibidos com proteção contra código malicioso, e os arquivos enviados são validados pelo conteúdo.
- Nenhuma fonte, script ou imagem vem da Internet.
- Os dados dos alunos ficam **só neste computador**. **Nunca publique a pasta `data/`.** A cópia automática (**Documentos › Atlas › Copias**) contém nomes e respostas: se essa pasta sincroniza com a nuvem, crie a **senha das cópias** em **Ajustes › Backup e privacidade**. O banco `atlas.sqlite`, dentro da pasta `data/`, não é cifrado: proteja o computador com senha.
- O aluno é avisado de que o professor vê quando ele sai da página da prova; só o horário, a contagem e a duração ficam guardados.
- No modo padrão (`http`) a rede da sala não usa criptografia: use um Wi‑Fi com senha própria e não compartilhe o código da prova fora da turma. Os modos `https` e `auto` fazem cada aparelho aceitar um aviso de certificado; teste nos Chromebooks da escola antes de usar.
- Tentativas repetidas de adivinhar números de alunos são barradas, sem travar a sala: até 40 alunos podem entrar ao mesmo tempo, mesmo que a rede os mostre com um único endereço.

## 8. Dados, backup e atualização

No pacote ZIP, tudo fica na pasta `data/`. No Atlas instalado, fica na pasta de dados do seu usuário: `%APPDATA%\Atlas\data` no Windows e `~/.config/Atlas/data` no Linux (cada perfil extra tem a sua pasta ao lado). Dentro dela: banco `atlas.sqlite`, anexos em `documents/`, o PIN em `pin.txt` e cópias automáticas em `backups/` (a cada 5 minutos, quando há mudanças, mantendo as 20 mais recentes).

- **Backup pelo painel (recomendado):** **Ajustes › Backup e privacidade › Baixar backup agora**. Para voltar, **Restaurar…**.
- **Senha das cópias (recomendada):** na mesma tela, crie uma senha. O backup baixado, a cópia de cada prova e a de perfil excluído passam a sair cifrados. Anote a senha: sem ela, ninguém abre a cópia, nem o Atlas. As cópias antigas, sem senha, continuam abrindo. Uma cópia com senha só abre no Atlas que já tem essa função.
- **Guardar uma aula inteira:** feche o Atlas e copie a pasta `data/` para um pendrive.
- **Cópia de cada prova:** ao encerrar, planilha (`.csv`) e backup (`.atlas`) vão para **Documentos › Atlas › Copias**; as 40 mais recentes ficam guardadas. Com senha nas cópias, vai só o backup, porque a planilha sairia aberta.
- **Atualizar o Atlas:** na versão instalada (Windows, `.deb` ou AppImage no Linux), o Atlas procura atualizações sozinho (sem incomodar quando não há Internet); use **Atlas → Buscar atualizações** ou `Alt+U` para buscar na hora. O programa pergunta antes de baixar (no Linux, pede a sua senha para instalar). Em **Atlas → Canal de atualizações** você escolhe entre *Somente versões estáveis* (padrão da versão estável) e *Pré-lançamentos beta*. Em versões portáteis, baixe o ZIP novo, extraia e copie sua pasta `data/` antiga para dentro da nova antes de iniciar.
- **Desinstalar:** no Windows, **Configurações › Aplicativos › Atlas › Desinstalar**; no Linux, remova o Atlas pela loja de programas (ou apague o arquivo AppImage); no pacote ZIP, apague a pasta. Os dados das turmas e provas **não** são apagados ao desinstalar: para removê-los, apague também a pasta de dados indicada acima (faça um backup antes).

## 9. Para quem desenvolve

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
docs/             AUDIT.md (auditoria de segurança), ROADMAP.md (próximos passos)
```

### Pacotes prontos (ZIP)

O fluxo `.github/workflows/pacotes.yml` roda os testes, monta os pacotes para Windows, Mac (Apple e Intel) e Linux, com o Node.js dentro, e os anexa à página Releases. A publicação de uma versão estável (veja abaixo) já dispara esse fluxo sozinha. Também dá para rodar manualmente em **Actions → Pacotes prontos para usar → Run workflow**, informando a versão (por exemplo, `v1.6.0`).

### Publicar o aplicativo Android

O projeto fica em `android/` (Java, sem bibliotecas externas) e é compilado por `.github/workflows/android.yml` a cada mudança nessa pasta na branch `main`. Para anexar o APK à release da versão do `package.json`, use `[publish atlas apk]` na mensagem do commit ou rode o fluxo em **Actions → Atlas Android → Run workflow** marcando *publish*. A assinatura vem dos segredos `ATLAS_KEYSTORE_B64` e `ATLAS_KEYSTORE_PASSWORD` do repositório; guarde uma cópia da chave, pois sem ela as próximas versões não instalam por cima das anteriores. Os celulares só avisam da versão nova depois que o `Atlas-Android-….apk` está anexado à release estável mais recente.

### Publicar o instalador do Windows e do Linux

O instalador (Electron) é gerado por `.github/workflows/desktop-windows.yml` a cada push na branch `main` que mexa no código. Ele roda os testes, empacota, abre o app empacotado para conferir o painel e só então publica, se a mensagem do commit tiver uma marca:

- `[publish atlas stable]` com versão `1.2.0` no `package.json`: cria a release estável (publica `latest.yml` e também `beta.yml`, para quem está no canal beta atualizar);
- `[publish atlas beta]` com versão `1.2.0-beta.N`: cria um pré-lançamento.

No mesmo fluxo, o job Linux gera o `.deb` e o AppImage, instala o `.deb` num Ubuntu limpo, confere o painel e anexa os dois arquivos (com `latest-linux.yml`/`beta-linux.yml`) à mesma release. Antes de uma estável, o `build.publish` do `package.json` deve estar com `channel: latest` e `releaseType: release`. A cada versão, acrescente as notas em `build/linux/br.com.atlas.provas.metainfo.xml` (é o que a loja de aplicativos do Linux mostra; o teste `test/linux-metainfo.test.js` cobra). O ícone fica em `build/icon.svg`; os PNG de `build/icon.png` e `build/icons/` são gerados a partir dele.

A versão precisa ser nova: o GitHub recusa uma tag que já existe, e o atualizador só oferece versões maiores.


## Matriz de Referência do ENEM

A aba **Descritores** traz a Matriz de Referência do ENEM completa (Inep/MEC, 2026), além das matrizes do SAEB:

- **4 áreas** (Linguagens, Matemática, Ciências da Natureza e Ciências Humanas), **30 competências de área** e **120 habilidades** (H1–H30 em cada área), com busca por código ou palavra;
- os **5 eixos cognitivos** e os **objetos de conhecimento** de cada área (em Ciências da Natureza, separados em Física, Química e Biologia);
- **Criar com IA no estilo ENEM**: situação-problema contextualizada e 5 alternativas (A–E), opcionalmente focada num objeto de conhecimento;
- **Redação ENEM**: em **Prova**, o botão **Redação ENEM** inclui uma questão aberta corrigida pelas **5 competências (0 a 200 cada)**. Em **Resultados**, escolha o nível de cada competência; o Atlas soma (até 1000), converte para o peso da questão e registra o detalhamento no histórico. O aluno não vê os critérios;
- o **PDF oficial** da matriz vem junto com o Atlas e abre sem Internet (botão **Abrir a Matriz do ENEM**).

Fonte: Inep/MEC, *Matrizes de Referência do ENEM* (2026). A publicação permite reprodução total ou parcial, desde que citada a fonte.

## Provas e gabaritos do ENEM

A aba **ENEM** reúne as provas e os gabaritos oficiais publicados pelo INEP, sem precisar de Internet:

- **Gabaritos de 2020 a 2025**, dos 8 cadernos de cada ano (todas as cores), com as questões anuladas em destaque e as respostas de inglês e espanhol separadas nas questões 1 a 5;
- **Questões completas do ENEM 2023** (caderno azul dos dois dias): enunciados, alternativas e as figuras, gráficos e fórmulas recortados da prova original. Filtre por área, busque por palavra e toque em **Ver resposta**;
- **Conferir respostas:** digite as letras marcadas por um aluno (ou cole a sequência) e veja acertos, erros, em branco e o aproveitamento por área. Questões anuladas contam como acerto, como no ENEM;
- **Adicionar ao Banco:** copia a questão para o seu Banco, com o gabarito e a referência à prova oficial;
- **Redação:** o tema de cada ano (2020 a 2025) e as 5 competências com os níveis de 0 a 200. A redação não tem gabarito.

Fonte: [INEP/MEC, provas e gabaritos do ENEM](https://www.gov.br/inep/pt-br/areas-de-atuacao/avaliacao-e-exames-educacionais/enem/provas-e-gabaritos). Este app não é afiliado ao INEP/MEC; os dados foram obtidos das publicações oficiais. Como os dados foram extraídos e como incluir outros anos: [`lib/enem-data/LEIA-ME.md`](lib/enem-data/LEIA-ME.md).

## Novidades da versão 1.17.0

> **Ainda sem teste em celular de verdade:** a gota foi testada com toque simulado no navegador.

Só o visual mudou, no estilo de vidro. O modo prova, o anti-cola e as notas continuam iguais.

- **Gota na barra de abas (celular):** segure ou arraste o dedo na barra e solte na aba que quiser. O toque normal continua igual. Ela não aparece no estilo Material, com menos movimento, menos transparência ou mais contraste.
- **Topo (computador e tablet):** o desfoque cresce aos poucos em vez de ser igual na faixa toda.

## Novidades da versão 1.16.0

> **Ainda sem teste em aparelho de verdade:** a padronização passou pelos testes automáticos e pelo celular virtual. Biometria, privacidade na tela, tela a 90/120 Hz, atalhos do ícone e exportar/importar configurações ainda precisam de um aparelho real.

**Padronização do aplicativo Android.** Só as telas do app mudaram: servidor, painel e prova continuam iguais, e nada mexeu no modo prova nem no anti-cola. O que é sensível vem desligado e só liga se você quiser.

- **Taxa da tela:** Automática, 60, 90 ou 120 Hz, só com as taxas que o aparelho tem. O modo economia força 60 Hz, e dá para reduzir as animações.
- **Tema AMOLED:** preto puro nas telas do app; no painel e na prova ele aparece como Escuro. Tema dinâmico e ícone temático já existiam.
- **Sobre completo,** com versão, **Agradecimentos** e licenças, e **novidades ao atualizar** mostradas uma vez. As **boas-vindas** em 3 telas aparecem uma vez e nunca bloqueiam a prova.
- **Backup das configurações:** exportar e importar só as escolhas do app, nunca dados de aluno nem PIN. **Diagnóstico e feedback** também vão sem dado de aluno, PIN ou gabarito.
- **Permissões explicadas,** **biometria opcional só nos Ajustes,** **privacidade na tela** opcional, **atalhos no ícone** (Conectar, Ajustes e Buscar), **busca no app,** compartilhar o app, **sons e vibração** configuráveis e página de **privacidade**.
- **Idioma parcial:** português e inglês nas telas do app; o painel e a prova continuam em português.

## Novidades da versão 1.15.0

> **Ainda sem teste em celular de verdade:** as telas foram conferidas num celular virtual e no navegador.

- **Desfazer:** ao excluir uma prova ou uma questão do Banco, toque em **Desfazer** no aviso, que fica 10 segundos na tela. A prova volta com respostas e notas. Só a última exclusão pode voltar.
- **Calendário e relógio** para escolher o início e o encerramento da prova, com toque ou teclado.
- **Chave de ligar com ✓:** fica mais fácil ver o que está ligado.
- **Avisos no celular:** aparecem acima da barra de baixo, sem cobrir as abas.

## Novidades da versão 1.14.0

> **Ainda sem teste em celular de verdade:** as telas foram conferidas num celular virtual e no navegador.

**Telas no mesmo desenho do EducLib.** Nenhuma função saiu.
- **Barra de baixo no celular:** Início, Turma, Provas, Resultados e **Ajustes**, o novo nome de Configurações. **Banco**, **ENEM** e **Descritores** abrem pelo ícone no alto de **Provas**. No computador, continuam na barra lateral.
- **Provas e Resultados:** cartões com capa, situação, busca e filtros. Toque num cartão para abrir a prova.
- **Botão +** no celular: reúne criar, montar pelo Banco e importar.

**Mais seguro**
- Sair de uma prova com alterações pergunta se você quer salvar.
- Questões do Banco perguntam em qual rascunho entram.
- Excluir uma prova mostra o nome dela.

**Dois estilos, em Ajustes › Aparência**
- **Fundo liso,** sem degradê e sem roxo, também na prova do aluno.
- **Liquid Glass mais visível:** o conteúdo passa por baixo da barra de vidro.
- **Material 3 mais forte:** cores mais marcantes, números maiores e movimento de mola. No Android 12 ou mais novo, as cores vêm do papel de parede.

## Novidades da versão 1.13.0

> **Ainda sem teste em celular de verdade:** abrir, ligar, desligar e atualizar foram testados num celular virtual.

**No celular**
- **Abre direto no Início,** com o botão **Ligar o Atlas**. Antes de ligar, só o próprio celular entra, e você prepara turmas e provas com calma. Abrir uma prova ou um quiz também liga.
- **Atualiza por dentro:** o Atlas avisa, baixa e abre a confirmação do Android, sem passar pelo navegador. Vale a partir desta versão: ela mesma ainda precisa ser baixada por esta página.
- **Conectar ao computador:** fica no Início, para quem usa o Atlas do computador.

**No celular e no computador**
- **Material 3 mais bonito** (em **Configurações › Aparência**): fundo colorido, cartões claros, listas separadas e formas de flor.
- **Transições mais suaves** nas telas, nos menus e nas janelas. Com menos movimento ligado no aparelho, nada se mexe.
- **Botões:** não mudam mais de forma ao toque; só afundam um pouco.

## Novidades da versão 1.12.0

> **Ainda sem teste em celular de verdade:** as telas foram conferidas em celulares virtuais.

**Correções nos dois estilos**
- **Banco:** a opção **Excluir** não fica mais cortada no menu **⋯** de cada questão.
- **Prova:** a barra **Salvar** não cobre mais as últimas opções de um menu aberto.

**No estilo Material 3** (em **Configurações › Aparência**; o Liquid Glass continua igual)
- **Exportar com seta:** o toque baixa a planilha XLSX, e a seta mostra os outros formatos. **Adicionar questão** funciona do mesmo jeito.
- **Botão + no celular:** no **Banco**, reúne Nova questão, Montar prova, Questões prontas e as outras ações.
- **Andamento em onda** na prova do aluno e na **Presença**. Com menos movimento ligado no aparelho, nada se mexe.
- **Modo escuro:** a letra da alternativa marcada pelo aluno voltou a ser fácil de ler.

## Novidades da versão 1.11.0

> **Ainda sem teste em aparelho de verdade:** a troca do ícone depende da tela inicial de cada fabricante. Se o atalho sumir, coloque de novo pela lista de aplicativos.

- **Telas mais simples:** no celular, quatro abas (Início, Turma, Prova e Resultados) e a busca. **Banco**, **ENEM** e **Descritores** ficam dentro de **Prova**. Nenhuma função saiu: o que não está à vista fica no botão **⋯**, em **Exportar** ou em **Opções**.
- **Liquid Glass ou Material 3:** escolha em **Configurações › Aparência**. No Android 12 ou mais novo, o Material 3 usa as cores do papel de parede.
- **Ícone do app:** seis opções na mesma tela. No celular, o ícone muda quando você sai do app. No computador, muda na janela, e o atalho instalado continua com o ícone Prova.
- **Prova do aluno no celular:** Anterior, Pedir ajuda e Próxima ficam numa barra embaixo. Antes, o botão de ajuda cobria **Próxima**.
- **Textos mais fáceis de ler:** contraste maior em botões e avisos.

## Novidades da versão 1.10.0

> **Ainda sem teste em uso real:** as folhas das versões A a D impressas e lidas por uma câmera de verdade, e o quiz com a turma inteira na mesma rede. Antes de usar numa prova que vale nota, imprima duas folhas, preencha e corrija pela câmera.

- **Versões A, B, C e D no papel:** em **Prova › Mais ações**, a mesma prova sai com a ordem das questões e das alternativas trocada. Cada folha de respostas traz a versão marcada, e a câmera corrige pelo gabarito certo. **Corrija essas folhas só com a 1.10.0 ou mais nova:** uma versão antiga não reconhece a letra e erra a correção.
- **Quiz ao vivo no telão:** em **Prova › Mais ações**. Os alunos entram por QR Code e respondem no celular. Não vale nota e não fica guardado.
- **Montar prova:** em **Banco**, sorteia questões por conteúdo, habilidade, dificuldade e quantidade. Você pode trocar uma a uma antes de levar para a prova.
- **Análise das questões:** em **Resultados**, a partir de 10 provas entregues, mostra quais questões separaram bem quem aprendeu e quais podem estar com o gabarito errado.
- **Mais questões prontas de Química:** 1ª série (28), 3ª série (18) e mais 14 na 2ª.
- **Todas as turmas num arquivo só:** importe a lista que o SGE Diário gera, a partir da versão 2.24.0. O Atlas mostra o que vai mudar e guarda uma cópia de segurança antes de gravar.
- **Embaralhar:** alternativas como “todas as anteriores” e “apenas A e B” não mudam mais de lugar.

## Novidades da versão 1.9.0

> **Ainda sem teste em uso real:** a senha das cópias e os padrões das provas foram conferidos só pelos testes automáticos. Depois de criar a senha, baixe um backup e confira se ele abre.

- **Senha nas cópias de segurança:** crie em **Configurações › Backup e privacidade**. O backup baixado e a cópia de cada prova passam a sair cifrados, e a planilha de notas deixa de ser gravada junto, porque sairia aberta. **Se você esquecer a senha, a cópia não abre mais**, nem no Atlas. As cópias antigas continuam abrindo, e uma cópia com senha só abre da 1.9.0 em diante.
- **Padrões das provas novas:** tempo, embaralhar, mostrar o gabarito após o envio e som de entrega, em **Configurações**. Antes, o Atlas guardava essas escolhas e não as usava.
- **Bibliotecas atualizadas:** as partes de terceiros que vão no aplicativo foram atualizadas para corrigir falhas de segurança conhecidas.

## Novidades da versão 1.8.0

> **Ainda sem teste em uso real:** o envio direto das notas para uma planilha Google, que o Google pode recusar (copiar e colar a coluna não depende disso), e o aplicativo num celular de verdade (os testes foram num celular virtual). Quem já usa o aplicativo 1.7.0 no celular precisa baixar o APK desta versão à mão; o aviso de versão nova começa a partir dela.

- **Prova de recuperação:** em **Resultados**, o Atlas ordena as questões que a turma menos acertou, e você cria um rascunho com as que escolher.
- **Notas na planilha:** leva as notas para a coluna da sua planilha Google, na aba da turma, e mostra o que vai mudar antes de gravar. Se preferir não ligar nada, copie a coluna pronta e cole. **Teste primeiro numa cópia da planilha.**
- **Questões prontas de Química da 2ª série:** 42 questões de cinética, equilíbrio e eletroquímica, com gabarito e resolução, em **Banco › Questões prontas**. Agora também dá para levar várias questões do Banco para a prova de uma vez.
- **Prova adaptada:** letra maior, alto contraste e tempo extra por aluno, sem que a turma perceba, também na folha impressa. Ao encerrar, quem tem tempo extra pode continuar.
- **Simulado do ENEM:** tempo contado a partir da abertura, entrega automática no fim e acertos por área, da turma e de cada aluno. São acertos, não a nota do ENEM (TRI).
- **Aviso de versão nova no celular:** o app Android avisa quando sai uma versão final do Atlas. Versões de teste não geram aviso.
- **Ajustes sem ligar o Atlas:** no app Android, a engrenagem da tela inicial abre a aparência, a atualização e a lista do que precisa do Atlas ligado. O tema e a letra escolhidos ali valem também na prova e no painel.

## Novidades da versão 1.7.0

- **Visual no padrão Apple** no computador, no celular e no projetor: letras do sistema, listas agrupadas, barra de abas embaixo no celular (com **Mais** para o resto) e barra lateral no computador. Modo escuro, alto contraste e menos transparência seguem o aparelho.
- **App Android novo**, com o mesmo painel do computador: baixa planilhas e relatórios para a pasta Downloads/Atlas e imprime direto do celular.
- **Celular sem computador:** no app Android, toque em **Este celular › Ligar o Atlas neste celular**. O celular guarda as provas, as turmas e as respostas, e os alunos entram pelo endereço que aparece na tela. O roteador do próprio celular aceita poucos aparelhos; para a turma toda, use o Wi‑Fi da sala.
- **Fórmulas nas questões:** escreva entre cifrões, como `$x^2$` ou `$\ce{H2SO4}$` (química), e veja como o aluno vai ver. Os botões **Fórmula**, **Química**, **Fração** e **Raiz** ajudam. A IA também gera questões com fórmulas.
- **Tabelas e gráficos nas questões:** linhas com `|` viram tabela, e os blocos `[gráfico de barras: …]`, de linhas ou de pizza viram gráfico, na tela e na impressão.
- **Cartões com QR Code por aluno:** com a prova aberta, imprima um cartão para cada aluno. Ele aponta a câmera e entra sem digitar código nem número (ainda confirma o próprio nome).
- **Correção de prova de papel pela câmera:** em **Prova › Mais ações**, imprima uma folha de respostas por aluno. Depois, em **Resultados › Corrigir folhas pela câmera**, fotografe as folhas: o Atlas lê o número do aluno e as bolinhas, mostra para conferir e lança a nota.
- **Todas as turmas do SGE de uma vez:** em **Turma › Importar do SGE**, o professor só faz o login. O Atlas lê cada turma sozinho e salva, sem precisar abrir turma por turma (veja [Passo 1: Turma](#passo-1-turma-só-na-primeira-vez)).
- **Visual mais limpo**, no estilo dos apps da Apple: fundo neutro, cartões brancos, um só tom de azul e menos texto na tela.
- **Grades de cartões:** turmas, resultado da importação e configurações aparecem em grade.
- **Ações num menu ⋯:** cada aluno tem um único botão ⋯ em vez de quatro links.
- **Configurações agrupadas** (Geral, Conta, Rede e segurança, Dados). Backup, histórico e privacidade saíram da Ajuda e foram para **Configurações › Backup e privacidade**.

## Novidades da versão 1.6.0

- **Aba ENEM:** gabaritos oficiais de 2020 a 2025, questões completas de 2023 com as figuras originais, conferência de respostas por área e temas e competências da redação (veja a [seção acima](#provas-e-gabaritos-do-enem)).
- **Do ENEM para o Banco:** qualquer questão oficial vai para o Banco de questões com um clique, já com o gabarito.
- **Ícone do Atlas no aplicativo Android**, igual ao do computador.
- **Importar turma do SGE:** no Atlas instalado, entre no SGE numa janela do próprio Atlas e traga a lista de estudantes da turma (veja [Passo 1: Turma](#passo-1-turma-só-na-primeira-vez)). A senha não fica guardada.

## Novidades da versão 1.5.1

- **Ícone próprio do Atlas** no Windows, no Linux e no instalador (antes aparecia o ícone padrão do Electron).
- **Página completa na loja de aplicativos do Linux** (Ubuntu, Linux Mint): descrição, licença GPL, notas de versão, classificação livre e capturas de tela.
- Textos com plural correto, como "1 questão".

## Novidades da versão 1.5.0

- **Matriz de Referência do ENEM** completa na aba **Descritores**, com questões geradas por IA no estilo ENEM e **Redação ENEM** corrigida pelas 5 competências (veja a [seção acima](#matriz-de-referência-do-enem)).
- **Atlas para Linux:** instalador `.deb` com dois cliques para Ubuntu, Linux Mint e Linux Educacional, e AppImage para as demais distribuições. Atualiza sozinho, como no Windows.
- **Firewall no Linux:** quando o firewall está ligado, o Atlas oferece liberar a rede para os alunos (pede a senha uma vez).
- **Tela da prova mais limpa:** cada questão mostra só enunciado, alternativas, habilidade e peso; o resto fica em **Mais opções**. As ações da prova ficam em **Abrir para os alunos**, **Salvar** e **Mais ações**. Resultados sem respostas mostra uma mensagem simples, e o desempenho por questão já vem aberto.
- **Mais rápido na rede da escola:** as telas vão comprimidas para os aparelhos (cerca de 3 a 5 vezes menos dados), o que ajuda quando 40 alunos entram juntos.
- **Correção:** quem tocava em **Enviar** logo depois de responder podia ver o aviso falso "respostas não salvas"; agora o envio espera a última resposta ser gravada.

## Novidades da versão 1.4.0

**Para o professor**
- **Entrada mais simples:** no computador do professor o Atlas abre direto, sem PIN; outros aparelhos da rede pedem o PIN. Boas-vindas com dicas na primeira vez.
- **Prova nova** já começa com o editor de questões; ao abrir a prova, a tela vai até o código e o QR Code; o **projetor** abre numa janela própria.
- **Excluir prova com respostas**, digitando EXCLUIR e com cópia de segurança opcional.
- **Turma:** importar e atualizar listas mostra entradas, saídas e mudanças de nome antes de salvar.
- **Inteligência artificial em nuvem** (Gemini, ChatGPT, Claude, DeepSeek, Groq, OpenRouter, Mistral, xAI ou serviço compatível com OpenAI): lista de modelos com busca, teste de conexão, aviso quando o provedor desativa um modelo e erros mostrados dentro da janela. A IA local foi removida.
- **Modo de teste** com faixa de aviso sempre visível; **Perfis** para professores diferentes no mesmo computador.
- **Planilhas** CSV e XLSX com data e hora locais.

**Para os alunos**
- Turmas de **até 40 alunos** entrando e entregando ao mesmo tempo, mesmo numa rede que mostra todos com um único endereço.
- **Pedir ajuda** sempre ao alcance no celular; Voltar e Enviar sempre visíveis na janela de entrega, mesmo com o teclado aberto.
- Prova reaberta pelo professor volta sozinha para a tela do aluno; respostas guardadas durante quedas de Wi‑Fi são enviadas ao reconectar.
- Uso completo pelo teclado (Chromebook): atalhos `1`–`9`, `R`, setas e foco direto em **Sim, sou eu**.

## Licença

Copyright (C) 2026 nabikendo.

O Atlas é software livre: você pode usá-lo, redistribuí-lo e modificá-lo nos termos da **GNU General Public License, versão 3** ou (a seu critério) qualquer versão posterior, publicada pela Free Software Foundation. Escolas e professores podem instalar e adaptar o Atlas gratuitamente; quem distribuir uma versão modificada deve publicar o código dessa versão sob a mesma licença.

O Atlas é distribuído na esperança de ser útil, mas **sem qualquer garantia**. Veja o texto completo em [LICENSE](LICENSE).
