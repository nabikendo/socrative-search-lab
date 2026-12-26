// Questões prontas de Química (1ª série do ensino médio): átomo, tabela periódica, ligações e estequiometria.
// Mesmas regras de quimica-2serie.mjs: textos escritos para o Atlas, `id` fixo e contas refeitas no teste.

const tex = String.raw;

const ATOMO = 'Estrutura do átomo';
const TABELA = 'Tabela periódica';
const LIGACOES = 'Ligações químicas';
const ESTEQ = 'Estequiometria';

const atom = [
  { id: 'qui1-ato-01', type: 'choice', difficulty: 'easy',
    text: tex`A tabela mostra as partículas de quatro espécies químicas.
| Espécie | Prótons | Nêutrons | Elétrons |
| I | 6 | 6 | 6 |
| II | 6 | 8 | 6 |
| III | 7 | 7 | 7 |
| IV | 8 | 8 | 10 |
Quais delas são isótopos entre si?`,
    options: ['I e II', 'I e III', 'II e III', 'II e IV', 'III e IV'],
    correct: 'I e II',
    explanation: 'Isótopos têm o mesmo número de prótons (são o mesmo elemento) e números de nêutrons diferentes. I e II têm 6 prótons, com 6 e 8 nêutrons: são carbono-12 e carbono-14.' },

  { id: 'qui1-ato-02', type: 'choice', difficulty: 'easy',
    text: tex`O cálcio tem número atômico 20. Quantos elétrons tem o íon $\ce{Ca^2+}$?`,
    options: ['18', '20', '22', '38', '40'],
    correct: '18',
    explanation: tex`O átomo neutro tem 20 prótons e 20 elétrons. A carga $2+$ indica que ele PERDEU 2 elétrons: $20 - 2 = 18$. O número de prótons continua 20.` },

  { id: 'qui1-ato-03', type: 'choice', difficulty: 'medium',
    text: 'No experimento de Rutherford, partículas alfa (positivas) foram lançadas contra uma lâmina muito fina de ouro. A grande maioria atravessou a lâmina sem desviar, e poucas voltaram. O fato de a maioria atravessar sem desvio indica que',
    options: [
      'o átomo é formado, em sua maior parte, por espaço vazio.',
      'o átomo é uma esfera maciça e indivisível.',
      'as cargas positivas estão espalhadas por todo o átomo.',
      'os elétrons ocupam níveis de energia definidos.',
      'o núcleo do ouro tem carga negativa.'],
    correct: 'o átomo é formado, em sua maior parte, por espaço vazio.',
    explanation: 'Se o átomo fosse maciço ou tivesse a carga positiva espalhada, quase todas as partículas teriam comportamento parecido. As que passaram direto não encontraram nada no caminho; as poucas que voltaram bateram perto do núcleo, pequeno, denso e positivo. Os níveis de energia vieram depois, com Bohr.' },

  { id: 'qui1-ato-04', type: 'choice', difficulty: 'medium',
    text: tex`O cloro natural é uma mistura de dois isótopos, de massas 35 e 37. O gráfico mostra a abundância aproximada de cada um.
[gráfico de barras: Abundância dos isótopos do cloro (%)]
Cloro-35: 75
Cloro-37: 25
[/gráfico]
Qual é a massa atômica média do cloro, em u?`,
    options: ['35,0', '35,5', '36,0', '36,5', '37,0'],
    correct: '35,5',
    explanation: tex`É uma média ponderada pela abundância:
$$\frac{75 \times 35 + 25 \times 37}{100} = 35{,}5$$
O valor fica mais perto de 35 porque esse isótopo é o mais comum. A média simples (36) valeria só se houvesse metade de cada um.` },

  { id: 'qui1-ato-05', type: 'choice', difficulty: 'medium',
    text: tex`O fósforo tem número atômico 15 e distribuição eletrônica $1s^2\,2s^2\,2p^6\,3s^2\,3p^3$. Quantos elétrons há na camada de valência?`,
    options: ['2', '3', '5', '8', '15'],
    correct: '5',
    explanation: tex`A camada de valência é a mais externa: a terceira. Nela estão os elétrons de $3s^2$ e de $3p^3$, ou seja, $2 + 3 = 5$. Contar só o subnível $3p$ dá 3, um erro comum.` },

  { id: 'qui1-ato-06', type: 'choice', difficulty: 'medium',
    text: 'Nos fogos de artifício, sais de metais diferentes produzem cores diferentes. Segundo o modelo de Bohr, a luz colorida aparece quando os elétrons',
    options: [
      'absorvem energia e passam para um nível mais externo.',
      'voltam para um nível de menor energia e liberam a diferença na forma de luz.',
      'caem no núcleo e se juntam aos prótons.',
      'são destruídos pela alta temperatura.',
      'giram mais devagar sem mudar de nível.'],
    correct: 'voltam para um nível de menor energia e liberam a diferença na forma de luz.',
    explanation: 'O calor da queima leva os elétrons a níveis de maior energia (absorção). Ao voltar, eles emitem luz com energia igual à diferença entre os níveis. Como essa diferença muda de um elemento para outro, a cor também muda.' },

  { id: 'qui1-ato-07', type: 'multi', difficulty: 'hard',
    text: tex`Considere o cátion $\ce{^{23}_{11}Na+}$. Marque todas as afirmações corretas.`,
    options: ['Tem 11 prótons.', 'Tem 12 nêutrons.', 'Tem 11 elétrons.', 'Tem o mesmo número de elétrons que o neônio (Z = 10).', 'Tem número de massa 34.'],
    correct: ['Tem 11 prótons.', 'Tem 12 nêutrons.', 'Tem o mesmo número de elétrons que o neônio (Z = 10).'],
    explanation: tex`Z = 11 dá 11 prótons, e $23 - 11 = 12$ nêutrons. Como o íon perdeu 1 elétron, ficou com 10, igual ao neônio: os dois são isoeletrônicos. O número de massa é 23, a soma de prótons e nêutrons.` },
];

