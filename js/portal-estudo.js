// Portal, capítulo "Estudo do grau": a busca, o topo com a gravura, o que ler neste mês e o estudo
// completo, grau a grau (cadernos, aulas e leituras, com o atalho para as anotações no Diário).
import { assinarHref, authMessage, el, formatDateTime, gradeLabel, icon, openFile, sb, textLabel } from "./sb.js";
import { dateParts, DISCORD } from "./agenda.js";
import { esqueleto, GRAVURAS, imagemGravura } from "./ui.js";
import { palavras } from "./notas.js";
import { playerLeitura } from "./player.js";
import { current, futureMeetings, me, notas } from "./portal-estado.js";

/** Registra que a pessoa abriu o texto do mês (medida de engajamento). */
export function logOpen(textId, kind) {
  sb.rpc("log_text_open", { p_text: textId, p_kind: kind }).then(() => {}, () => {});
}

function lockNote(reason) {
  if (reason === "assinatura") {
    return el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref(me) }, "disponível com a assinatura"));
  }
  if (reason === "subgrau") return el("p", { class: "cadeado" }, icon("cadeado", "16"), "abre com o subgrau");
  return null;
}

function renderNotes(r) {
  // As anotações moram no Diário (aba Leituras): aqui só o atalho, que abre esta leitura lá.
  const nota = notas.get(r.id);
  const n = palavras(nota?.body);
  const q = new URLSearchParams(location.search);
  q.set("leitura", r.id);
  return el("p", { class: "nota-atalho" },
    el("a", { class: "link link-ouro", href: `perfil.html?${q}#diario-leituras` }, icon("escrever", "16"),
      n ? `Minha anotação · ${n} ${n === 1 ? "palavra" : "palavras"}` : "Anotar no Diário"));
}

/** Topo da área de estudo: miniatura da gravura do grau e o objetivo. */
export function renderStudyHead(grade) {
  return el("section", { class: "bloco estudo-topo", "aria-label": "Gravura e objetivo do grau" },
    el("figure", { class: "estudo-gravura" }, imagemGravura(me.grade_level, { mini: true }),
      el("figcaption", { class: "sr-only" }, GRAVURAS[me.grade_level].credito)),
    el("div", {},
      el("p", { class: "rotulo" }, "Objetivo do grau"),
      el("p", { class: "estudo-objetivo" }, grade.description || "O estudo do grau aparece aqui.")));
}

/** Campo de busca no capítulo do estudo: leva a busca.html (leituras, cadernos, aulas, anotações e diário). */
export function renderBusca() {
  return el("form", { class: "busca-portal", role: "search", action: "busca.html", method: "get" },
    el("label", { for: "busca-portal-q", class: "sr-only" }, "Buscar nas leituras, cadernos e anotações"),
    el("input", { id: "busca-portal-q", name: "q", type: "search", minlength: "3", maxlength: "80", required: true, autocomplete: "off", enterkeyhint: "search", placeholder: "Buscar nas leituras, cadernos e anotações" }),
    new URLSearchParams(location.search).has("mock") && el("input", { type: "hidden", name: "mock", value: "1" }),
    el("button", { type: "submit", class: "btn btn-linha" }, icon("busca", "16"), "Buscar"));
}

export function renderMonth(grade, sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const text = current.texts.find((t) => inSub(t));
  const centrals = current.readings.filter((r) => inSub(r) && r.layer === "central");
  const central = centrals.find((r) => !r.read) ?? centrals[0];
  const anchor = sub ? `#sub-${me.grade_level}-${sub.position}` : "#estudo";

  const ler = [text && textLabel(text),
    central && `Leitura central: ${[central.author, central.title, central.excerpt].filter(Boolean).join(", ")}`].filter(Boolean);
  const practice = sub?.practice_step || grade.practice;
  const debate = current.debates.find((d) => !d.locked);

  const items = [
    ler.length && { icon: "ler", verb: "Ler", text: ler, link: { href: anchor, label: "Ver as leituras", open: anchor } },
    practice && { icon: "praticar", verb: "Praticar", text: practice, link: grade.practice ? { href: "#pratica", label: "Ver a prática do grau" } : null },
    grade.journal_question && { icon: "escrever", verb: "Escrever", text: grade.journal_question, link: { href: "perfil.html#diario", label: "Abrir o diário" } },
    debate
      ? { icon: "conversar", verb: "Conversar", text: `${debate.title}, ${formatDateTime(debate.starts_at)}`, link: debate.link ? { href: debate.link, label: "Entrar na sala", ext: true } : null }
      : { icon: "conversar", verb: "Conversar", text: "A roda do mês acontece na semana seguinte à lua cheia.", link: { href: DISCORD, label: "Combinar no Discord", ext: true } },
  ].filter(Boolean).slice(0, 4);

  return el("section", { class: "bloco", "aria-labelledby": "t-mes" },
    el("h3", { id: "t-mes", class: "subtitulo-cap" }, "Este mês"),
    el("ul", { class: "tarefas" }, items.map((i) => el("li", {},
      icon(i.icon, "24"),
      el("div", {},
        el("p", { class: "tarefa-verbo" }, i.verb),
        [i.text].flat().map((t) => el("p", { class: "tarefa-texto" }, t)),
        i.link && el("a", {
          class: "link link-ouro", href: i.link.href,
          target: i.link.ext ? "_blank" : null, rel: i.link.ext ? "noopener" : null,
          onclick: i.link.open ? () => { const d = document.querySelector(i.link.open); if (d) d.open = true; } : null,
        }, i.link.label, icon(i.link.ext ? "seta-fora" : "seta", "16")))))));
}

