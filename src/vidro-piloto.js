// Piloto isolado do LiquidGlass 2.0 (Apache-2.0, @shayxo.dev/liquidglass).
// Importar o pacote registra o elemento <liquid-glass>. Ele vai embutido no
// build (o Atlas roda sem Internet na aula) e só entra no pacote desta tela:
// nenhuma outra tela importa este arquivo. O motor usado é o padrão, "html"
// (dobra a imagem no Chromium, desfoca nos outros). O motor "canvas" ficou
// fora de propósito: ele exige o CanvasKit, 7,3 MB a mais.
import '@shayxo.dev/liquidglass';

const vidros = [...document.querySelectorAll('liquid-glass')];
const status = document.querySelector('#status');
const clareza = document.querySelector('#clareza');
const clarezaValor = document.querySelector('#clareza-valor');
const tipo = document.querySelector('#tipo');
const interativo = document.querySelector('#interativo');
const dobra = document.querySelector('#dobra');

const OTICA = {
  lens: 'dobrando a imagem de trás (Chromium)',
  frost: 'vidro fosco, só desfoque (este navegador não dobra a imagem)',
  flat: 'só a cor do vidro, sem desfoque',
  shader: 'desenho exato (motor canvas)',
};

function mostrarEstado() {
  const vidro = vidros[0];
  if (!vidro || !customElements.get('liquid-glass')) {
    status.textContent = 'O vidro novo não carregou neste navegador. O conteúdo continua visível e os botões funcionam; compare pelo cartão do vidro atual.';
    return;
  }
  // O elemento desenha no próximo quadro; ler o estado um pouco depois.
  requestAnimationFrame(() => setTimeout(() => {
    const estado = vidro.renderState;
    const como = estado ? (OTICA[estado.optics] || estado.optics) : 'estado desconhecido';
    status.textContent = `Vidro novo ativo: ${como}. Clareza ${Number(clareza.value).toFixed(2)}, tipo ${tipo.value}.`;
  }, 60));
}

function aplicarClareza() {
  clarezaValor.textContent = Number(clareza.value).toFixed(2);
  for (const vidro of vidros) vidro.clarity = Number(clareza.value);
  mostrarEstado();
}

clareza.addEventListener('input', aplicarClareza);

tipo.addEventListener('change', () => {
  for (const vidro of vidros) {
    vidro.setAttribute('variant', tipo.value);
    // A clareza vence o tipo na biblioteca; tirar a clareza para o tipo valer,
    // menos na lente solta, que não tem clareza.
    if (tipo.value !== 'lens') vidro.removeAttribute('clarity');
  }
  if (tipo.value === 'regular') clareza.value = '0';
  if (tipo.value === 'clear') clareza.value = '1';
  clarezaValor.textContent = Number(clareza.value).toFixed(2);
  mostrarEstado();
});

interativo.addEventListener('change', () => {
  for (const vidro of vidros) vidro.toggleAttribute('interactive', interativo.checked);
});

dobra.addEventListener('change', () => {
  for (const vidro of vidros) vidro.setAttribute('lensing', dobra.checked ? 'auto' : 'off');
  mostrarEstado();
});

// Botões dentro do vidro continuam botões comuns: o contador prova o clique.
for (const botao of document.querySelectorAll('[data-conta]')) {
  botao.addEventListener('click', () => {
    const contador = document.querySelector(`#conta-${botao.dataset.conta}`);
    contador.textContent = String(Number(contador.textContent) + 1);
  });
}

aplicarClareza();
