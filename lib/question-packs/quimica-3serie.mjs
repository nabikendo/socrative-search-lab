// Questões prontas de Química (3ª série do ensino médio): química orgânica.
// Mesmas regras de quimica-2serie.mjs: textos escritos para o Atlas, `id` fixo e contas refeitas no teste.

const tex = String.raw;

const FUNCOES = 'Cadeias e funções orgânicas';
const ISOMERIA = 'Isomeria';
const REACOES = 'Reações orgânicas';

const functions = [
  { id: 'qui3-fun-01', type: 'choice', difficulty: 'easy',
    text: tex`A tabela traz três substâncias comuns em casa.
| Produto | Fórmula |
| Álcool de limpeza | $\ce{CH3CH2OH}$ |
| Vinagre | $\ce{CH3COOH}$ |
| Removedor de esmalte | $\ce{CH3COCH3}$ |
As funções orgânicas dessas substâncias são, nessa ordem,`,
    options: ['álcool, ácido carboxílico e cetona.', 'álcool, éster e aldeído.', 'fenol, ácido carboxílico e éter.', 'éter, aldeído e cetona.', 'álcool, cetona e ácido carboxílico.'],
    correct: 'álcool, ácido carboxílico e cetona.',
    explanation: 'No etanol há –OH ligado a carbono saturado (álcool). No ácido acético há –COOH (ácido carboxílico). Na acetona, o grupo C=O está entre dois carbonos (cetona); se estivesse na ponta da cadeia, seria aldeído.' },

  { id: 'qui3-fun-02', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra a temperatura de ebulição de alcanos de cadeia normal.
[gráfico de linhas: Temperatura de ebulição (°C)]
Pentano: 36
Hexano: 69
Heptano: 98
Octano: 126
[/gráfico]
A temperatura de ebulição aumenta ao longo da série porque, com mais carbonos,`,
    options: [
      'as interações entre as moléculas ficam mais intensas.',
      'as ligações entre carbono e hidrogênio ficam mais fracas.',
      'as moléculas passam a formar ligações de hidrogênio.',
      'as moléculas se tornam iônicas.',
      'a cadeia deixa de ser saturada.'],
    correct: 'as interações entre as moléculas ficam mais intensas.',
    explanation: 'Alcanos são apolares e se atraem por dipolo induzido. Quanto maior a molécula, maior a superfície de contato e mais intensa essa atração, então é preciso mais energia para separá-las. É assim que o petróleo é separado em frações.' },

  { id: 'qui3-fun-03', type: 'choice', difficulty: 'medium',
    text: tex`Qual é o nome do hidrocarboneto $\ce{CH3-CH(CH3)-CH2-CH3}$?`,
    options: ['Pentano', '2-metilbutano', '3-metilbutano', '2-metilpentano', '2,2-dimetilpropano'],
    correct: '2-metilbutano',
    explanation: 'A cadeia principal tem 4 carbonos (butano), com um grupo metil. A numeração começa pela ponta mais próxima da ramificação, o que dá a posição 2. “3-metilbutano” é a mesma molécula contada pelo lado errado.' },

  { id: 'qui3-fun-04', type: 'choice', difficulty: 'medium',
    text: tex`O etanol, $\ce{CH3CH2OH}$, se mistura com a água em qualquer proporção; o hexano, $\ce{C6H14}$, forma uma camada separada. O etanol se mistura porque`,
    options: [
      'seu grupo –OH forma ligações de hidrogênio com a água.',
      'é menos denso que a água.',
      'se transforma em íons ao entrar na água.',
      'é um hidrocarboneto de cadeia curta.',
      'reage com a água e forma um sal.'],
    correct: 'seu grupo –OH forma ligações de hidrogênio com a água.',
    explanation: 'A parte –OH do etanol é polar e interage com a água por ligações de hidrogênio. O hexano é apolar e não consegue essa interação. A densidade diz quem fica em cima, mas não se os líquidos se misturam.' },

  { id: 'qui3-fun-05', type: 'choice', difficulty: 'easy',
    text: 'Um dos componentes da gasolina é um alcano com 8 átomos de carbono. Qual é a sua fórmula molecular?',
    options: [tex`$\ce{C8H8}$`, tex`$\ce{C8H14}$`, tex`$\ce{C8H16}$`, tex`$\ce{C8H18}$`, tex`$\ce{C8H20}$`],
    correct: tex`$\ce{C8H18}$`,
    explanation: tex`Alcanos seguem a fórmula geral $\ce{C_{n}H_{2n+2}}$: com $n = 8$, são $2 \times 8 + 2 = 18$ hidrogênios. $\ce{C8H16}$ corresponde a um alceno ou a um ciclano, e $\ce{C8H14}$, a um alcino, por exemplo.` },

  { id: 'qui3-fun-06', type: 'multi', difficulty: 'hard',
    text: tex`O ácido acetilsalicílico, princípio ativo da aspirina, pode ser representado por $\ce{HOOC-C6H4-OCOCH3}$, em que $\ce{C6H4}$ é um anel benzênico. Marque todas as funções orgânicas presentes na molécula.`,
    options: ['Ácido carboxílico', 'Éster', 'Álcool', 'Cetona', 'Amina'],
    correct: ['Ácido carboxílico', 'Éster'],
    explanation: 'O grupo –COOH é de ácido carboxílico. No grupo –O–CO–CH₃, a carbonila está ligada a um oxigênio que segue para outro carbono: é um éster, e não uma cetona. Não há –OH livre de álcool nem nitrogênio.' },
];

const isomerism = [
  { id: 'qui3-iso-01', type: 'choice', difficulty: 'easy',
    text: tex`O etanol, $\ce{CH3CH2OH}$, é líquido à temperatura ambiente. O éter dimetílico, $\ce{CH3OCH3}$, é um gás. Os dois têm a mesma fórmula molecular, $\ce{C2H6O}$. Eles são isômeros de`,
    options: ['função.', 'cadeia.', 'posição.', 'geometria (cis-trans).', 'óptica.'],
    correct: 'função.',
    explanation: 'Mesma fórmula molecular e funções diferentes (álcool e éter): isomeria de função. É também por isso que as propriedades mudam tanto: só o etanol forma ligações de hidrogênio entre as próprias moléculas.' },

  { id: 'qui3-iso-02', type: 'choice', difficulty: 'easy',
    text: tex`O gás de cozinha contém os dois compostos da tabela.
| Nome | Fórmula | Ebulição (°C) |
| Butano | $\ce{CH3CH2CH2CH3}$ | −0,5 |
| Metilpropano | $\ce{CH3CH(CH3)CH3}$ | −11,7 |
A isomeria entre eles é de`,
    options: ['cadeia.', 'função.', 'posição.', 'compensação (metameria).', 'óptica.'],
    correct: 'cadeia.',
    explanation: tex`Os dois são alcanos de fórmula $\ce{C4H10}$. Um tem cadeia normal e o outro, ramificada: isomeria de cadeia. A molécula ramificada é mais compacta, encosta menos nas vizinhas e ferve a uma temperatura menor.` },

  { id: 'qui3-iso-03', type: 'choice', difficulty: 'medium',
    text: 'Qual destes alcenos apresenta isomeria geométrica (cis-trans)?',
    options: ['Eteno', 'Propeno', 'But-1-eno', 'But-2-eno', '2-metilpropeno'],
    correct: 'But-2-eno',
    explanation: tex`É preciso que CADA carbono da dupla tenha dois ligantes diferentes entre si. No but-2-eno, $\ce{CH3-CH=CH-CH3}$, os dois têm H e $\ce{CH3}$. Nos outros, ao menos um dos carbonos da dupla tem dois ligantes iguais.` },

  { id: 'qui3-iso-04', type: 'choice', difficulty: 'medium',
    text: 'Uma molécula com um carbono assimétrico (quiral) apresenta isomeria óptica. Qual das substâncias tem um carbono desse tipo?',
    options: [tex`$\ce{CH3CH2OH}$`, tex`$\ce{CH3COOH}$`, tex`$\ce{CH3CH(OH)CH3}$`, tex`$\ce{CH3CH(OH)COOH}$`, tex`$\ce{CH3CH2COOH}$`],
    correct: tex`$\ce{CH3CH(OH)COOH}$`,
    explanation: tex`O carbono quiral tem quatro ligantes diferentes. No ácido láctico, $\ce{CH3CH(OH)COOH}$, o carbono do meio está ligado a H, OH, $\ce{CH3}$ e COOH. Em $\ce{CH3CH(OH)CH3}$, dois dos ligantes são iguais.` },

  { id: 'qui3-iso-05', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra quantos isômeros planos existem para alguns alcanos.
[gráfico de barras: Isômeros planos]
$\ce{C4H10}$: 2
$\ce{C5H12}$: 3
$\ce{C6H14}$: 5
$\ce{C7H16}$: 9
[/gráfico]
Quais são os três isômeros de $\ce{C5H12}$?`,
    options: [
      'pentano, 2-metilbutano e 2,2-dimetilpropano.',
      'pentano, 2-metilbutano e 3-metilbutano.',
      'pentano, ciclopentano e 2-metilbutano.',
      'pentano, 2-metilpentano e 3-metilpentano.',
      'pentano, pent-1-eno e pent-2-eno.'],
    correct: 'pentano, 2-metilbutano e 2,2-dimetilpropano.',
    explanation: tex`Os três têm 5 carbonos e 12 hidrogênios. “3-metilbutano” é o próprio 2-metilbutano. O ciclopentano e os pentenos têm fórmula $\ce{C5H10}$, e os metilpentanos têm 6 carbonos.` },

  { id: 'qui3-iso-06', type: 'numeric', difficulty: 'hard',
    text: tex`O 2-bromo-3-clorobutano, $\ce{CH3-CHBr-CHCl-CH3}$, tem 2 carbonos assimétricos diferentes entre si. Quantos isômeros opticamente ativos ele apresenta?`,
    correct: 4,
    explanation: tex`Com $n$ carbonos assimétricos diferentes, o número de isômeros opticamente ativos é $2^n$:
$$2^2 = 4$$
São dois pares de enantiômeros.` },
];