export function renderStudy() {
  const section = el("div", { class: "estudo", id: "estudo" });
  const area = el("div", {});
  const ultimo = me.is_staff ? 8 : me.grade_level; // a equipe vê todos os graus
  if (ultimo > 0) {
    const tabs = el("div", { class: "abas", role: "group", "aria-label": "Escolha o grau" });
    for (let l = 0; l <= ultimo; l++) {
      tabs.append(el("button", {
        type: "button", "data-level": l, "aria-pressed": String(l === me.grade_level),
        onclick: () => openGrade(l, tabs, area),
      }, gradeLabel(l)));
    }
    section.append(tabs);
  }
  area.append(renderGrade(current, true));
  section.append(area);
  return section;
}

async function openGrade(level, tabs, area) {
  for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.level) === level));
  if (level === me.grade_level) return area.replaceChildren(renderGrade(current, true));
  area.replaceChildren(esqueleto("texto"));
  const { data, error } = await sb.rpc("grade_content", { p_level: level });
  area.replaceChildren(error ? el("p", { class: "erro" }, authMessage(error)) : renderGrade(data, false));
}

function renderGrade(data, isCurrent) {
  const box = el("div", {});
  const g = data.grade;
  const sobre = [
    g.word && ["Palavra do selo", `${g.word} (${g.word_meaning})`],
    g.office && ["O grau abre", g.office],
    g.practice && ["Prática do grau", g.practice, "pratica"],
    g.dante && ["Fio fixo · Dante", g.dante],
    g.agrippa && ["Fio fixo · Agrippa, Filosofia Oculta", g.agrippa],
  ].filter(Boolean);
  if (sobre.length) {
    box.append(el("dl", { class: "sobre-grau" }, sobre.map(([k, v, id]) =>
      el("div", { id: isCurrent ? id : null }, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))));
  }

  const groups = new Map(); // subgrau (ou 0 = grau todo) → itens
  const add = (kind, item) => {
    const key = item.subgrade_position ?? 0;
    if (!groups.has(key)) groups.set(key, { texts: [], lessons: [], readings: [] });
    groups.get(key)[kind].push(item);
  };
  for (const t of data.texts) add("texts", t);
  for (const l of data.lessons) add("lessons", l);
  for (const r of data.readings) add("readings", r);

  if (groups.has(0)) box.append(renderGroupBody(groups.get(0)));

  if (data.subgrades.length) {
    const future = futureMeetings();
    const list = el("div", { class: "etapas" });
    for (const s of data.subgrades) {
      const cur = data.subgrade ?? 4;
      const state = !isCurrent || s.position < cur ? "concluido" : s.position === cur ? "atual" : "fechado";
      const opensAt = state === "fechado" ? future[s.position - cur - 1]?.date : null;
      const items = groups.get(s.position);
      list.append(el("details", {
        class: `etapa etapa-${state}`, id: `sub-${g.level}-${s.position}`, open: state === "atual",
      },
      el("summary", {},
        el("span", { class: "etapa-num numero" }, `${g.level}.${s.position}`),
        el("span", { class: "etapa-nome" }, s.name, el("span", { class: "etapa-sentido" }, s.meaning)),
        el("span", { class: "etapa-estado" },
          state === "atual" ? el("span", { class: "tag tag-ouro" }, "atual")
            : state === "concluido" ? "concluído"
              : (opensAt ? `abre em ${dateParts(opensAt).curta}` : "abre numa próxima lua")),
        icon("abrir", "16")),
      el("div", { class: "etapa-corpo" },
        items ? renderGroupBody(items) : el("p", { class: "secundario" }, state === "fechado"
          ? "O conteúdo deste subgrau aparece aqui quando ele abrir."
          : "Conteúdo em preparação."))));
    }
    box.append(list);
  } else if (!data.texts.length && !data.lessons.length && !data.readings.length) {
    box.append(el("p", { class: "secundario" }, "O conteúdo deste grau está em preparação."));
  }
  return box;
}