const periodic = [
  { id: 'qui1-tab-01', type: 'choice', difficulty: 'easy',
    text: tex`A tabela traz três metais que reagem de forma parecida com a água.
| Elemento | Distribuição eletrônica por camadas |
| Lítio | 2 - 1 |
| Sódio | 2 - 8 - 1 |
| Potássio | 2 - 8 - 8 - 1 |
O comportamento químico parecido se explica porque os três têm`,
    options: [
      'o mesmo número de camadas.',
      'um elétron na camada de valência.',
      'o mesmo número de prótons.',
      'a mesma massa atômica.',
      'dois elétrons na primeira camada, como todos os metais.'],
    correct: 'um elétron na camada de valência.',
    explanation: 'Quem comanda as reações são os elétrons da última camada. Os três elementos estão no grupo 1 e têm 1 elétron de valência, que perdem com facilidade. O número de camadas é diferente: 2, 3 e 4.' },

  { id: 'qui1-tab-02', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra a primeira energia de ionização de metais do grupo 1, em valores aproximados.
[gráfico de barras: 1ª energia de ionização (kJ/mol)]
Lítio: 520
Sódio: 496
Potássio: 419
Rubídio: 403
[/gráfico]
De cima para baixo no grupo, a energia necessária para arrancar um elétron diminui porque o elétron de valência`,
    options: [
      'fica mais longe do núcleo e é atraído com menos força.',
      'fica mais perto do núcleo e é atraído com mais força.',
      'passa a ter carga positiva.',
      'deixa de existir nos átomos maiores.',
      'é compartilhado com os átomos vizinhos.'],
    correct: 'fica mais longe do núcleo e é atraído com menos força.',
    explanation: 'A cada período há uma camada a mais. O elétron de valência fica mais distante e mais protegido pelas camadas internas, então é mais fácil retirá-lo. Por isso o rubídio reage com mais violência que o lítio.' },

  { id: 'qui1-tab-03', type: 'choice', difficulty: 'medium',
    text: 'Sódio (Z = 11), magnésio (Z = 12), alumínio (Z = 13), silício (Z = 14) e cloro (Z = 17) estão no mesmo período. Qual deles tem o maior raio atômico?',
    options: ['Sódio', 'Magnésio', 'Alumínio', 'Silício', 'Cloro'],
    correct: 'Sódio',
    explanation: 'No mesmo período, todos têm o mesmo número de camadas. Da esquerda para a direita aumenta o número de prótons, que atraem mais os elétrons e encolhem o átomo. O maior é o que tem menos prótons: o sódio.' },

  { id: 'qui1-tab-04', type: 'choice', difficulty: 'medium',
    text: tex`A distribuição eletrônica de um elemento termina em $3s^2\,3p^5$. Em que período e grupo ele está?`,
    options: ['3º período, grupo 5', '3º período, grupo 15', '3º período, grupo 17', '5º período, grupo 13', '7º período, grupo 3'],
    correct: '3º período, grupo 17',
    explanation: tex`O maior número de camada é 3: terceiro período. São $2 + 5 = 7$ elétrons de valência; nos elementos que terminam em $p$, o grupo é $10 + 7 = 17$, o dos halogênios. É o cloro.` },

  { id: 'qui1-tab-05', type: 'choice', difficulty: 'medium',
    text: 'Qual alternativa traz os elementos em ordem CRESCENTE de eletronegatividade?',
    options: ['K, Si, S, O, F', 'F, O, S, Si, K', 'O, F, S, Si, K', 'K, S, Si, F, O', 'Si, K, S, O, F'],
    correct: 'K, Si, S, O, F',
    explanation: 'A eletronegatividade cresce da esquerda para a direita e de baixo para cima; o flúor é o mais eletronegativo de todos. Na escala de Pauling, os valores são aproximadamente K 0,8; Si 1,9; S 2,6; O 3,4; F 4,0.' },

  { id: 'qui1-tab-06', type: 'choice', difficulty: 'easy',
    text: tex`O íon $\ce{Na+}$ é menor que o átomo de sódio (Z = 11). Isso acontece porque, ao formar o íon, o átomo`,
    options: ['perde a sua camada mais externa.', 'perde um próton.', 'ganha um elétron.', 'ganha uma camada.', 'perde nêutrons do núcleo.'],
    correct: 'perde a sua camada mais externa.',
    explanation: tex`O sódio tem distribuição 2 - 8 - 1. Ao perder o único elétron da terceira camada, fica com 2 - 8: uma camada a menos. Além disso, os 11 prótons agora atraem só 10 elétrons. O núcleo não muda.` },

  { id: 'qui1-tab-07', type: 'choice', difficulty: 'hard',
    text: tex`A tabela mostra as quatro primeiras energias de ionização de um elemento do 3º período, em valores aproximados.
| Elétron retirado | Energia (kJ/mol) |
| 1º | 578 |
| 2º | 1817 |
| 3º | 2745 |
| 4º | 11577 |
A que grupo ele pertence?`,
    options: ['Grupo 1', 'Grupo 2', 'Grupo 13', 'Grupo 14', 'Grupo 17'],
    correct: 'Grupo 13',
    explanation: 'O grande salto está entre o 3º e o 4º elétron: a energia fica mais de quatro vezes maior. Isso mostra que o 4º elétron já sai de uma camada interna, então há 3 elétrons de valência. É o alumínio, do grupo 13.' },
];

const bonds = [
  { id: 'qui1-lig-01', type: 'choice', difficulty: 'easy',
    text: tex`O magnésio forma o íon $\ce{Mg^2+}$ e o cloro forma o íon $\ce{Cl-}$. Qual é a fórmula do composto formado pelos dois?`,
    options: [tex`$\ce{MgCl}$`, tex`$\ce{MgCl2}$`, tex`$\ce{Mg2Cl}$`, tex`$\ce{Mg2Cl2}$`, tex`$\ce{MgCl3}$`],
    correct: tex`$\ce{MgCl2}$`,
    explanation: tex`O composto é neutro: a soma das cargas precisa ser zero. Para compensar a carga $2+$ do magnésio são necessários dois íons $\ce{Cl-}$.` },

  { id: 'qui1-lig-02', type: 'choice', difficulty: 'medium',
    text: tex`Quatro substâncias foram testadas no laboratório.
| Substância | Ponto de fusão (°C) | Conduz sólida? | Conduz fundida? |
| A | 801 | não | sim |
| B | 1085 | sim | sim |
| C | 0 | não | não |
| D | 1710 | não | não |
Qual delas tem o comportamento típico de um composto iônico?`,
    options: ['A', 'B', 'C', 'D', 'Nenhuma delas'],
    correct: 'A',
    explanation: 'No sólido iônico, os íons estão presos e não há condução; fundido, eles se movem e conduzem. É o caso de A (os dados são do sal de cozinha). B conduz nos dois estados: metal (cobre). C é molecular (água) e D, que não conduz nem fundida, é covalente (sílica).' },

  { id: 'qui1-lig-03', type: 'choice', difficulty: 'medium',
    text: tex`As ligações das moléculas de $\ce{CO2}$ e de $\ce{H2O}$ são polares. Mesmo assim, a molécula de $\ce{CO2}$ é apolar e a de $\ce{H2O}$ é polar. A diferença está`,
    options: [
      'na geometria: a molécula de gás carbônico é linear e a de água é angular.',
      'no número de átomos: só moléculas com três átomos são polares.',
      'no estado físico: gases são sempre apolares.',
      'na massa: moléculas mais pesadas são apolares.',
      'no tipo de ligação: a água é um composto iônico.'],
    correct: 'na geometria: a molécula de gás carbônico é linear e a de água é angular.',
    explanation: 'No gás carbônico, linear, as duas ligações puxam em sentidos opostos e se anulam. Na água, angular, os efeitos se somam e sobra um lado negativo (o do oxigênio) e outro positivo (o dos hidrogênios). As duas moléculas têm três átomos.' },

  { id: 'qui1-lig-04', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra a temperatura de ebulição, em kelvin, de compostos de hidrogênio com elementos do grupo 16.
[gráfico de barras: Temperatura de ebulição (K)]
$\ce{H2O}$: 373
$\ce{H2S}$: 213
$\ce{H2Se}$: 232
$\ce{H2Te}$: 271
[/gráfico]
A água não segue a tendência dos outros três porque suas moléculas`,
    options: [
      'são as mais pesadas do grupo.',
      'se unem por ligações de hidrogênio, mais intensas.',
      'são apolares.',
      'têm ligações iônicas entre o oxigênio e o hidrogênio.',
      'se separam em átomos ao ferver.'],
    correct: 'se unem por ligações de hidrogênio, mais intensas.',
    explanation: tex`De $\ce{H2S}$ a $\ce{H2Te}$ a temperatura sobe com o tamanho da molécula. A água é a menor, mas o hidrogênio ligado ao oxigênio forma ligações de hidrogênio com as moléculas vizinhas. Ferver separa as moléculas umas das outras, sem quebrar as ligações O–H.` },

  { id: 'qui1-lig-05', type: 'choice', difficulty: 'easy',
    text: tex`O nitrogênio tem 5 elétrons de valência. Na molécula de $\ce{N2}$, cada átomo completa oito elétrons na última camada. Quantos pares de elétrons os dois átomos compartilham?`,
    options: ['1', '2', '3', '4', '5'],
    correct: '3',
    explanation: tex`Cada átomo precisa de $8 - 5 = 3$ elétrons, então são três pares compartilhados: uma ligação tripla. Ela é muito forte, e por isso o gás nitrogênio do ar reage pouco.` },

  { id: 'qui1-lig-06', type: 'choice', difficulty: 'easy',
    text: 'Fios elétricos são feitos de cobre porque os metais conduzem bem a corrente, mesmo no estado sólido. Isso ocorre porque nos metais há',
    options: ['íons que se movem livremente pelo sólido.', 'elétrons de valência que se movem livremente entre os átomos.', 'moléculas polares alinhadas.', 'pares de elétrons presos entre dois átomos vizinhos.', 'prótons que passam de um átomo para outro.'],
    correct: 'elétrons de valência que se movem livremente entre os átomos.',
    explanation: 'Na ligação metálica, os elétrons de valência não pertencem a um átomo só: formam um “mar de elétrons” que se desloca quando há tensão elétrica. Os íons positivos ficam em posições fixas, e os prótons não saem do núcleo.' },

  { id: 'qui1-lig-07', type: 'multi', difficulty: 'hard',
    text: tex`Marque todas as moléculas APOLARES.`,
    options: [tex`$\ce{CO2}$`, tex`$\ce{CH4}$`, tex`$\ce{O2}$`, tex`$\ce{NH3}$`, tex`$\ce{H2O}$`],
    correct: [tex`$\ce{CO2}$`, tex`$\ce{CH4}$`, tex`$\ce{O2}$`],
    explanation: tex`$\ce{O2}$ tem dois átomos iguais. $\ce{CO2}$ (linear) e $\ce{CH4}$ (tetraédrica) são simétricas, e os efeitos das ligações se anulam. $\ce{NH3}$ (piramidal) e $\ce{H2O}$ (angular) têm pares de elétrons livres no átomo central, que tiram a simetria.` },
];

