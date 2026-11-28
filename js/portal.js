// Portal do membro: grau atual, subgraus, encontros, aulas, textos e leituras.
import {
  authMessage, el, formatDate, formatDateTime, GRADE_COLUMNS, gradeLabel, openFile, requireSession, sb, sealCard, todayBR,
} from "./sb.js";

const app = document.getElementById("app");
await requireSession();

document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

// ---------- Carga inicial ----------

let me, grades, meetings, current;
try {
  const today = todayBR();
  const [p, g, m] = await Promise.all([
    sb.rpc("my_profile"),
    sb.from("grades").select(GRADE_COLUMNS).order("level"),
    sb.from("meetings").select("date, name").gte("date", today).order("date").limit(8),
  ]);
  for (const r of [p, g, m]) if (r.error) throw r.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data;
  grades = g.data;
  meetings = m.data;

  const c = await sb.rpc("grade_content", { p_level: me.grade_level });
  if (c.error) throw c.error;
  current = c.data;
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}

// ---------- Tela ----------

function assinarHref() {
  const q = new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" });
  return `assinar.html?${q}`;
}

function render() {
  const grade = current.grade;
  const subs = current.subgrades;
  const sub = subs.find((s) => s.position === current.subgrade);
  const gradeName = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)} · ${grade.name}`;

  const heroi = el("section", { class: "heroi" },
    el("div", { class: "cartao-selos" }, sealCard(grades, me.grade_level)),
    el("p", { class: "ola" }, `Olá, ${me.nickname || (me.name || "").split(" ")[0] || "membro"}. Você está no`),
    el("h1", {}, gradeName),
    el("p", { class: "sentido" }, [grade.meaning, grade.sphere].filter(Boolean).join(" · ")),
    sub && el("p", { class: "subgrau" },
      `Subgrau ${me.grade_level}.${sub.position} · `, el("b", {}, sub.name), ` (${sub.meaning})`),
  );

  const blocos = [heroi];

  if (!me.subscribed) {
    const texto = me.grade_level >= 2
      ? [el("strong", {}, "Sua assinatura não está ativa. "),
        `O conteúdo do ${gradeLabel(me.grade_level)} fica bloqueado até ela voltar. Se você já assina, confira se a conta usa o mesmo e-mail da assinatura.`]
      : [el("strong", {}, "Os Graus 0 e I são grátis. "),
        "A assinatura libera todas as aulas, os PDFs das leituras e, do Grau II em diante, a escada inteira. Se você já assina, use na conta o mesmo e-mail da assinatura."];
    blocos.push(el("div", { class: "aviso" },
      el("p", {}, texto),
      el("a", { class: "btn btn-pequeno", href: assinarHref() }, "Assinar")));
  }

  // Neste mês: prática, passo do subgrau, pergunta do diário e a prova do próximo selo.
  const mes = [
    sub?.practice_step && ["Passo desta lua", sub.practice_step],
    grade.practice && ["Prática do grau", grade.practice],
    grade.journal_question && ["Pergunta para o diário", grade.journal_question],
    grade.seal_proof && ["Prova do próximo selo", grade.seal_proof],
  ].filter(Boolean);
  if (mes.length) {
    blocos.push(el("section", { class: "bloco", "aria-labelledby": "t-mes" },
      el("h2", { id: "t-mes" }, "Neste mês"),
      el("dl", { class: "mes" }, mes.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))),
      el("p", { class: "ajuda", style: "margin-top:.75rem" },
        el("a", { href: "perfil.html#diario" }, "Abrir o diário"), " · ",
        el("a", { href: "perfil.html#requisitos" }, "Ver o que falta para o próximo grau"))));
  }

  blocos.push(renderEncontros());

  const conteudo = el("section", { class: "bloco", "aria-labelledby": "t-estudo" },
    el("h2", { id: "t-estudo" }, "Estudo"));
  if (me.grade_level > 0) {
    const nav = el("div", { class: "graus", role: "group", "aria-label": "Escolha o grau" });
    for (let l = 0; l <= me.grade_level; l++) {
      nav.append(el("button", {
        type: "button", "data-level": l, "aria-pressed": l === me.grade_level ? "true" : "false",
        onclick: () => openGrade(l, nav, area),
      }, gradeLabel(l)));
    }
    conteudo.append(nav);
  }
  const area = el("div", {});
  area.append(renderGrade(current, true));
  conteudo.append(area);
  blocos.push(conteudo);

  app.replaceChildren(...blocos);
}

async function openGrade(level, nav, area) {
  for (const b of nav.querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.level) === level));
  if (level === me.grade_level) return area.replaceChildren(renderGrade(current, true));
  area.replaceChildren(el("p", { class: "vazio" }, "Carregando…"));
  const { data, error } = await sb.rpc("grade_content", { p_level: level });
  area.replaceChildren(error ? el("p", { class: "erro" }, authMessage(error)) : renderGrade(data, false));
}

function renderEncontros() {
  const itens = [
    ...meetings.map((m) => ({ at: `${m.date}T21:00:00-03:00`, title: m.name, meta: "Sempre às 21h, horário de Brasília" })),
    ...current.debates.map((d) => ({
      at: d.starts_at, title: d.title,
      meta: d.locked === "assinatura" ? "Para assinantes" : [d.location, d.description].filter(Boolean).join(" · "),
      link: d.link,
    })),
  ].sort((a, b) => new Date(a.at) - new Date(b.at)).slice(0, 6);

  return el("section", { class: "bloco", "aria-labelledby": "t-encontros" },
    el("h2", { id: "t-encontros" }, "Próximos encontros"),
    itens.length
      ? el("ul", { class: "lista" }, itens.map((i) => el("li", {},
        el("div", {}, el("strong", {}, i.title), i.meta && el("span", { class: "meta" }, i.meta)),
        el("div", { style: "text-align:right" },
          el("time", { datetime: i.at }, formatDateTime(i.at)),
          i.link && el("div", {}, el("a", { href: i.link, target: "_blank", rel: "noopener", class: "ajuda" }, "Entrar na sala"))))))
      : el("p", { class: "vazio" }, "As próximas datas ainda não foram marcadas."));
}

// ---------- Conteúdo de um grau ----------

function renderGrade(data, isCurrent) {
  const box = el("div", {});
  if (data.grade.description) box.append(el("p", { class: "ajuda", style: "margin-bottom:1.25rem" }, data.grade.description));
  const g = data.grade;
  const sobre = [
    g.word && ["Palavra do selo", `${g.word} (${g.word_meaning})`],
    g.vice && ["Devolve ao atravessar", g.vice],
    g.office && ["O grau abre", g.office],
    g.dante && ["Fio fixo · Dante", g.dante],
    g.agrippa && ["Fio fixo · Agrippa, Filosofia Oculta", g.agrippa],
  ].filter(Boolean);
  if (sobre.length) box.append(el("dl", { class: "mes sobre-grau" }, sobre.map(([k, v]) => el("div", {}, el("dt", {}, k), el("dd", {}, v)))));

  const groups = new Map(); // subgrau (ou 0 = grau todo) → itens
  const add = (kind, item) => {
    const key = item.subgrade_position ?? 0;
    if (!groups.has(key)) groups.set(key, { texts: [], lessons: [], readings: [] });
    groups.get(key)[kind].push(item);
  };
  for (const t of data.texts) add("texts", t);
  for (const l of data.lessons) add("lessons", l);
  for (const r of data.readings) add("readings", r);

  const nothing = !data.texts.length && !data.lessons.length && !data.readings.length;

  if (groups.has(0)) box.append(renderGroupBody(groups.get(0)));

  if (data.subgrades.length) {
    // Próximas luas cheias: cada uma abre o subgrau seguinte.
    const today = todayBR();
    const future = meetings.filter((m) => m.date > today);
    for (const s of data.subgrades) {
      const cur = data.subgrade ?? 4;
      const state = !isCurrent || s.position < cur ? "concluído" : s.position === cur ? "atual" : "fechado";
      const opensAt = state === "fechado" ? future[s.position - cur - 1]?.date : null;
      const items = groups.get(s.position);
      const det = el("details", { class: `etapa${state === "fechado" ? " fechada" : ""}`, open: state === "atual" },
        el("summary", {},
          el("span", { class: "num" }, `${data.grade.level}.${s.position}`),
          el("span", { class: "nome" }, s.name),
          el("span", { class: "tradu" }, s.meaning),
          el("span", { class: `estado${state === "atual" ? " atual" : ""}` },
            state === "fechado" ? (opensAt ? `abre em ${formatDate(opensAt)}` : "abre numa próxima lua") : state)),
        el("div", { class: "etapa-corpo" },
          items ? renderGroupBody(items) : el("p", { class: "vazio" }, state === "fechado"
            ? "O conteúdo deste subgrau aparece aqui quando ele abrir."
            : "Conteúdo em preparação.")));
      box.append(det);
    }
  } else if (nothing) {
    box.append(el("p", { class: "vazio" }, "O conteúdo deste grau está em preparação."));
  }
  return box;
}

function renderGroupBody(g) {
  const parts = [];
  if (g.texts.length) parts.push(el("div", {}, el("h3", {}, "Textos da Ágora"), el("ul", { class: "itens" }, g.texts.map(renderText))));
  if (g.lessons.length) parts.push(el("div", {}, el("h3", {}, "Aulas"), el("ul", { class: "itens" }, g.lessons.map(renderLesson))));
  if (g.readings.length) {
    const layers = [["central", "Leitura central"], ["complementar", "Complementar"], ["aprofundamento", "Aprofundamento (opcional)"]];
    const wrap = el("div", {}, el("h3", {}, "Leituras"));
    for (const [key, label] of layers) {
      const rs = g.readings.filter((r) => r.layer === key);
      if (!rs.length) continue;
      wrap.append(el("p", { class: "camada" }, label), el("ul", { class: "itens" }, rs.map(renderReading)));
    }
    parts.push(wrap);
  }
  const box = el("div", { class: "etapa-corpo", style: "padding:0" });
  box.append(...parts);
  return box;
}

function lockNote(reason) {
  if (reason === "assinatura") {
    return el("p", { class: "cadeado" }, "🔒 Para assinantes ·", el("a", { href: assinarHref() }, "assinar"));
  }
  if (reason === "subgrau") return el("p", { class: "cadeado" }, "🔒 Libera quando o subgrau abrir");
  return null;
}

function renderText(t) {
  const li = el("li", { class: `item${t.locked ? " bloqueado" : ""}` },
    el("div", { class: "titulo" }, [t.code, t.title].filter(Boolean).join(" · ")),
    t.summary && el("p", { class: "det" }, t.summary),
    lockNote(t.locked));
  if (!t.locked && (t.pdf_path || t.audio_path)) {
    li.append(el("div", { class: "acoes" },
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", t.pdf_path) }, "Ler PDF"),
      t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", t.audio_path) }, "Ouvir áudio")));
  }
  return li;
}

function renderLesson(l) {
  const li = el("li", { class: `item${l.locked ? " bloqueado" : ""}` },
    el("div", { class: "titulo" }, l.title),
    (l.description || l.duration_min) && el("p", { class: "det" },
      [l.description, l.duration_min ? `${l.duration_min} min` : null].filter(Boolean).join(" · ")),
    lockNote(l.locked));
  if (!l.locked && l.youtube_id) {
    const box = el("div", { class: "video" });
    const play = el("button", {
      type: "button", "aria-label": `Assistir: ${l.title}`,
      style: `background-image:url(https://i.ytimg.com/vi/${l.youtube_id}/hqdefault.jpg)`,
      onclick: () => box.replaceChildren(el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${l.youtube_id}?autoplay=1&rel=0&modestbranding=1`,
        title: l.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true,
      })),
    });
    box.append(play);
    li.append(box);
  }
  return li;
}

function readToggle(r) {
  const button = el("button", {
    type: "button", class: `btn btn-pequeno ${r.read ? "" : "btn-linha"}`, "aria-pressed": String(Boolean(r.read)),
    onclick: async () => {
      button.disabled = true;
      const { error } = r.read
        ? await sb.from("reading_progress").delete().eq("reading_id", r.id).eq("profile_id", me.id)
        : await sb.from("reading_progress").insert({ reading_id: r.id, profile_id: me.id });
      button.disabled = false;
      if (error) return alert(authMessage(error));
      r.read = !r.read;
      button.className = `btn btn-pequeno ${r.read ? "" : "btn-linha"}`;
      button.setAttribute("aria-pressed", String(r.read));
      button.textContent = r.read ? "✓ Lida" : "Marcar como lida";
    },
  }, r.read ? "✓ Lida" : "Marcar como lida");
  return button;
}

function renderReading(r) {
  return el("li", { class: `item${r.locked ? " bloqueado" : ""}` },
    el("div", { class: "titulo" }, el("span", { class: "autor" }, r.author), " · ", r.title),
    r.excerpt && el("p", { class: "det" }, r.excerpt),
    r.note && el("p", { class: "det" }, r.note),
    r.locked !== "subgrau" && el("div", { class: "acoes" },
      !r.locked && r.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", r.pdf_path) }, "Abrir PDF"),
      !r.locked && r.url && el("a", { class: "btn btn-linha btn-pequeno", href: r.url, target: "_blank", rel: "noopener" }, r.pdf_path ? "Link" : "Abrir PDF"),
      readToggle(r)),
    !r.locked && r.file_locked && el("p", { class: "cadeado" }, "🔒 PDF para assinantes ·", el("a", { href: assinarHref() }, "assinar")),
    lockNote(r.locked));
}
