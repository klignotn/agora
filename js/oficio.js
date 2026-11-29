// Ofício diário: cartão "Ofício de hoje" (portal), tela de leitura, céu do grau, insígnias e estrela.
// Regras de dia no servidor (fuso de Brasília): today_office, complete_task, my_sky, my_florilegio, recover_day.
import { authMessage, el, icon, sb, toast } from "./sb.js";

export const PLANETAS = {
  lua:      { nome: "Lua",      simbolo: "☽", dia: "Segunda-feira", artigo: "da" },
  marte:    { nome: "Marte",    simbolo: "♂", dia: "Terça-feira",   artigo: "de" },
  mercurio: { nome: "Mercúrio", simbolo: "☿", dia: "Quarta-feira",  artigo: "de" },
  jupiter:  { nome: "Júpiter",  simbolo: "♃", dia: "Quinta-feira",  artigo: "de" },
  venus:    { nome: "Vênus",    simbolo: "♀", dia: "Sexta-feira",   artigo: "de" },
  saturno:  { nome: "Saturno",  simbolo: "♄", dia: "Sábado",        artigo: "de" },
  sol:      { nome: "Sol",      simbolo: "☉", dia: "Domingo",       artigo: "do" },
};

export const INSIGNIAS = {
  semana_planetaria: { nome: "Semana planetária", desc: "Sete dias seguidos, um de cada planeta." },
  coroa_lua: { nome: "Coroa da Lua", desc: "As 28 mansões acesas numa mesma lunação. Abre um fragmento raro no Florilégio e a gravura do planeta em alta resolução." },
  tres_luas: { nome: "Três luas", desc: "Três Coroas da Lua no mesmo grau." },
};
export const nomeInsignia = (code) => INSIGNIAS[code]?.nome ?? (code.startsWith("etapa_") ? `Etapa ${code.slice(6)}` : code);

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
/** "Segunda-feira, 28 de dezembro" */
export function dataLonga(iso) {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  const dia = Object.values(PLANETAS)[(new Date(Date.UTC(a, m - 1, d)).getUTCDay() + 6) % 7].dia;
  return `${dia}, ${d} de ${MESES[m - 1]}`;
}
export const dataCurta = (iso) => iso.slice(0, 10).split("-").reverse().slice(0, 2).join("/");
/** "dia da Lua ☽" */
export const diaDoPlaneta = (p) => `dia ${PLANETAS[p]?.artigo ?? "de"} ${PLANETAS[p]?.nome ?? p}`;

const reduzMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- Anel de progresso ----------