const reactions = [
  { id: 'qui3-rea-01', type: 'choice', difficulty: 'easy',
    text: tex`O aroma de algumas balas vem de ésteres. Na reação $\ce{CH3COOH + CH3CH2OH <=> CH3COOCH2CH3 + H2O}$, um ácido carboxílico e um álcool formam um éster e água. O nome dessa reação é`,
    options: ['esterificação.', 'saponificação.', 'combustão.', 'polimerização.', 'hidrogenação.'],
    correct: 'esterificação.',
    explanation: 'Ácido carboxílico + álcool ⇌ éster + água é a esterificação. A reação inversa é a hidrólise do éster. A saponificação parte de um éster com uma base forte e produz sabão.' },

  { id: 'qui3-rea-02', type: 'choice', difficulty: 'medium',
    text: tex`A água de bromo, alaranjada, perde a cor quando reage com ligações duplas entre carbonos, como em $\ce{C2H4 + Br2 -> C2H4Br2}$. Qual das substâncias também descora a água de bromo rapidamente?`,
    options: ['Metano', 'Propano', 'Propeno', 'Butano', 'Hexano'],
    correct: 'Propeno',
    explanation: 'O propeno é um alceno: a ligação dupla se abre e recebe os dois átomos de bromo (reação de adição). Os outros são alcanos, que só têm ligações simples e não fazem essa adição.' },

  { id: 'qui3-rea-03', type: 'choice', difficulty: 'medium',
    text: tex`A combustão completa do etanol é $\ce{C2H6O + 3O2 -> 2CO2 + 3H2O}$. Qual massa de gás carbônico, em gramas, é liberada na queima de 92 g de etanol? Dados: $\ce{C2H6O}$ = 46 g/mol; $\ce{CO2}$ = 44 g/mol.`,
    options: ['44', '88', '92', '132', '176'],
    correct: '176',
    explanation: tex`$$\frac{92}{46} = 2 \text{ mol de etanol} \quad\Rightarrow\quad 4 \text{ mol de } \ce{CO2} = 4 \times 44 = 176 \text{ g}$$
A massa de gás carbônico é maior que a do etanol porque inclui o oxigênio do ar.` },

  { id: 'qui3-rea-04', type: 'choice', difficulty: 'medium',
    text: tex`A tabela relaciona alguns plásticos e as moléculas pequenas que os formam.
| Monômero | Polímero | Uso |
| $\ce{CH2=CH2}$ | Polietileno | sacolas |
| $\ce{CH2=CHCl}$ | PVC | canos |
| $\ce{CF2=CF2}$ | Teflon | panelas |
O que os três monômeros têm em comum e permite que se unam em cadeias longas?`,
    options: [
      'a ligação dupla, que se abre e liga uma molécula à seguinte.',
      'o grupo –OH, que libera água em cada união.',
      'a presença de cloro ou flúor.',
      'a cadeia fechada, que se rompe com o calor.',
      'a capacidade de formar íons em água.'],
    correct: 'a ligação dupla, que se abre e liga uma molécula à seguinte.',
    explanation: 'É a polimerização por adição: a dupla entre os carbonos se abre e cada molécula se liga à próxima, sem sobrar nenhum subproduto. A que libera água é a polimerização por condensação, como a do náilon.' },

  { id: 'qui3-rea-05', type: 'choice', difficulty: 'medium',
    text: tex`Uma garrafa de vinho ficou aberta, e a acidez foi medida ao longo dos dias.
[gráfico de linhas: Ácido acético (g/L)]
Dia 0: 0,5
Dia 5: 2
Dia 10: 6
Dia 15: 12
[/gráfico]
A reação que ocorre, com ajuda de bactérias, é $\ce{C2H6O + O2 -> C2H4O2 + H2O}$. O vinho fica azedo porque o etanol sofre`,
    options: ['oxidação pelo oxigênio do ar.', 'redução pelo oxigênio do ar.', 'hidrogenação.', 'polimerização.', 'evaporação, que concentra o ácido.'],
    correct: 'oxidação pelo oxigênio do ar.',
    explanation: 'O etanol (álcool) reage com o oxigênio e vira ácido acético (ácido carboxílico): é uma oxidação. É assim que se faz vinagre de propósito. Fechar bem a garrafa deixa a reação lenta porque falta oxigênio.' },

  { id: 'qui3-rea-06', type: 'numeric', difficulty: 'hard',
    text: tex`O biodiesel é produzido a partir de óleos vegetais e metanol. Para a trioleína, a reação é $\ce{C57H104O6 + 3CH4O -> C3H8O3 + 3C19H36O2}$, em que $\ce{C3H8O3}$ é a glicerina. Qual massa de glicerina, em gramas, se forma a partir de 1768 g de trioleína? Dados: trioleína = 884 g/mol; glicerina = 92 g/mol.`,
    correct: 184,
    explanation: tex`$$\frac{1768}{884} = 2 \text{ mol de trioleína}$$
A proporção com a glicerina é de 1 para 1, então são 2 mol: $2 \times 92 = 184$ g. A glicerina é aproveitada em sabonetes e cosméticos.` },
];

const withTopic = (topic, list) => list.map((question) => ({ weight: 1, area: 'CN', ...question, topic }));

export default {
  id: 'quimica-3serie',
  title: 'Química · 3ª série',
  description: 'Química orgânica: funções, isomeria e reações, com gabarito e resolução.',
  questions: [...withTopic(FUNCOES, functions), ...withTopic(ISOMERIA, isomerism), ...withTopic(REACOES, reactions)],
};
