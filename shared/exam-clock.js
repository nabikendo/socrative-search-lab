// Relógio da prova e adaptações por aluno, num lugar só: o servidor, a impressão e os testes usam estas regras.
//
// Como funciona: a prova tem um fim para a turma (exam.scheduledEnd). O fim de cada aluno é esse horário mais os
// minutos extras dele. Numa prova com duração (exam.durationMinutes), scheduledEnd é preenchido ao abrir, e a pausa do
// professor não gasta o tempo: enquanto ela dura, o fim anda junto; ao retomar, o servidor grava o novo fim.

export const MAX_EXTRA_MINUTES = 180;
export const LARGE_TEXT_SCALE = 1.25; // letra ao abrir a prova; o aluno ainda ajusta em A− e A+

// Só entram estes três campos. Motivo, laudo, diagnóstico ou observação nunca são guardados, nem vindos de fora.
export function cleanAccommodation(raw) {
  const minutes = Number(raw?.extraMinutes);
  return {
    extraMinutes: Number.isInteger(minutes) && minutes > 0 ? Math.min(minutes, MAX_EXTRA_MINUTES) : 0,
    largeText: raw?.largeText === true,
    highContrast: raw?.highContrast === true,
  };
}
export const hasAccommodation = (item) => !!item && (item.extraMinutes > 0 || item.largeText || item.highContrast);

// Quanto da pausa atual ainda não entrou no horário de fim (só em prova com duração).
export const pausedFor = (exam, now = Date.now()) => (exam?.durationMinutes && exam.pausedAt ? Math.max(0, now - Date.parse(exam.pausedAt)) : 0);

// Fim da prova para um aluno, em milissegundos (null = sem horário de encerramento). Sem adaptação, é o fim da turma.
export function studentEndsAt(exam, accommodation, now = Date.now()) {
  const end = exam?.scheduledEnd ? Date.parse(exam.scheduledEnd) : NaN;
  return Number.isFinite(end) ? end + pausedFor(exam, now) + cleanAccommodation(accommodation).extraMinutes * 60_000 : null;
}
export function timeIsUp(exam, accommodation, now = Date.now()) {
  const end = studentEndsAt(exam, accommodation, now);
  return end !== null && now >= end;
}