function anel(feitas, total = 3) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 44 44");
  svg.setAttribute("class", "oficio-anel");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${feitas} de ${total} tarefas feitas`);
  const c = 2 * Math.PI * 19;
  svg.innerHTML = `<circle cx="22" cy="22" r="19" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width="3"/>
    <circle cx="22" cy="22" r="19" fill="none" stroke="var(--ouro)" stroke-width="3" stroke-linecap="round"
      stroke-dasharray="${(c * feitas) / total} ${c}" transform="rotate(-90 22 22)"/>
    <text x="22" y="26.5" text-anchor="middle" fill="currentColor" font-size="13" font-family="var(--serif)">${feitas}/${total}</text>`;
  return svg;
}

// ---------- Estrela ----------

/** Estrela de 8 pontas (a mesma do céu do grau). */
export function estrelaSvg(estado = "ouro", tam = 24) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "-12 -12 24 24");
  svg.setAttribute("width", tam);
  svg.setAttribute("height", tam);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("class", `estrela estrela-${estado}`);
  svg.innerHTML = '<path d="M0-11L2.2-2.2L11 0L2.2 2.2L0 11L-2.2 2.2L-11 0L-2.2-2.2Z"/><path d="M0-6L1.4-1.4L6 0L1.4 1.4L0 6L-1.4 1.4L-6 0L-1.4-1.4Z" transform="rotate(45)" opacity=".7"/>';
  return svg;
}

/** Animação do dia completo: a estrela sobe e acende (sem movimento, só aparece). */
function acenderEstrela(alvo, mansao) {
  const msg = mansao ? `Dia completo. A mansão ${mansao.n} da Lua (${mansao.nome}) está acesa.` : "Dia completo.";
  const caixa = el("div", { class: `oficio-completo${reduzMovimento() ? "" : " anima"}`, role: "status" },
    estrelaSvg("ouro", 56), el("p", { class: "oficio-completo-texto" }, msg));
  alvo.replaceChildren(caixa);
}

// ---------- Tela de leitura ----------

/** Leitura em tela limpa (60 caracteres por linha, Cormorant). acao = { label, onclick } opcional. */
export function abrirLeitura(r, { acao, rotulo } = {}) {
  const fechar = () => { tela.remove(); document.body.classList.remove("lendo"); voltar?.focus?.(); };
  const voltar = document.activeElement;
  const botao = acao && el("button", { type: "button", class: "btn", onclick: async (e) => {
    e.currentTarget.disabled = true;
    const ok = await acao.onclick();
    if (ok !== false) fechar(); else e.currentTarget.disabled = false;
  } }, icon("ler", "16"), acao.label);
  const tela = el("div", { class: "leitura-dia", role: "dialog", "aria-modal": "true", "aria-labelledby": "leitura-dia-titulo",
    onkeydown: (e) => { if (e.key === "Escape") fechar(); } },
    el("div", { class: "leitura-dia-barra" },
      el("p", { class: "rotulo" }, rotulo ?? `${dataLonga(r.date ?? new Date().toISOString())} · ${diaDoPlaneta(r.planet)} ${PLANETAS[r.planet]?.simbolo ?? ""}`),
      el("button", { type: "button", class: "link", onclick: fechar, "aria-label": "Fechar a leitura" }, icon("fechar", "20"))),
    el("article", { class: "leitura-dia-texto" },
      r.context && el("p", { class: "leitura-dia-contexto" }, r.context),
      el("h2", { id: "leitura-dia-titulo" }, r.title),
      ...(r.body ?? "").split(/\n\s*\n/).map((p) => el("p", {}, p)),
      r.source && el("p", { class: "leitura-dia-fonte" }, r.source),
      el("div", { class: "leitura-dia-acoes" }, botao, el("button", { type: "button", class: "btn btn-linha", onclick: fechar }, "Fechar"))));
  document.body.append(tela);
  document.body.classList.add("lendo");
  tela.querySelector("h2").setAttribute("tabindex", "-1");
  tela.querySelector("h2").focus();
}

// ---------- Cartão "Ofício de hoje" ----------

/**
 * Cartão do topo do portal. o = today_office(). onUpdate(novo) recebe o ofício atualizado.
 */
export function renderOficio(o, { onUpdate } = {}) {
  if (!o) return null;
  const p = PLANETAS[o.planet] ?? {};
  const feitas = [o.reading_done, o.practice_done, o.journal_done].filter(Boolean).length;
  const st = o.stage;
  const corpo = el("div", { class: "oficio-corpo" });
  const medidor = el("div", { class: "oficio-medidor" }, anel(feitas), el("span", { class: "secundario" }, "15 min"));
  const cartao = el("section", { class: `oficio${o.completed_at ? " oficio-feito" : ""}`, id: "oficio", "aria-labelledby": "t-oficio" },
    el("div", { class: "oficio-cabeca" },
      el("div", {},
        el("p", { class: "rotulo", id: "t-oficio" }, "Ofício de hoje"),
        el("p", { class: "oficio-data" }, dataLonga(o.date)),
        el("p", { class: "oficio-planeta" }, el("span", { class: "oficio-simbolo", "aria-hidden": "true" }, p.simbolo), diaDoPlaneta(o.planet))),
      medidor),
    corpo);

  const marcar = async (kind, extra = {}) => {
    const { data, error } = await sb.rpc("complete_task", { p_kind: kind, ...extra });
    if (error) { toast(authMessage(error), "erro"); return false; }
    if (data.just_completed) {
      medidor.firstChild.replaceWith(anel(3));
      cartao.classList.add("oficio-feito");
      acenderEstrela(corpo, data.mansion ? { n: data.mansion, nome: data.mansion_name } : null);
      for (const b of data.new_badges ?? []) toast(`Nova insígnia: ${nomeInsignia(b)}.`);
      setTimeout(() => onUpdate?.(data), reduzMovimento() ? 2500 : 4200);
    } else {
      onUpdate?.(data);
    }
    return true;
  };

  if (o.completed_at) {
    corpo.append(el("div", { class: "oficio-completo" },
      estrelaSvg("ouro", 40),
      el("p", { class: "oficio-completo-texto" },
        o.mansion ? `Dia completo. A mansão ${o.mansion} da Lua (${o.mansion_name}) está acesa.` : "Dia completo.",
        o.on_time ? " Chama alta: no seu horário." : ""),
      el("a", { class: "link link-ouro", href: "perfil.html#ceu" }, "Ver o céu do grau", icon("seta", "16")),
      el("a", { class: "link", href: "conversa.html?anexo=oficio" }, "Compartilhar com o grau")));
    return cartao;
  }

  const tarefa = (feito, titulo, det, acao) => el("li", { class: `oficio-tarefa${feito ? " feita" : ""}` },
    el("span", { class: "oficio-check", role: "checkbox", "aria-checked": String(!!feito), "aria-label": titulo }, feito ? icon("check", "16") : null),
    el("div", { class: "oficio-tarefa-texto" }, el("p", { class: "oficio-tarefa-titulo" }, titulo), det && el("p", { class: "secundario" }, det)),
    acao && el("div", { class: "oficio-tarefa-acao" }, acao));

  // 1. Leitura
  const leitura = o.reading
    ? tarefa(o.reading_done, "Leitura do dia", o.reading.title,
        el("button", { type: "button", class: o.reading_done ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", onclick: () => abrirLeitura({ ...o.reading, date: o.date }, {
          acao: o.reading_done ? null : { label: "Guardar no Florilégio", onclick: () => marcar("leitura") },
        }) }, o.reading_done ? "Reler" : "Ler"))
    : tarefa(true, "Leitura do dia", o.rite ? `Hoje é dia de rito: ${o.rite.title}. Sem leitura.` : "Hoje não há leitura.");

  // 2. Prática
  const pratica = st
    ? tarefa(o.practice_done, "Prática do dia", `Etapa ${st.position} · ${st.title} · ${st.duration_min} min`,
        el("a", { class: o.practice_done ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", href: "meditacao.html?oficio=1" }, o.practice_done ? "Praticar de novo" : "Praticar"))
    : tarefa(false, "Prática do dia", "A prática do seu grau ainda não foi publicada.");

  // 3. Diário
  let diario;
  if (o.journal_done) {
    diario = tarefa(true, "Linha do diário", st?.question);
  } else {
    const campo = el("input", { type: "text", id: "oficio-linha", maxlength: "300", autocomplete: "off", placeholder: "Uma frase basta." });
    const form = el("form", { class: "oficio-linha", onsubmit: async (e) => {
      e.preventDefault();
      const v = campo.value.trim();
      if (!v) { campo.focus(); return; }
      form.querySelector("button").disabled = true;
      if (!(await marcar("diario", { p_note: v }))) form.querySelector("button").disabled = false;
    } },
      el("label", { for: "oficio-linha", class: "sr-only" }, st?.question ?? "Linha do diário"),
      campo, el("button", { type: "submit", class: "btn btn-pequeno" }, "Guardar"));
    diario = el("li", { class: "oficio-tarefa oficio-tarefa-diario" },
      el("span", { class: "oficio-check", role: "checkbox", "aria-checked": "false", "aria-label": "Linha do diário" }),
      el("div", { class: "oficio-tarefa-texto" }, el("p", { class: "oficio-tarefa-titulo" }, "Linha do diário"),
        el("p", { class: "secundario" }, st?.question ?? "Como foi o seu dia?"), form));
  }

  corpo.append(el("ol", { class: "oficio-tarefas" }, leitura, pratica, diario));
  if (st?.locked_next) corpo.append(el("p", { class: "ajuda" }, "Você já fez as sessões desta etapa. A próxima abre no próximo subgrau."));
  return cartao;
}

// ---------- Céu do grau (perfil) ----------

/** 28 mansões em volta da Lua. Tocar numa estrela mostra a data e o nome da mansão. */
export function ceuSvg(sky, onSelect) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "-110 -110 220 220");
  svg.setAttribute("class", "ceu-svg");
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", "Céu do grau: as 28 mansões da Lua desta lunação");
  const lua = document.createElementNS(ns, "g");
  lua.innerHTML = '<circle r="22" fill="var(--marfim)" opacity=".1"/><circle r="15" fill="var(--marfim)" opacity=".85"/><circle cx="6" cy="-3" r="13" fill="var(--noite)"/>';
  svg.append(lua);
  const orbita = document.createElementNS(ns, "circle");
  orbita.setAttribute("r", "84");
  orbita.setAttribute("class", "ceu-orbita");
  svg.append(orbita);
  for (const m of sky.mansions ?? []) {
    const ang = ((m.n - 1) / 28) * 2 * Math.PI - Math.PI / 2;
    const r = m.n % 2 ? 84 : 92;
    const g = document.createElementNS(ns, "g");
    g.setAttribute("transform", `translate(${(Math.cos(ang) * r).toFixed(1)} ${(Math.sin(ang) * r).toFixed(1)})`);
    g.setAttribute("class", `ceu-mansao ceu-${m.state}${m.n === sky.today ? " ceu-hoje" : ""}`);
    g.setAttribute("tabindex", "0");
    g.setAttribute("role", "button");
    const estado = { ouro: "acesa", prata: "acesa em prata (recuperada)", apagado: "apagada", futuro: "por vir" }[m.state];
    g.setAttribute("aria-label", `Mansão ${m.n}, ${m.name}, ${dataCurta(m.date)}: ${estado}`);
    g.innerHTML = m.state === "ouro" || m.state === "prata"
      ? '<circle r="9" class="ceu-halo"/><path d="M0-7L1.4-1.4L7 0L1.4 1.4L0 7L-1.4 1.4L-7 0L-1.4-1.4Z"/>'
      : '<circle r="9" fill="transparent"/><circle r="2.4"/>';
    const escolher = () => {
      for (const x of svg.querySelectorAll(".ceu-sel")) x.classList.remove("ceu-sel");
      g.classList.add("ceu-sel");
      onSelect?.(m, estado);
    };
    g.addEventListener("click", escolher);
    g.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(); } });
    svg.append(g);
  }
  return svg;
}
