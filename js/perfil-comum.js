// @ts-check
// Perfil: o que a página carrega do banco (load), o estado que os módulos perfil-*.js leem e as
// peças de tela que todos usam. Só este módulo escreve no estado; quem importa vê sempre o valor
// atual (importações de módulo são vivas).
import { ajustarNavegacao, el, gradeLabel, sb, setGradeAccent } from "./sb.js";

/** Sessão de quem entrou: perfil.js passa com usarSessao(), antes de load(). */
export let session, uid;
/** @type {string | null} a pergunta do diário na lua atual (sem ela, vale a do grau) */
export let perguntaDoMes = null;
export let me, grades, reqs, monos, journal, rel, invites = [], analyses = [], eventos = [];
export let offices = [], sky = null, badges = [], flor = null; // ofício diário

export function usarSessao(s) {
  session = s;
  uid = s.user.id;
}

export async function load() {
  const umAno = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const [p, g, r, m, j, rl, iv, an, ev, of, sk, bd, fl, sg] = await Promise.all([
    sb.rpc("my_profile"),
    sb.rpc("graus_visiveis"), // a doutrina só vem até o grau da pessoa
    sb.rpc("my_requirements"),
    sb.from("member_monographs").select("*").order("created_at", { ascending: false }),
    sb.from("journal_entries").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(400),
    sb.rpc("my_relationships"),
    sb.rpc("my_invites"),
    sb.from("journal_analyses").select("id, entry_id, month, kind, body, model, created_at").order("created_at", { ascending: false }).limit(200),
    sb.from("meetings").select("date, name").gte("date", umAno).order("date").limit(60),
    sb.from("daily_offices").select("date, completed_at, on_time, recovered").gte("date", umAno).order("date"),
    sb.rpc("my_sky"),
    sb.rpc("insignias_de", { p_profile: uid }),
    sb.rpc("my_florilegio"),
    sb.from("subgrades").select("grade_level, position, journal_question"),
  ]);
  for (const x of [p, g, r, m, j, rl, iv]) if (x.error) throw x.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data; grades = g.data; reqs = r.data; monos = m.data; journal = j.data; rel = rl.data; invites = iv.data ?? [];
  perguntaDoMes = sg.data?.find((s) => s.grade_level === me.grade_level && s.position === me.subgrade)?.journal_question ?? null;
  analyses = an.data ?? []; eventos = ev.data ?? [];
  offices = of.data ?? []; sky = sk.data ?? null; badges = bd.data ?? []; flor = fl.data ?? null;
  ajustarNavegacao(me);
  setGradeAccent(me.grade_level);
}

let desenhar = () => {};
/** perfil.js registra aqui a função que desenha a página. */
export function aoDesenhar(fn) {
  desenhar = fn;
}

/** Desenha de novo com os dados que já estão aqui (depois de trocar a foto, por exemplo). */
export const redesenhar = () => desenhar();

/** Recarrega os dados e redesenha, sem perder o lugar na página. */
export async function refresh() {
  await load();
  const y = window.scrollY;
  desenhar();
  window.scrollTo(0, y);
}

// ---------- Peças de tela ----------

export const grade = (level) => grades.find((g) => g.level === level) ?? { level, name: gradeLabel(level) };
export const fullGrade = (level) => level === 8 ? grade(8).name : `${gradeLabel(level)} · ${grade(level).name}`;
export const hasMono = (level) => grades.find((g) => g.level === level)?.requires_monograph;

export function section(id, title, ...children) {
  return el("section", { class: "bloco", id, "aria-labelledby": `t-${id}` }, el("h2", { id: `t-${id}` }, title), ...children);
}

export function feedback(box, message, ok = false) {
  box.className = ok ? "ok" : "erro";
  box.textContent = message;
  box.hidden = false;
}

export function fact(label, value) {
  return el("div", { class: "fato" }, el("dt", {}, label), el("dd", {}, value));
}
