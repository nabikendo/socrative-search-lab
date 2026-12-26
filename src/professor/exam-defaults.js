import { api } from '../lib/api.js';

// Configurações › Padrões das provas: com o que cada prova nova começa, e o som quando chega uma entrega.
let saved = {};
export async function loadExamDefaults() { try { saved = await api('/api/teacher-settings'); } catch { /* sem resposta, valem os últimos lidos */ } }
export const examDefaults = () => ({ durationMinutes: saved.examMinutes || null, shuffle: !!saved.shuffle, feedback: !!saved.showAnswerKey });

// As telas Prova e Resultados avisam quantas entregas viram; o som toca uma vez quando o número da prova aumenta.
const seen = new Map();
export function noteDeliveries(examId, count) {
  const before = seen.get(examId);
  seen.set(examId, count);
  if (before !== undefined && count > before && saved.deliverySound) chime();
}

let audio;
globalThis.document?.addEventListener('pointerdown', () => { try { audio ||= new AudioContext(); audio.resume(); } catch { /* sem áudio */ } }, { once: true });
function chime() {
  if (!audio) return; // o navegador só libera som depois do primeiro toque na página
  try {
    [660, 880].forEach((frequency, i) => {
      const tone = audio.createOscillator(); const gain = audio.createGain();
      const start = audio.currentTime + i * 0.16;
      tone.frequency.value = frequency; gain.gain.value = 0.06;
      tone.connect(gain).connect(audio.destination);
      tone.start(start); tone.stop(start + 0.14);
    });
  } catch { /* sem som */ }
}