function renderGroupBody(g) {
  const parts = [];
  const textos = [...g.texts].sort((a, b) => (b.kind === "instrucao") - (a.kind === "instrucao"));
  if (textos.length) parts.push(el("div", {}, el("h3", { class: "rotulo" }, "Cadernos"), el("ul", { class: "itens" }, textos.map(renderText))));
  if (g.lessons.length) parts.push(el("div", {}, el("h3", { class: "rotulo" }, "Aulas"), el("ul", { class: "itens" }, g.lessons.map(renderLesson))));
  if (g.readings.length) {
    const layers = [["central", "Leitura central"], ["complementar", "Complementar, opcional"], ["aprofundamento", "Aprofundamento, opcional"]];
    const wrap = el("div", {});
    for (const [key, label] of layers) {
      const rs = g.readings.filter((r) => r.layer === key);
      if (!rs.length) continue;
      wrap.append(el("h3", { class: "rotulo" }, label), el("ul", { class: "itens" }, rs.map(renderReading)));
    }
    parts.push(wrap);
  }
  return el("div", { class: "grupo" }, parts);
}

function renderText(t) {
  return el("li", { class: `item${t.kind === "instrucao" ? " item-instrucao" : ""}${t.locked ? " bloqueado" : ""}` },
    el("p", { class: "item-titulo" }, textLabel(t)),
    t.summary && el("p", { class: "item-det" }, t.summary),
    !t.locked && (t.has_body || t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
      t.has_body && el("a", { class: "btn btn-pequeno", href: `caderno.html?id=${t.id}` }, icon("ler", "16"), "Ler o caderno"),
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); logOpen(t.id, "pdf"); } }, icon("arquivo", "16"), "Ler PDF"),
      t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); logOpen(t.id, "audio"); } }, icon("audio", "16"), "Ouvir áudio")),
    lockNote(t.locked));
}

function renderLesson(l) {
  const li = el("li", { class: `item${l.locked ? " bloqueado" : ""}`, id: `aula-${l.id}` },
    el("p", { class: "item-titulo" }, l.title),
    (l.description || l.duration_min) && el("p", { class: "item-det" },
      [l.description, l.duration_min ? `${l.duration_min} min` : null].filter(Boolean).join(" · ")),
    lockNote(l.locked));
  if (!l.locked && l.youtube_id) {
    const box = el("div", { class: "video" });
    box.append(el("button", {
      type: "button", "aria-label": `Assistir: ${l.title}`,
      onclick: () => box.replaceChildren(el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${l.youtube_id}?autoplay=1&rel=0&modestbranding=1`,
        title: l.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true,
      })),
    }, el("img", { src: `https://i.ytimg.com/vi/${l.youtube_id}/hqdefault.jpg`, alt: "", loading: "lazy" }), icon("video", "32")));
    li.append(box);
  }
  return li;
}

function readToggle(r) {
  const paint = () => button.replaceChildren(...(r.read ? [icon("check", "16"), "Lida"] : ["Marcar como lida"]));
  const button = el("button", {
    type: "button", class: "btn btn-linha btn-pequeno lida", "aria-pressed": String(Boolean(r.read)),
    onclick: async () => {
      button.disabled = true;
      const { error } = r.read
        ? await sb.from("reading_progress").delete().eq("reading_id", r.id).eq("profile_id", me.id)
        : await sb.from("reading_progress").insert({ reading_id: r.id, profile_id: me.id });
      button.disabled = false;
      if (error) return alert(authMessage(error));
      r.read = !r.read;
      button.setAttribute("aria-pressed", String(r.read));
      paint();
    },
  });
  paint();
  return button;
}

function renderReading(r) {
  return el("li", { class: `item${r.locked ? " bloqueado" : ""}`, id: `leitura-${r.id}` },
    el("p", { class: "item-titulo" }, el("span", { class: "item-autor" }, r.author), " · ", el("cite", {}, r.title)),
    [r.excerpt, r.note].some(Boolean) && el("p", { class: "item-det" }, [r.excerpt, r.note].filter(Boolean).join(" · ")),
    r.locked !== "subgrau" && el("div", { class: "item-acoes" },
      !r.locked && r.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", r.pdf_path) }, icon("arquivo", "16"), "Abrir PDF"),
      !r.locked && r.url && el("a", { class: "btn btn-linha btn-pequeno", href: r.url, target: "_blank", rel: "noopener" }, icon("seta-fora", "16"), r.pdf_path ? "Link" : "Abrir PDF"),
      readToggle(r)),
    !r.locked && r.audio_path && playerLeitura({ bucket: "textos", path: r.audio_path, rotulo: "Leitura em voz alta" }),
    !r.locked && renderNotes(r),
    !r.locked && r.file_locked && lockNote("assinatura"),
    lockNote(r.locked));
}
