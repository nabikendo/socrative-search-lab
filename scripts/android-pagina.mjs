// Roda um trecho de JavaScript na página aberta dentro do app de teste (WebView com depuração) e mostra o resultado.
// Uso: node scripts/android-pagina.mjs <porta do adb forward> '<expressão>'
const [port, expression] = process.argv.slice(2);
const pages = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
const open = pages.filter((item) => item.type === 'page' && item.url.startsWith('http'));
// com duas telas abertas (o Início e, por cima, o Atlas de outro aparelho), vale a que está à vista
const page = open.find((item) => /"visible":true/.test(item.description)) ?? open[0];
if (!page) throw new Error('nenhuma página aberta no app');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('sem conexão com a página')); });
const answer = await new Promise((resolve) => {
  socket.onmessage = (event) => { const data = JSON.parse(event.data); if (data.id === 1) resolve(data.result); };
  socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } }));
});
socket.close();
if (answer.exceptionDetails) throw new Error(answer.exceptionDetails.exception?.description || answer.exceptionDetails.text);
console.log(typeof answer.result.value === 'string' ? answer.result.value : JSON.stringify(answer.result.value));