const stoichiometry = [
  { id: 'qui1-est-01', type: 'choice', difficulty: 'easy',
    text: tex`Qual é a massa molar do ácido sulfúrico, $\ce{H2SO4}$, em g/mol? Dados: H = 1; S = 32; O = 16.`,
    options: ['49', '50', '82', '98', '196'],
    correct: '98',
    explanation: tex`$$2 \times 1 + 32 + 4 \times 16 = 98$$
O índice 4 vale só para o oxigênio, e o 2, só para o hidrogênio.` },

  { id: 'qui1-est-02', type: 'choice', difficulty: 'easy',
    text: tex`A amônia é produzida pela reação $\ce{N2 + 3H2 -> 2NH3}$. Quantos mols de amônia se formam a partir de 6 mol de gás hidrogênio, com nitrogênio de sobra?`,
    options: ['2', '3', '4', '6', '9'],
    correct: '4',
    explanation: tex`A proporção é de 3 mol de $\ce{H2}$ para 2 mol de $\ce{NH3}$:
$$6 \times \frac{2}{3} = 4$$` },

  { id: 'qui1-est-03', type: 'choice', difficulty: 'medium',
    text: tex`O calcário é aquecido para produzir cal: $\ce{CaCO3 -> CaO + CO2}$. Qual é a massa de gás carbônico, em gramas, liberada na decomposição completa de 200 g de $\ce{CaCO3}$? Dados: $\ce{CaCO3}$ = 100 g/mol; $\ce{CO2}$ = 44 g/mol.`,
    options: ['44', '56', '88', '112', '200'],
    correct: '88',
    explanation: tex`$$\frac{200}{100} = 2 \text{ mol de } \ce{CaCO3}$$
A proporção é de 1 para 1, então saem 2 mol de $\ce{CO2}$: $2 \times 44 = 88$ g. Os 112 g que faltam para 200 g são a cal.` },

  { id: 'qui1-est-04', type: 'choice', difficulty: 'medium',
    text: tex`Na queima do metano em recipiente fechado, $\ce{CH4 + 2O2 -> CO2 + 2H2O}$, foram medidas as massas abaixo.
| Substância | Massa (g) |
| Metano consumido | 16 |
| Gás oxigênio consumido | 64 |
| Gás carbônico formado | 44 |
Qual é a massa de água formada, em gramas?`,
    options: ['18', '20', '36', '80', '124'],
    correct: '36',
    explanation: tex`Pela lei de Lavoisier, a massa total não muda: entraram $16 + 64 = 80$ g, então saíram 80 g.
$$80 - 44 = 36$$` },

  { id: 'qui1-est-05', type: 'choice', difficulty: 'medium',
    text: tex`Um grupo queimou amostras de magnésio, $\ce{2Mg + O2 -> 2MgO}$, e pesou o óxido formado em cada caso.
[gráfico de linhas: Massa de $\ce{MgO}$ formada (g)]
12 g de Mg: 20
24 g de Mg: 40
36 g de Mg: 60
[/gráfico]
Mantida a proporção, qual massa de óxido se forma na queima completa de 60 g de magnésio, em gramas?`,
    options: ['72', '80', '84', '100', '120'],
    correct: '100',
    explanation: tex`Pela lei de Proust, a proporção em massa é fixa: 20 g de óxido para cada 12 g de magnésio.
$$60 \times \frac{20}{12} = 100$$
Os 40 g a mais são o oxigênio que se juntou ao metal.` },

  { id: 'qui1-est-06', type: 'numeric', difficulty: 'hard',
    text: tex`Em um recipiente há 8 g de gás hidrogênio e 32 g de gás oxigênio, que reagem até um deles acabar: $\ce{2H2 + O2 -> 2H2O}$. Qual é a massa de água formada, em gramas? Dados: H = 1; O = 16.`,
    correct: 36,
    explanation: tex`Há $8 / 2 = 4$ mol de $\ce{H2}$ e $32 / 32 = 1$ mol de $\ce{O2}$. Para 1 mol de $\ce{O2}$ bastam 2 mol de $\ce{H2}$: o oxigênio acaba primeiro (é o limitante) e sobram 2 mol de hidrogênio.
Formam-se 2 mol de água: $2 \times 18 = 36$ g.` },

  { id: 'qui1-est-07', type: 'choice', difficulty: 'hard',
    text: tex`No alto-forno, o minério de ferro reage segundo $\ce{Fe2O3 + 3CO -> 2Fe + 3CO2}$. Partindo de 320 g de $\ce{Fe2O3}$, com rendimento de 75%, qual massa de ferro se obtém, em gramas? Dados: $\ce{Fe2O3}$ = 160 g/mol; Fe = 56 g/mol.`,
    options: ['84', '112', '168', '224', '240'],
    correct: '168',
    explanation: tex`$$\frac{320}{160} = 2 \text{ mol de } \ce{Fe2O3} \quad\Rightarrow\quad 4 \text{ mol de Fe} = 4 \times 56 = 224 \text{ g}$$
Esse seria o rendimento de 100%. Com 75%: $224 \times 0{,}75 = 168$ g.` },
];

const withTopic = (topic, list) => list.map((question) => ({ weight: 1, area: 'CN', ...question, topic }));

export default {
  id: 'quimica-1serie',
  title: 'Química · 1ª série',
  description: 'Átomo, tabela periódica, ligações e estequiometria, com gabarito e resolução.',
  questions: [...withTopic(ATOMO, atom), ...withTopic(TABELA, periodic), ...withTopic(LIGACOES, bonds), ...withTopic(ESTEQ, stoichiometry)],
};
