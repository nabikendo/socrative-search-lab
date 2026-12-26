// Questões prontas de Química (2ª série do ensino médio): soluções, termoquímica, cinética, equilíbrio e eletroquímica.
// Todas foram escritas para o Atlas. Os dados numéricos são de situações inventadas para a sala de aula,
// salvo constantes de uso comum (potenciais padrão, massas molares, Kw), dadas no próprio enunciado.
// Fórmulas, tabelas e gráficos usam o formato de shared/rich-text.js.
// O `id` é fixo: é por ele que o Atlas sabe quais questões já estão no Banco. Não troque o id de uma questão publicada.
// test/question-packs.test.js refaz as contas de cada questão a partir do enunciado e confere o balanceamento das equações.

const tex = String.raw; // barras do LaTeX sem precisar dobrar

const CINETICA = 'Cinética química';
const EQUILIBRIO = 'Equilíbrio químico';
const ELETRO = 'Eletroquímica';
const SOLUCOES = 'Soluções';
const TERMO = 'Termoquímica';

const kinetics = [
  { id: 'qui2-cin-01', type: 'choice', difficulty: 'easy',
    text: tex`Um grupo colocou comprimidos efervescentes iguais, de mesma massa, em quatro copos com o mesmo volume de água:
| Copo | Temperatura da água | Comprimido |
| 1 | 10 °C | inteiro |
| 2 | 10 °C | triturado |
| 3 | 50 °C | inteiro |
| 4 | 50 °C | triturado |
Em qual copo a efervescência termina primeiro?`,
    options: ['Copo 1', 'Copo 2', 'Copo 3', 'Copo 4', 'Nos quatro ao mesmo tempo, pois a massa é igual'],
    correct: 'Copo 4',
    explanation: 'Dois fatores aceleram a reação: a temperatura maior (colisões mais frequentes e mais energéticas) e o comprimido triturado (maior superfície de contato). Só o copo 4 reúne os dois.' },

  { id: 'qui2-cin-02', type: 'choice', difficulty: 'easy',
    text: tex`A água oxigenada se decompõe segundo a equação $\ce{2H2O2 -> 2H2O + O2}$. O gráfico mostra a concentração de $\ce{H2O2}$ ao longo do tempo.
[gráfico de linhas: Concentração de $\ce{H2O2}$ (mol/L)]
0 min: 1,00
10 min: 0,50
20 min: 0,25
[/gráfico]
Qual é a velocidade média de consumo da água oxigenada entre 0 e 10 min, em mol/(L·min)?`,
    options: ['0,005', '0,025', '0,050', '0,100', '0,500'],
    correct: '0,050',
    explanation: tex`$$v_m = \frac{|\Delta[\ce{H2O2}]|}{\Delta t} = \frac{1{,}00 - 0{,}50}{10} = 0{,}050$$
A velocidade média de consumo é 0,050 mol/(L·min).` },

  { id: 'qui2-cin-03', type: 'choice', difficulty: 'easy',
    text: tex`Raspas de magnésio reagem com ácido clorídrico: $\ce{Mg + 2HCl -> MgCl2 + H2}$. O gráfico mostra o volume total de gás recolhido.
[gráfico de linhas: Volume de $\ce{H2}$ (mL)]
0 min: 0
1 min: 50
2 min: 75
3 min: 90
4 min: 100
5 min: 100
[/gráfico]
Em qual intervalo a reação foi mais rápida e por quê?`,
    options: [
      'Entre 0 e 1 min, porque a concentração de ácido era a maior.',
      'Entre 1 e 2 min, porque o magnésio ainda estava se aquecendo.',
      'Entre 3 e 4 min, porque já havia mais gás no recipiente.',
      'Entre 4 e 5 min, porque o volume de gás era o maior.',
      'Em nenhum, porque a velocidade foi a mesma o tempo todo.'],
    correct: 'Entre 0 e 1 min, porque a concentração de ácido era a maior.',
    explanation: 'No primeiro minuto formaram-se 50 mL de gás; nos seguintes, 25, 15, 10 e 0 mL. A velocidade cai porque os reagentes são consumidos e as colisões ficam menos frequentes. Entre 4 e 5 min o volume não muda: a reação acabou.' },

  { id: 'qui2-cin-04', type: 'choice', difficulty: 'easy',
    text: tex`Um pedaço de batata crua faz a água oxigenada borbulhar rapidamente, porque contém a enzima catalase. Sobre o papel da catalase na reação $\ce{2H2O2 -> 2H2O + O2}$, é correto afirmar que ela`,
    options: [
      'é consumida e aparece como reagente na equação.',
      'aumenta a quantidade total de gás oxigênio que pode se formar.',
      'oferece um caminho de reação com menor energia de ativação.',
      'aumenta a energia de ativação da reação.',
      'aquece a mistura até a água oxigenada ferver.'],
    correct: 'oferece um caminho de reação com menor energia de ativação.',
    explanation: tex`A catalase é um catalisador biológico: abre um caminho com energia de ativação menor e não é consumida. A quantidade final de $\ce{O2}$ depende só da quantidade de $\ce{H2O2}$; o que muda é o tempo para chegar lá.` },

  { id: 'qui2-cin-05', type: 'choice', difficulty: 'medium',
    text: tex`Na síntese da amônia, $\ce{N2 + 3H2 -> 2NH3}$, um reator produz amônia à velocidade média de 6 mol/min. No mesmo intervalo, qual é a velocidade média de consumo do gás hidrogênio, em mol/min?`,
    options: ['3', '4', '6', '9', '18'],
    correct: '9',
    explanation: tex`A proporção entre $\ce{H2}$ e $\ce{NH3}$ é de 3 para 2:
$$v(\ce{H2}) = 6 \times \frac{3}{2} = 9$$
São consumidos 9 mol de $\ce{H2}$ por minuto.` },

  { id: 'qui2-cin-06', type: 'choice', difficulty: 'medium',
    text: tex`O etanol queima segundo a equação NÃO BALANCEADA $\ce{C2H6O + O2 -> CO2 + H2O}$. Em um aquecedor, 36 mol de etanol são consumidos em 2 horas. Depois de balancear a equação, calcule a velocidade média de formação do gás carbônico, em mol/min.`,
    options: ['0,30', '0,60', '0,90', '36', '72'],
    correct: '0,60',
    explanation: tex`Equação balanceada: $\ce{C2H6O + 3O2 -> 2CO2 + 3H2O}$.
Cada mol de etanol forma 2 mol de $\ce{CO2}$, então 36 mol formam 72 mol. Como 2 h = 120 min:
$$v_m = \frac{72}{120} = 0{,}60$$
A resposta 0,30 é a velocidade de consumo do etanol.` },

  { id: 'qui2-cin-07', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra a energia do sistema em três momentos de uma reação: reagentes, complexo ativado e produtos.
[gráfico de linhas: Energia (kJ)]
Reagentes: 50
Complexo: 200
Produtos: 100
[/gráfico]
Quais são a energia de ativação da reação direta e a variação de entalpia ($\Delta H$), nessa ordem?`,
    options: ['200 kJ e +50 kJ', '150 kJ e +50 kJ', '150 kJ e −50 kJ', '100 kJ e +50 kJ', '100 kJ e −50 kJ'],
    correct: '150 kJ e +50 kJ',
    explanation: tex`$$E_a = 200 - 50 = 150 \qquad \Delta H = 100 - 50 = +50$$
A energia de ativação vai dos reagentes ao topo da curva: 150 kJ. Os produtos têm 50 kJ a mais que os reagentes, então a reação é endotérmica. (100 kJ é a energia de ativação da reação inversa.)` },

  { id: 'qui2-cin-08', type: 'choice', difficulty: 'medium',
    text: tex`A decomposição da água oxigenada pode seguir três caminhos. O gráfico traz valores aproximados da energia de ativação de cada um.
[gráfico de barras: Energia de ativação (kJ/mol)]
Sem catalisador: 75
Com iodeto: 56
Com catalase: 23
[/gráfico]
Na mesma temperatura e com as mesmas concentrações, espera-se que a reação seja mais rápida`,
    options: [
      'sem catalisador, porque a energia disponível é maior.',
      'com iodeto, porque o valor intermediário equilibra as colisões.',
      'com catalase, porque mais colisões têm energia suficiente para reagir.',
      'com catalase, porque ela torna a reação mais exotérmica.',
      'igualmente rápida nos três casos, porque os reagentes são os mesmos.'],
    correct: 'com catalase, porque mais colisões têm energia suficiente para reagir.',
    explanation: tex`Quanto menor a energia de ativação, maior a fração de colisões com energia para reagir. A catalase tem o menor valor (23 kJ/mol). O catalisador não muda o $\Delta H$: reagentes e produtos são os mesmos.` },

  { id: 'qui2-cin-09', type: 'choice', difficulty: 'medium',
    text: tex`Uma turma mediu quanto tempo um alimento leva para estragar em cada temperatura (dados de uma atividade escolar).
[gráfico de barras: Tempo até estragar (horas)]
30 °C: 8
20 °C: 16
10 °C: 32
[/gráfico]
Se essa regularidade continuar, em quanto tempo o alimento estraga a 0 °C?`,
    options: ['36 horas', '40 horas', '48 horas', '64 horas', '128 horas'],
    correct: '64 horas',
    explanation: tex`A cada 10 °C a menos, o tempo dobra: 8, 16, 32 e, a 0 °C, $32 \times 2 = 64$ horas. O frio diminui a frequência e a energia das colisões, e as reações que estragam o alimento ficam mais lentas.` },

  { id: 'qui2-cin-10', type: 'multi', difficulty: 'medium',
    text: tex`O zinco reage com ácido clorídrico: $\ce{Zn + 2HCl -> ZnCl2 + H2}$. Marque TODAS as mudanças que aumentam a rapidez dessa reação.`,
    options: [
      'Trocar a placa de zinco por zinco em pó de mesma massa',
      'Aquecer a solução de ácido',
      'Usar uma solução de ácido mais concentrada',
      'Acrescentar água destilada ao ácido',
      'Colocar o frasco em um banho de gelo'],
    correct: ['Trocar a placa de zinco por zinco em pó de mesma massa', 'Aquecer a solução de ácido', 'Usar uma solução de ácido mais concentrada'],
    explanation: 'Pó tem maior superfície de contato; aquecer aumenta a frequência e a energia das colisões; mais ácido por litro aumenta a frequência das colisões. Diluir o ácido e resfriar o frasco têm o efeito contrário.' },

  { id: 'qui2-cin-11', type: 'choice', difficulty: 'medium',
    text: tex`Uma reação hipotética entre as substâncias A e B segue a lei de velocidade $v = k\,[A]^2\,[B]$. Se a concentração de A dobrar e a de B cair pela metade, na mesma temperatura, a velocidade`,
    options: ['não muda.', 'cai pela metade.', 'dobra.', 'quadruplica.', 'fica oito vezes maior.'],
    correct: 'dobra.',
    explanation: tex`$$\frac{v'}{v} = 2^2 \times \frac{1}{2} = 2$$
Dobrar [A] multiplica a velocidade por 4; reduzir [B] pela metade divide por 2. O resultado é o dobro.` },

  { id: 'qui2-cin-12', type: 'choice', difficulty: 'hard',
    text: tex`A tabela traz a velocidade inicial da reação $\ce{2NO + Cl2 -> 2NOCl}$ em três testes, na mesma temperatura. As concentrações estão em mol/L e a velocidade, em mol/(L·s).
| Teste | [NO] | [Cl₂] | Velocidade |
| 1 | 0,10 | 0,10 | 0,020 |
| 2 | 0,20 | 0,10 | 0,080 |
| 3 | 0,10 | 0,20 | 0,040 |
Qual é a lei de velocidade dessa reação?`,
    options: [tex`$v = k\,[\ce{NO}]$`, tex`$v = k\,[\ce{NO}]\,[\ce{Cl2}]$`, tex`$v = k\,[\ce{NO}]\,[\ce{Cl2}]^2$`, tex`$v = k\,[\ce{NO}]^2$`, tex`$v = k\,[\ce{NO}]^2\,[\ce{Cl2}]$`],
    correct: tex`$v = k\,[\ce{NO}]^2\,[\ce{Cl2}]$`,
    explanation: tex`Do teste 1 para o 2, [NO] dobra e a velocidade fica 4 vezes maior ($2^2$): ordem 2 em NO.
Do 1 para o 3, a concentração de $\ce{Cl2}$ dobra e a velocidade dobra ($2^1$): ordem 1 em $\ce{Cl2}$.
Logo, $v = k\,[\ce{NO}]^2\,[\ce{Cl2}]$.` },

  { id: 'qui2-cin-13', type: 'numeric', difficulty: 'hard', correct: 0.01, tolerance: 0.0005,
    text: tex`Um pedaço de mármore reage com excesso de ácido em um frasco aberto sobre uma balança: $\ce{CaCO3 + 2HCl -> CaCl2 + H2O + CO2}$. A massa diminui porque o $\ce{CO2}$ escapa.
| Tempo (min) | Massa do conjunto (g) |
| 0 | 250,0 |
| 1 | 249,0 |
| 2 | 248,4 |
| 5 | 247,8 |
| 6 | 247,8 |
Calcule a velocidade média de formação do $\ce{CO2}$ entre 0 e 5 min, em mol/min. Dado: massa molar do $\ce{CO2}$ = 44 g/mol.`,
    explanation: tex`Massa de $\ce{CO2}$ que saiu: 250,0 − 247,8 = 2,2 g.
$$n = \frac{2{,}2}{44} = 0{,}05 \qquad v_m = \frac{0{,}05}{5} = 0{,}01$$
A velocidade média é 0,01 mol/min.` },

  { id: 'qui2-cin-14', type: 'text', difficulty: 'medium', weight: 2,
    text: tex`Para acender uma churrasqueira, é comum começar com lascas finas de madeira e abanar as brasas, em vez de usar uma tora inteira sem ventilação. Explique, com a teoria das colisões, por que CADA UMA dessas duas atitudes deixa a combustão mais rápida.`,
    explanation: 'Resposta esperada: as lascas têm maior superfície de contato com o ar, então ocorrem mais colisões por segundo entre o oxigênio e a madeira. Abanar renova o ar e repõe o oxigênio junto às brasas, o que aumenta a concentração desse reagente e a frequência das colisões.',
    rubric: [
      { label: 'Completa', description: 'Explica as lascas (superfície de contato) e o ato de abanar (mais oxigênio), relacionando os dois à frequência das colisões.', score: 2 },
      { label: 'Parcial', description: 'Explica corretamente só uma das atitudes, ou cita os dois fatores sem relacionar às colisões.', score: 1 },
      { label: 'Não atende', description: 'Não identifica os fatores ou os explica de forma incorreta.', score: 0 }] },
];

const equilibrium = [
  { id: 'qui2-eql-01', type: 'choice', difficulty: 'easy',
    text: tex`Um frasco fechado contém apenas $\ce{N2O4}$, que se transforma em $\ce{NO2}$: $\ce{N2O4(g) <=> 2NO2(g)}$. O gráfico mostra a concentração de $\ce{NO2}$.
[gráfico de linhas: Concentração de $\ce{NO2}$ (mol/L)]
0 s: 0
20 s: 0,50
40 s: 0,75
60 s: 1,00
80 s: 1,00
100 s: 1,00
[/gráfico]
O que acontece a partir de 60 s?`,
    options: [
      'As duas reações param, porque os reagentes acabaram.',
      'As duas reações continuam, com velocidades iguais.',
      'Só a reação direta continua acontecendo.',
      'Só a reação inversa continua acontecendo.',
      'A concentração dos dois gases passa a ser obrigatoriamente igual.'],
    correct: 'As duas reações continuam, com velocidades iguais.',
    explanation: tex`A concentração de $\ce{NO2}$ fica constante porque ele se forma e se consome com a mesma velocidade: é um equilíbrio dinâmico. Concentrações constantes não quer dizer concentrações iguais.` },

  { id: 'qui2-eql-02', type: 'choice', difficulty: 'easy',
    text: tex`Qual é a expressão da constante de equilíbrio $K_c$ para a síntese da amônia, $\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$?`,
    options: [
      tex`$\dfrac{[\ce{NH3}]}{[\ce{N2}]\,[\ce{H2}]}$`,
      tex`$\dfrac{2[\ce{NH3}]}{[\ce{N2}]\cdot 3[\ce{H2}]}$`,
      tex`$\dfrac{[\ce{N2}]\,[\ce{H2}]^3}{[\ce{NH3}]^2}$`,
      tex`$\dfrac{[\ce{NH3}]^2}{[\ce{N2}]\,[\ce{H2}]^3}$`,
      tex`$\dfrac{[\ce{NH3}]^2}{[\ce{N2}] + [\ce{H2}]^3}$`],
    correct: tex`$\dfrac{[\ce{NH3}]^2}{[\ce{N2}]\,[\ce{H2}]^3}$`,
    explanation: 'Produtos no numerador e reagentes no denominador, multiplicados entre si, cada concentração elevada ao seu coeficiente na equação balanceada (2 para a amônia, 1 para o nitrogênio e 3 para o hidrogênio).' },

  { id: 'qui2-eql-03', type: 'choice', difficulty: 'medium',
    text: tex`Em um recipiente fechado, a certa temperatura, o equilíbrio $\ce{H2(g) + I2(g) <=> 2HI(g)}$ apresenta as concentrações da tabela.
| Substância | Concentração (mol/L) |
| $\ce{H2}$ | 0,10 |
| $\ce{I2}$ | 0,10 |
| $\ce{HI}$ | 0,70 |
Qual é o valor de $K_c$?`,
    options: ['0,02', '7', '14', '49', '70'],
    correct: '49',
    explanation: tex`$$K_c = \frac{[\ce{HI}]^2}{[\ce{H2}]\,[\ce{I2}]} = \frac{(0{,}70)^2}{0{,}10 \times 0{,}10} = \frac{0{,}49}{0{,}010} = 49$$
Quem esquece de elevar ao quadrado encontra 70.` },

  { id: 'qui2-eql-04', type: 'numeric', difficulty: 'hard', correct: 0.25, tolerance: 0.005,
    text: tex`Em um recipiente de 1,0 L foram colocados 1,50 mol de $\ce{PCl5}$. No equilíbrio $\ce{PCl5(g) <=> PCl3(g) + Cl2(g)}$, 0,50 mol de $\ce{PCl5}$ havia reagido.
| | $\ce{PCl5}$ | $\ce{PCl3}$ | $\ce{Cl2}$ |
| Início (mol/L) | 1,50 | 0 | 0 |
| Reage ou forma (mol/L) | 0,50 | ? | ? |
| Equilíbrio (mol/L) | ? | ? | ? |
Complete a tabela no rascunho e calcule o valor de $K_c$.`,
    explanation: tex`A proporção é de 1 para 1 para 1: formam-se 0,50 mol/L de $\ce{PCl3}$ e 0,50 mol/L de $\ce{Cl2}$, e sobram 1,50 − 0,50 = 1,00 mol/L de $\ce{PCl5}$.
$$K_c = \frac{0{,}50 \times 0{,}50}{1{,}00} = 0{,}25$$` },

  { id: 'qui2-eql-05', type: 'choice', difficulty: 'medium',
    text: tex`A síntese da amônia libera calor: $\ce{N2(g) + 3H2(g) <=> 2NH3(g)}$, com $\Delta H < 0$. O gráfico traz valores aproximados do rendimento em amônia, sempre à mesma pressão.
[gráfico de barras: Rendimento em amônia (%)]
400 °C: 36
500 °C: 18
600 °C: 8
[/gráfico]
Por que o rendimento cai quando a temperatura sobe?`,
    options: [
      'O aquecimento desloca o equilíbrio no sentido endotérmico, que consome amônia.',
      'O aquecimento desloca o equilíbrio no sentido exotérmico, que consome amônia.',
      'O aquecimento diminui a velocidade das duas reações.',
      'O aquecimento aumenta o valor da constante de equilíbrio.',
      'O aquecimento desativa a reação direta, mas não a inversa.'],
    correct: 'O aquecimento desloca o equilíbrio no sentido endotérmico, que consome amônia.',
    explanation: tex`Pelo princípio de Le Chatelier, aquecer favorece o sentido que absorve calor. Como a formação de $\ce{NH3}$ é exotérmica, o sentido endotérmico é o inverso, que consome amônia. As duas velocidades aumentam, e o valor de $K_c$ diminui.` },

  { id: 'qui2-eql-06', type: 'multi', difficulty: 'medium',
    text: tex`Uma etapa da produção do ácido sulfúrico é $\ce{2SO2(g) + O2(g) <=> 2SO3(g)}$, com $\Delta H < 0$. Marque TODAS as mudanças que deslocam esse equilíbrio para a direita.`,
    options: [
      'Acrescentar gás oxigênio',
      'Diminuir o volume do recipiente, aumentando a pressão',
      tex`Retirar $\ce{SO3}$ à medida que ele se forma`,
      'Aumentar a temperatura',
      'Acrescentar um catalisador'],
    correct: ['Acrescentar gás oxigênio', 'Diminuir o volume do recipiente, aumentando a pressão', tex`Retirar $\ce{SO3}$ à medida que ele se forma`],
    explanation: tex`Mais $\ce{O2}$ e menos $\ce{SO3}$ deslocam para a direita. Aumentar a pressão favorece o lado com menos mols de gás (3 mol à esquerda, 2 mol à direita). Aquecer favorece o sentido endotérmico, para a esquerda. O catalisador só faz o equilíbrio chegar mais rápido, sem deslocá-lo.` },

  { id: 'qui2-eql-07', type: 'choice', difficulty: 'easy',
    text: tex`A tabela mostra a concentração de íons $\ce{H+}$ em alguns líquidos, a 25 °C (valores aproximados).
| Líquido | Concentração de $\ce{H+}$ (mol/L) |
| Suco de limão | $10^{-2}$ |
| Café | $10^{-5}$ |
| Água pura | $10^{-7}$ |
| Água com sabão | $10^{-10}$ |
| Água sanitária | $10^{-12}$ |
Quais desses líquidos são básicos?`,
    options: [
      'Apenas o suco de limão',
      'Suco de limão e café',
      'Apenas a água pura',
      'Apenas a água sanitária',
      'Água com sabão e água sanitária'],
    correct: 'Água com sabão e água sanitária',
    explanation: tex`Como $\mathrm{pH} = -\log[\ce{H+}]$, os valores de pH são 2, 5, 7, 10 e 12. A 25 °C, são básicos os líquidos com pH maior que 7: a água com sabão (10) e a água sanitária (12).` },

  { id: 'qui2-eql-08', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra o pH de três líquidos, a 25 °C (valores aproximados).
[gráfico de barras: pH a 25 °C]
Vinagre: 3
Café: 5
Leite de magnésia: 10
[/gráfico]
A concentração de íons $\ce{H+}$ no vinagre é quantas vezes a do café?`,
    options: ['2 vezes', '10 vezes', '20 vezes', '100 vezes', '1.000 vezes'],
    correct: '100 vezes',
    explanation: tex`$$\frac{[\ce{H+}]_{\text{vinagre}}}{[\ce{H+}]_{\text{café}}} = \frac{10^{-3}}{10^{-5}} = 10^{2} = 100$$
A escala de pH é logarítmica: cada unidade a menos multiplica a concentração de $\ce{H+}$ por 10.` },

  { id: 'qui2-eql-09', type: 'choice', difficulty: 'medium',
    text: tex`Uma solução de limpeza contém hidróxido de sódio, base forte, na concentração de 0,010 mol/L: $\ce{NaOH -> Na+ + OH-}$. Qual é o pH dessa solução a 25 °C? Dado: pH + pOH = 14.`,
    options: ['2', '7', '10', '12', '13'],
    correct: '12',
    explanation: tex`A base se dissocia totalmente: $[\ce{OH-}] = 0{,}010 = 10^{-2}$ mol/L, então pOH = 2.
$$\mathrm{pH} = 14 - 2 = 12$$
O valor 2 é o pOH, não o pH.` },

  { id: 'qui2-eql-10', type: 'numeric', difficulty: 'hard', correct: 3, tolerance: 0.05,
    text: tex`Um técnico retirou 10 mL de uma solução de ácido clorídrico 0,10 mol/L e completou o volume com água até 1.000 mL. O $\ce{HCl}$ é um ácido forte: $\ce{HCl -> H+ + Cl-}$. Qual é o pH da solução diluída?`,
    explanation: tex`$$C_2 = \frac{C_1 V_1}{V_2} = \frac{0{,}10 \times 10}{1000} = 0{,}0010 = 10^{-3}$$
O ácido se ioniza totalmente, então $[\ce{H+}] = 10^{-3}$ mol/L e o pH é 3. Diluir 100 vezes aumentou o pH de 1 para 3.` },

  { id: 'qui2-eql-11', type: 'choice', difficulty: 'medium',
    text: tex`Uma amostra de água foi testada com três indicadores.
| Indicador | Mudança de cor | Cor na amostra |
| Alaranjado de metila | vermelho até pH 3,1; amarelo a partir de 4,4 | amarelo |
| Azul de bromotimol | amarelo até pH 6,0; azul a partir de 7,6 | azul |
| Fenolftaleína | incolor até pH 8,2; rosa a partir de 10,0 | incolor |
Qual destes valores pode ser o pH da amostra?`,
    options: ['3,5', '5,0', '6,8', '8,0', '11,0'],
    correct: '8,0',
    explanation: 'Alaranjado de metila amarelo: pH de 4,4 para cima. Azul de bromotimol azul: pH de 7,6 para cima. Fenolftaleína incolor: pH de 8,2 para baixo. Só 8,0 fica entre 7,6 e 8,2.' },

  { id: 'qui2-eql-12', type: 'choice', difficulty: 'medium',
    text: tex`Um agricultor quer corrigir a acidez da água de um tanque dissolvendo nela um sal que deixe o meio BÁSICO. Qual destes sais ele deve escolher?`,
    options: [tex`$\ce{NaCl}$`, tex`$\ce{KNO3}$`, tex`$\ce{NH4Cl}$`, tex`$\ce{Na2CO3}$`, tex`$\ce{NaNO3}$`],
    correct: tex`$\ce{Na2CO3}$`,
    explanation: tex`O carbonato vem de um ácido fraco e sofre hidrólise, formando íons $\ce{OH-}$:
$$\ce{CO3^2- + H2O <=> HCO3- + OH-}$$
$\ce{NaCl}$, $\ce{KNO3}$ e $\ce{NaNO3}$ vêm de ácido forte e base forte (meio neutro). $\ce{NH4Cl}$ vem de base fraca e ácido forte (meio ácido).` },

  { id: 'qui2-eql-13', type: 'choice', difficulty: 'hard',
    text: tex`O pH do sangue é mantido próximo de 7,4 por um sistema-tampão que envolve os equilíbrios $\ce{CO2 + H2O <=> H2CO3}$ e $\ce{H2CO3 <=> H+ + HCO3-}$. Em uma crise de ansiedade, a pessoa respira rápido demais e elimina muito $\ce{CO2}$. O que tende a acontecer com o sangue?`,
    options: [
      tex`Os equilíbrios se deslocam para a direita, e o pH diminui.`,
      tex`Os equilíbrios se deslocam para a direita, e o pH aumenta.`,
      tex`Os equilíbrios se deslocam para a esquerda, e o pH diminui.`,
      tex`Os equilíbrios se deslocam para a esquerda, e o pH aumenta.`,
      tex`Nada muda, porque um tampão impede qualquer variação de pH.`],
    correct: tex`Os equilíbrios se deslocam para a esquerda, e o pH aumenta.`,
    explanation: tex`Com menos $\ce{CO2}$, os equilíbrios se deslocam para a esquerda para repô-lo. Isso consome $\ce{H+}$, e o pH sobe um pouco. O tampão reduz as variações de pH, mas não as impede por completo.` },

  { id: 'qui2-eql-14', type: 'text', difficulty: 'hard', weight: 2,
    text: tex`O "galinho do tempo" é um enfeite coberto com um sal de cobalto que muda de cor conforme a umidade do ar. De forma simplificada:
$$\ce{[CoCl4]^2- + 6H2O <=> [Co(H2O)6]^2+ + 4Cl-}$$
O íon $\ce{[CoCl4]^2-}$ é azul, e o íon $\ce{[Co(H2O)6]^2+}$ é rosa.
De que cor o enfeite tende a ficar em um dia muito úmido? Justifique com o princípio de Le Chatelier.`,
    explanation: 'Resposta esperada: rosa. Em um dia úmido há mais água, que é reagente da reação direta. O equilíbrio se desloca para a direita, consumindo parte dessa água, e aumenta a quantidade do íon rosa.',
    rubric: [
      { label: 'Completa', description: 'Responde rosa e justifica: mais água desloca o equilíbrio para a direita, formando o íon rosa.', score: 2 },
      { label: 'Parcial', description: 'Responde rosa sem justificar pelo deslocamento, ou explica o deslocamento, mas erra a cor.', score: 1 },
      { label: 'Não atende', description: 'Cor e justificativa incorretas.', score: 0 }] },
];

const electrochemistry = [
  { id: 'qui2-ele-01', type: 'choice', difficulty: 'easy',
    text: tex`O permanganato de potássio, $\ce{KMnO4}$, é usado como antisséptico e em análises químicas. Qual é o número de oxidação (NOX) do manganês nesse composto? Dados: NOX do K = +1; NOX do O = −2.`,
    options: ['+2', '+4', '+5', '+6', '+7'],
    correct: '+7',
    explanation: tex`A soma dos NOX em uma substância neutra é zero:
$$(+1) + x + 4 \times (-2) = 0 \quad\Rightarrow\quad x = +7$$` },

  { id: 'qui2-ele-02', type: 'choice', difficulty: 'easy',
    text: tex`Uma placa de zinco mergulhada em solução de sulfato de cobre(II) fica coberta por um depósito avermelhado: $\ce{Zn(s) + Cu^2+(aq) -> Zn^2+(aq) + Cu(s)}$. Nessa reação,`,
    options: [
      tex`o $\ce{Zn}$ sofre oxidação e é o agente redutor.`,
      tex`o $\ce{Zn}$ sofre redução e é o agente oxidante.`,
      tex`o $\ce{Cu^2+}$ sofre oxidação e é o agente redutor.`,
      tex`o $\ce{Cu^2+}$ sofre redução e é o agente redutor.`,
      tex`não há transferência de elétrons.`],
    correct: tex`o $\ce{Zn}$ sofre oxidação e é o agente redutor.`,
    explanation: tex`O NOX do zinco vai de 0 a +2: ele perde 2 elétrons (oxidação) e provoca a redução do cobre, por isso é o agente redutor. O $\ce{Cu^2+}$ recebe os elétrons (de +2 a 0) e é o agente oxidante.` },

  { id: 'qui2-ele-03', type: 'choice', difficulty: 'easy',
    text: tex`Na pilha de Daniell, o zinco se oxida e os íons cobre(II) se reduzem. Pelo fio externo, os elétrons vão`,
    options: [
      'do cobre (ânodo) para o zinco (cátodo).',
      'do cobre (cátodo) para o zinco (ânodo).',
      'do zinco (ânodo) para o cobre (cátodo).',
      'do zinco (cátodo) para o cobre (ânodo).',
      'da ponte salina para os dois eletrodos.'],
    correct: 'do zinco (ânodo) para o cobre (cátodo).',
    explanation: tex`A oxidação ocorre no ânodo: $\ce{Zn -> Zn^2+ + 2e-}$. A redução ocorre no cátodo: $\ce{Cu^2+ + 2e- -> Cu}$. Os elétrons liberados no zinco seguem pelo fio até o cobre. Pela ponte salina passam íons, não elétrons.` },

  { id: 'qui2-ele-04', type: 'choice', difficulty: 'medium',
    text: tex`Use os potenciais padrão de redução da tabela para calcular a diferença de potencial (ddp) da pilha de Daniell, formada por zinco e cobre.
| Semirreação | $E^\circ$ (V) |
| $\ce{Cu^2+ + 2e- -> Cu}$ | +0,34 |
| $\ce{Zn^2+ + 2e- -> Zn}$ | −0,76 |
O valor da ddp, em volts, é`,
    options: ['0,34', '0,42', '0,76', '1,10', '1,44'],
    correct: '1,10',
    explanation: tex`$$\Delta E^\circ = E^\circ_{\text{cátodo}} - E^\circ_{\text{ânodo}} = 0{,}34 - (-0{,}76) = +1{,}10$$
O cobre tem o maior potencial de redução, então é o cátodo. Quem se esquece do sinal do zinco encontra 0,42.` },

  { id: 'qui2-ele-05', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico compara o potencial padrão de redução de alguns íons metálicos.
[gráfico de barras: Potencial padrão de redução (V)]
$\ce{Ag+}$: 0,80
$\ce{Cu^2+}$: 0,34
$\ce{Fe^2+}$: -0,44
$\ce{Zn^2+}$: -0,76
[/gráfico]
Qual par de metais forma a pilha com a maior diferença de potencial, e qual é esse valor?`,
    options: ['Zinco e ferro, 0,32 V', 'Prata e cobre, 0,46 V', 'Zinco e cobre, 1,10 V', 'Prata e ferro, 1,24 V', 'Prata e zinco, 1,56 V'],
    correct: 'Prata e zinco, 1,56 V',
    explanation: tex`A maior ddp vem dos dois extremos do gráfico:
$$\Delta E^\circ = 0{,}80 - (-0{,}76) = 1{,}56$$
A prata é o cátodo (maior potencial de redução) e o zinco é o ânodo.` },

  { id: 'qui2-ele-06', type: 'numeric', difficulty: 'medium', correct: 0.78, tolerance: 0.01,
    text: tex`Uma pilha é montada com um eletrodo de ferro e um de cobre, cada um em solução dos seus íons, em condições padrão.
$$\ce{Fe^2+ + 2e- -> Fe} \qquad E^\circ = -0{,}44\ \text{V}$$
$$\ce{Cu^2+ + 2e- -> Cu} \qquad E^\circ = +0{,}34\ \text{V}$$
Calcule a ddp dessa pilha, em volts.`,
    explanation: tex`O cobre tem o maior potencial de redução: é o cátodo. O ferro é o ânodo.
$$\Delta E^\circ = 0{,}34 - (-0{,}44) = 0{,}78$$
Reação global: $\ce{Fe + Cu^2+ -> Fe^2+ + Cu}$.` },

  { id: 'qui2-ele-07', type: 'choice', difficulty: 'hard',
    text: tex`Um laboratório precisa guardar uma solução de sulfato de cobre(II), que contém íons $\ce{Cu^2+}$, em um recipiente metálico que não reaja com ela. Considere:
| Semirreação | $E^\circ$ (V) |
| $\ce{Ag+ + e- -> Ag}$ | +0,80 |
| $\ce{Cu^2+ + 2e- -> Cu}$ | +0,34 |
| $\ce{Ni^2+ + 2e- -> Ni}$ | −0,25 |
| $\ce{Fe^2+ + 2e- -> Fe}$ | −0,44 |
| $\ce{Zn^2+ + 2e- -> Zn}$ | −0,76 |
| $\ce{Al^3+ + 3e- -> Al}$ | −1,66 |
O recipiente deve ser feito de`,
    options: ['alumínio.', 'ferro.', 'níquel.', 'prata.', 'zinco.'],
    correct: 'prata.',
    explanation: tex`Reage com o $\ce{Cu^2+}$ todo metal com potencial de redução menor que +0,34 V, porque a ddp fica positiva e o metal se oxida: níquel, ferro, zinco e alumínio. Com a prata, $\Delta E^\circ = 0{,}34 - 0{,}80 = -0{,}46$ V: a reação não é espontânea, e o recipiente não é corroído.` },

  { id: 'qui2-ele-08', type: 'choice', difficulty: 'medium',
    text: tex`Para proteger da ferrugem o casco de ferro de um barco, prende-se a ele um pedaço de outro metal, que se oxida no lugar do ferro (metal de sacrifício). Considere os potenciais padrão de redução:
| Íon | $E^\circ$ (V) |
| $\ce{Ag+}$ | +0,80 |
| $\ce{Cu^2+}$ | +0,34 |
| $\ce{Sn^2+}$ | −0,14 |
| $\ce{Fe^2+}$ | −0,44 |
| $\ce{Mg^2+}$ | −2,37 |
Qual metal deve ser escolhido?`,
    options: ['Prata', 'Cobre', 'Estanho', 'Magnésio', 'Qualquer um deles, desde que cubra todo o casco'],
    correct: 'Magnésio',
    explanation: tex`O metal de sacrifício precisa se oxidar mais facilmente que o ferro, ou seja, ter potencial de redução menor que −0,44 V. Só o magnésio (−2,37 V) atende: $\ce{Mg -> Mg^2+ + 2e-}$. Prata, cobre e estanho acelerariam a corrosão do ferro.` },

  { id: 'qui2-ele-09', type: 'choice', difficulty: 'easy',
    text: tex`Uma escola quer organizar o descarte de pilhas e baterias usadas. Qual é a atitude mais adequada?`,
    options: [
      'Enterrar as pilhas no jardim, longe da horta.',
      'Queimar as pilhas para reduzir o volume do lixo.',
      'Jogar as pilhas no lixo comum, bem embrulhadas.',
      'Abrir as pilhas para separar os metais em sala de aula.',
      'Juntar as pilhas em um coletor e entregá-las a um ponto de coleta para reciclagem.'],
    correct: 'Juntar as pilhas em um coletor e entregá-las a um ponto de coleta para reciclagem.',
    explanation: 'Pilhas e baterias podem conter metais e eletrólitos tóxicos ou corrosivos. No lixo comum ou enterradas, podem vazar e contaminar o solo e a água; queimadas ou abertas, expõem as pessoas a gases e substâncias perigosas. A coleta própria permite reciclar os materiais.' },

  { id: 'qui2-ele-10', type: 'choice', difficulty: 'medium',
    text: tex`A bateria de chumbo dos carros funciona, na descarga, segundo a equação $\ce{Pb + PbO2 + 2H2SO4 -> 2PbSO4 + 2H2O}$. Qual substância sofre REDUÇÃO nesse processo?`,
    options: [tex`$\ce{Pb}$`, tex`$\ce{PbO2}$`, tex`$\ce{H2SO4}$`, tex`$\ce{PbSO4}$`, tex`$\ce{H2O}$`],
    correct: tex`$\ce{PbO2}$`,
    explanation: tex`No $\ce{PbO2}$, o NOX do chumbo é +4; no $\ce{PbSO4}$, é +2. O NOX diminui, então o $\ce{PbO2}$ sofre redução (cátodo). O $\ce{Pb}$ metálico vai de 0 a +2 e sofre oxidação (ânodo).` },

  { id: 'qui2-ele-11', type: 'choice', difficulty: 'medium',
    text: tex`Durante o funcionamento de uma pilha, a massa de um dos eletrodos foi medida a cada 2 horas.
[gráfico de linhas: Massa do eletrodo (g)]
0 h: 10,0
2 h: 7,5
4 h: 5,0
[/gráfico]
Esse eletrodo é`,
    options: [
      'o cátodo, onde o metal se deposita.',
      'o cátodo, onde o metal sofre oxidação.',
      'o ânodo, onde o metal sofre redução.',
      'o ânodo, onde o metal sofre oxidação.',
      'a ponte salina, que perde íons para as soluções.'],
    correct: 'o ânodo, onde o metal sofre oxidação.',
    explanation: tex`A massa diminui porque os átomos do metal perdem elétrons e passam para a solução como íons, por exemplo $\ce{Zn -> Zn^2+ + 2e-}$. Perder elétrons é oxidação, e o eletrodo onde ela ocorre é o ânodo. No cátodo, a massa costuma aumentar ou ficar igual.` },

  { id: 'qui2-ele-12', type: 'choice', difficulty: 'hard',
    text: tex`Uma pilha de zinco e cobre, $\ce{Zn + Cu^2+ -> Zn^2+ + Cu}$, funcionou por algumas horas. As placas foram pesadas antes e depois.
| Placa | Massa inicial (g) | Massa final (g) |
| Zinco | 50,0 | 43,5 |
| Cobre | 50,0 | 56,35 |
Quantos mols de elétrons passaram pelo fio? Dados: massas molares do Zn = 65 g/mol e do Cu = 63,5 g/mol.`,
    options: ['0,05 mol', '0,10 mol', '0,20 mol', '0,40 mol', '2,0 mol'],
    correct: '0,20 mol',
    explanation: tex`Zinco consumido: 50,0 − 43,5 = 6,5 g.
$$n(\ce{Zn}) = \frac{6{,}5}{65} = 0{,}10$$
Cada átomo de zinco libera 2 elétrons ($\ce{Zn -> Zn^2+ + 2e-}$), então passaram $2 \times 0{,}10 = 0{,}20$ mol de elétrons. O cobre confirma: 6,35 g ÷ 63,5 g/mol = 0,10 mol, que recebem 0,20 mol de elétrons.` },

  { id: 'qui2-ele-13', type: 'choice', difficulty: 'medium',
    text: tex`A bateria de um celular funciona como pilha durante o uso e passa pelo processo inverso quando é ligada ao carregador. Durante a RECARGA,`,
    options: [
      'ocorre uma reação espontânea, que produz energia elétrica.',
      'a energia elétrica da tomada força uma reação não espontânea.',
      'a bateria recebe elétrons novos para repor os que foram destruídos.',
      'não há reação química, apenas aquecimento.',
      'a oxidação e a redução deixam de acontecer.'],
    correct: 'a energia elétrica da tomada força uma reação não espontânea.',
    explanation: 'Na descarga, a reação espontânea transforma energia química em elétrica. Na recarga, a fonte externa fornece energia elétrica e força a reação inversa, não espontânea, como em uma eletrólise. Continua havendo oxidação e redução, e os elétrons não são destruídos: apenas circulam.' },

  { id: 'qui2-ele-14', type: 'text', difficulty: 'medium', weight: 2,
    text: tex`Um grupo montou uma pilha de Daniell e ligou um voltímetro. Quando a ponte salina foi retirada, o voltímetro caiu a zero; quando ela foi recolocada, voltou a marcar. Explique a função da ponte salina e por que a pilha para de funcionar sem ela.`,
    explanation: tex`Resposta esperada: a ponte salina fecha o circuito e mantém as soluções neutras, deixando passar íons. Sem ela, a solução do ânodo acumularia carga positiva (excesso de $\ce{Zn^2+}$) e a do cátodo, carga negativa (falta de $\ce{Cu^2+}$), o que impede a passagem de elétrons pelo fio.`,
    rubric: [
      { label: 'Completa', description: 'Diz que a ponte permite a passagem de íons e mantém a neutralidade das soluções, e explica que sem ela o acúmulo de cargas interrompe a corrente.', score: 2 },
      { label: 'Parcial', description: 'Cita a passagem de íons ou o fechamento do circuito, sem explicar o acúmulo de cargas.', score: 1 },
      { label: 'Não atende', description: 'Atribui à ponte a passagem de elétrons ou não explica a função.', score: 0 }] },
];

const solutions = [
  { id: 'qui2-sol-01', type: 'choice', difficulty: 'easy',
    text: 'Uma pessoa dissolveu 20 g de sal em água até completar 500 mL de solução. Qual é a concentração de sal, em g/L?',
    options: ['4', '10', '25', '40', '100'],
    correct: '40',
    explanation: tex`500 mL = 0,5 L.
$$C = \frac{20}{0{,}5} = 40$$
Em 1 litro caberia o dobro do sal que há em meio litro.` },

  { id: 'qui2-sol-02', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico mostra a solubilidade aproximada do nitrato de potássio, $\ce{KNO3}$, em 100 g de água.
[gráfico de linhas: Solubilidade (g por 100 g de água)]
20 °C: 32
40 °C: 64
60 °C: 110
[/gráfico]
A 60 °C, 100 g de $\ce{KNO3}$ foram dissolvidos em 100 g de água. Ao esfriar até 40 °C, quantos gramas do sal se depositam no fundo?`,
    options: ['10', '32', '36', '64', '68'],
    correct: '36',
    explanation: tex`A 40 °C, 100 g de água mantêm dissolvidos só 64 g. O resto cristaliza:
$$100 - 64 = 36$$` },

  { id: 'qui2-sol-03', type: 'choice', difficulty: 'easy',
    text: tex`Foram dissolvidos 4,0 g de $\ce{NaOH}$ (40 g/mol) em água até completar 250 mL de solução. Qual é a concentração, em mol/L?`,
    options: ['0,016', '0,10', '0,25', '0,40', '16'],
    correct: '0,40',
    explanation: tex`$$n = \frac{4{,}0}{40} = 0{,}10 \text{ mol} \qquad C = \frac{0{,}10}{0{,}250} = 0{,}40$$
Quem para em 0,10 calculou a quantidade em mol, e não a concentração.` },

  { id: 'qui2-sol-04', type: 'choice', difficulty: 'medium',
    text: 'Um técnico retirou 100 mL de uma solução de ácido 2,0 mol/L e acrescentou água até completar 500 mL. Qual é a concentração final, em mol/L?',
    options: ['0,20', '0,40', '0,50', '1,0', '10'],
    correct: '0,40',
    explanation: tex`Na diluição, a quantidade de soluto não muda:
$$C_1 V_1 = C_2 V_2 \quad\Rightarrow\quad C_2 = \frac{2{,}0 \times 100}{500} = 0{,}40$$
O volume ficou 5 vezes maior e a concentração, 5 vezes menor.` },

  { id: 'qui2-sol-05', type: 'choice', difficulty: 'medium',
    text: tex`Em água, o cloreto de cálcio se separa completamente em íons: $\ce{CaCl2 -> Ca^2+ + 2Cl-}$. Em uma solução de $\ce{CaCl2}$ 0,30 mol/L, qual é a concentração de íons $\ce{Cl-}$, em mol/L?`,
    options: ['0,10', '0,15', '0,30', '0,60', '0,90'],
    correct: '0,60',
    explanation: tex`Cada mol de $\ce{CaCl2}$ libera 2 mol de $\ce{Cl-}$: $2 \times 0{,}30 = 0{,}60$. O valor 0,90 é a soma de todos os íons.` },

  { id: 'qui2-sol-06', type: 'numeric', difficulty: 'hard',
    text: tex`Em uma titulação, 25 mL de ácido clorídrico foram neutralizados por exatamente 20 mL de $\ce{NaOH}$ 0,10 mol/L: $\ce{HCl + NaOH -> NaCl + H2O}$. Qual é a concentração do ácido, em mol/L?`,
    correct: 0.08,
    explanation: tex`A proporção é de 1 mol para 1 mol, então as quantidades são iguais no ponto final:
$$C_{\text{ácido}} \times 25 = 0{,}10 \times 20 \quad\Rightarrow\quad C_{\text{ácido}} = 0{,}080$$` },

  { id: 'qui2-sol-07', type: 'choice', difficulty: 'easy',
    text: tex`Quatro jarras de suco foram preparadas com açúcar.
| Jarra | Açúcar (g) | Volume (L) |
| A | 10 | 0,5 |
| B | 15 | 1,0 |
| C | 12 | 0,4 |
| D | 20 | 2,0 |
Qual suco está mais doce, ou seja, mais concentrado em açúcar?`,
    options: ['A', 'B', 'C', 'D', 'Todos estão iguais'],
    correct: 'C',
    explanation: tex`Divida a massa pelo volume: A tem 20 g/L, B tem 15 g/L, C tem 30 g/L e D tem 10 g/L. A jarra D tem mais açúcar no total, mas também muito mais água.` },
];

const thermochemistry = [
  { id: 'qui2-ter-01', type: 'choice', difficulty: 'easy',
    text: 'Ao sair da piscina, sentimos frio enquanto a água evapora da pele. Isso acontece porque a evaporação',
    options: [
      'é endotérmica: a água absorve calor da pele.',
      'é exotérmica: a água libera calor para a pele.',
      'é endotérmica: a água libera calor para o ar.',
      'é exotérmica: a pele absorve calor da água.',
      'não envolve troca de calor.'],
    correct: 'é endotérmica: a água absorve calor da pele.',
    explanation: 'Para passar de líquido a vapor, as moléculas de água precisam de energia, que tiram da pele. Processos que absorvem calor são endotérmicos. O suor resfria o corpo do mesmo jeito.' },

  { id: 'qui2-ter-02', type: 'choice', difficulty: 'easy',
    text: tex`O gráfico mostra a entalpia dos reagentes e dos produtos de uma reação.
[gráfico de barras: Entalpia (kJ)]
Reagentes: 100
Produtos: 40
[/gráfico]
Qual é a variação de entalpia ($\Delta H$) e como a reação se classifica?`,
    options: ['−60 kJ, exotérmica', '+60 kJ, endotérmica', '−60 kJ, endotérmica', '+60 kJ, exotérmica', '−140 kJ, exotérmica'],
    correct: '−60 kJ, exotérmica',
    explanation: tex`$$\Delta H = H_{\text{produtos}} - H_{\text{reagentes}} = 40 - 100 = -60$$
O sinal negativo indica que o sistema perdeu energia: ela foi liberada como calor.` },

  { id: 'qui2-ter-03', type: 'choice', difficulty: 'medium',
    text: tex`O gás natural é formado principalmente por metano: $\ce{CH4 + 2O2 -> CO2 + 2H2O}$, com $\Delta H = -890$ kJ por mol de metano. Quanto calor, em kJ, é liberado na queima completa de 32 g de metano (16 g/mol)?`,
    options: ['445', '890', '1335', '1780', '28480'],
    correct: '1780',
    explanation: tex`$$\frac{32}{16} = 2 \text{ mol} \qquad 2 \times 890 = 1780$$
Multiplicar 890 por 32 está errado porque o valor é por mol, e não por grama.` },

  { id: 'qui2-ter-04', type: 'choice', difficulty: 'hard',
    text: tex`São dadas as reações:
$\ce{C + O2 -> CO2}$, com $\Delta H = -394$ kJ
$\ce{2CO + O2 -> 2CO2}$, com $\Delta H = -566$ kJ
Pela lei de Hess, qual é o $\Delta H$, em kJ, da reação $\ce{2C + O2 -> 2CO}$?`,
    options: ['−960', '−222', '−172', '+172', '+222'],
    correct: '−222',
    explanation: tex`Multiplique a primeira por 2 e inverta a segunda:
$$2 \times (-394) + 566 = -222$$
Ao inverter uma reação, o sinal do $\Delta H$ também se inverte.` },

  { id: 'qui2-ter-05', type: 'choice', difficulty: 'hard',
    text: tex`A tabela traz energias de ligação aproximadas.
| Ligação | Energia (kJ/mol) |
| H–H | 436 |
| Cl–Cl | 243 |
| H–Cl | 432 |
Qual é o $\Delta H$, em kJ, da reação $\ce{H2 + Cl2 -> 2HCl}$?`,
    options: ['−185', '−247', '+185', '+247', '+1543'],
    correct: '−185',
    explanation: tex`Quebrar ligações absorve energia e formar ligações libera:
$$(436 + 243) - 2 \times 432 = 679 - 864 = -185$$
São DUAS ligações H–Cl formadas. Esquecer o 2 leva a +247.` },

  { id: 'qui2-ter-06', type: 'numeric', difficulty: 'hard',
    text: tex`Um dos gases do botijão é o propano: $\ce{C3H8 + 5O2 -> 3CO2 + 4H2O}$. Use as entalpias de formação aproximadas.
| Substância | Entalpia de formação (kJ/mol) |
| Propano | −104 |
| Gás carbônico | −394 |
| Água líquida | −286 |
Calcule o $\Delta H$ da combustão, em kJ por mol de propano (use o sinal). A entalpia de formação do gás oxigênio é zero.`,
    correct: -2222,
    explanation: tex`$$\Delta H = [3 \times (-394) + 4 \times (-286)] - (-104) = -2326 + 104 = -2222$$
O valor negativo mostra que a queima libera calor.` },

  { id: 'qui2-ter-07', type: 'choice', difficulty: 'medium',
    text: tex`O gráfico compara o calor liberado na queima de 1 g de dois combustíveis, em valores aproximados.
[gráfico de barras: Calor liberado (kJ por grama)]
Gasolina: 45
Etanol: 30
[/gráfico]
Quantos gramas de etanol liberam a mesma quantidade de calor que 10 g de gasolina?`,
    options: ['7', '10', '13', '15', '45'],
    correct: '15',
    explanation: tex`10 g de gasolina liberam $10 \times 45 = 450$ kJ.
$$\frac{450}{30} = 15$$
Como o etanol libera menos calor por grama, é preciso uma massa maior. Por isso o carro a etanol consome mais combustível.` },
];

// `area`: num simulado do ENEM, estas questões já entram em Ciências da Natureza.
const withTopic = (topic, list) => list.map((question) => ({ weight: 1, area: 'CN', ...question, topic }));

export default {
  id: 'quimica-2serie',
  title: 'Química · 2ª série',
  description: 'Questões originais com gabarito e resolução, com equações, tabelas e gráficos.',
  questions: [...withTopic(CINETICA, kinetics), ...withTopic(EQUILIBRIO, equilibrium), ...withTopic(ELETRO, electrochemistry), ...withTopic(SOLUCOES, solutions), ...withTopic(TERMO, thermochemistry)],
};
