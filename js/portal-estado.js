// @ts-check
// Portal: o que a página carregou do banco, lido pelos módulos portal-*.js. Só portal.js escreve,
// com definirEstado(); quem importa vê sempre o valor atual (importações de módulo são vivas).
import { todayBR } from "./sb.js";

/** my_profile() */
export let me = null;
/** grade_content() do grau da pessoa: o grau, os subgraus, os textos e as leituras. */
export let current = null;
/** my_requirements(): o que o grau pede e o que já foi feito. */
export let reqs = null;
/** Próximos encontros, a partir de hoje. */
export let meetings = [];
/** reunioes_de_quinta(): as pautas, a presença e o lembrete (ver reunioes.js). */
export let reunioes = null;
/** Anotações da pessoa em cada leitura, por reading_id. */
export let notas = new Map();
/** Subgrau concluído desde a última visita (a trilha marca a passagem), ou null. */
export let justCompleted = null;

export function definirEstado(e) {
  if ("me" in e) me = e.me;
  if ("current" in e) current = e.current;
  if ("reqs" in e) reqs = e.reqs;
  if ("meetings" in e) meetings = e.meetings;
  if ("reunioes" in e) reunioes = e.reunioes;
  if ("notas" in e) notas = e.notas;
  if ("justCompleted" in e) justCompleted = e.justCompleted;
}

/**
 * Subgrau em que a pessoa está. grade_content devolve 4 para a equipe (para liberar todo o conteúdo),
 * então a posição real vem do perfil (my_profile.subgrade); null nos graus sem subgraus.
 */
export const subAtual = () => (current?.subgrade == null ? null : (me?.subgrade ?? current.subgrade));
/** A pergunta do diário no mês: a da lua atual ou, sem ela, a do grau. */
export const perguntaDoMes = () => current?.subgrades?.find((s) => s.position === subAtual())?.journal_question || current?.grade?.journal_question;

export const futureMeetings = () => meetings.filter((m) => m.date > todayBR());
