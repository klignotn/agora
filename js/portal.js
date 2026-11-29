// Portal do membro: onde estou, o que fazer este mês, próximo encontro e o estudo do grau.
import {
  authMessage, avatar, el, formatDate, formatDateTime, GRADE_COLUMNS, gradeLabel, gravura, icon, openFile, requireSession, sb, sealCard, setGradeAccent, toast, todayBR,
} from "./sb.js";
import { dateParts, describeMeeting, HORA } from "./agenda.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const DISCORD = "https://discord.com/invite/agoraobscur";

let me, grades, meetings, current, rel, reqs, reviews;

// ---------- Utilidades ----------

function assinarHref() {
  return `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;
}

const futureMeetings = () => meetings.filter((m) => m.date > todayBR());

/** "qua., 23 de dezembro" */
function longDate(iso) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "long" })
    .format(new Date(`${iso}T12:00:00-03:00`));
}

function storage(fn) {
  try { return fn(window.localStorage); } catch { return null; }
}

/** Registra que a pessoa abriu o texto do mês (medida de engajamento). */
function logOpen(textId, kind) {
  sb.rpc("log_text_open", { p_text: textId, p_kind: kind }).then(() => {}, () => {});
}

/**
 * Compara o grau e o subgrau de agora com os da última visita. Se avançou, devolve o aviso
 * de conclusão (com animação discreta) e grava a posição nova.
 */
function renderProgressNews(grade, sub) {
  const key = `agora:visto:${me.id}`;
  const now = { level: me.grade_level, sub: sub?.position ?? 1 };
  const before = storage((s) => JSON.parse(s.getItem(key) || "null"));
  storage((s) => s.setItem(key, JSON.stringify(now)));
  if (!before) return null;
  const subiuGrau = now.level > before.level;
  const novoSub = now.level === before.level && now.sub > before.sub;
  if (!subiuGrau && !novoSub) return null;
  justCompleted = novoSub ? before.sub : null;
  const nome = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)} · ${grade.name}`;
  const box = el("section", { class: "concluido", role: "status" },
    icon(subiuGrau ? GRADE_ICONS[me.grade_level] : "check", "24"),
    el("p", {}, subiuGrau
      ? `Você subiu para o ${nome}. As leituras, a prática e a nova dupla já estão aqui.`
      : `Subgrau ${before.level}.${before.sub} concluído. Começa agora o ${now.level}.${now.sub} · ${sub?.name ?? ""}.`),
    el("button", { type: "button", class: "link", "aria-label": "Fechar", onclick: () => box.remove() }, icon("fechar")));
  return box;
}
let justCompleted = null;
const GRADE_ICONS = ["oitava", "lua", "mercurio", "venus", "sol", "marte", "jupiter", "saturno", "oitava"];

function lockNote(reason) {
  if (reason === "assinatura") {
    return el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref() }, "disponível com a assinatura"));
  }
  if (reason === "subgrau") return el("p", { class: "cadeado" }, icon("cadeado", "16"), "abre com o subgrau");
  return null;
}

// ---------- Tela ----------

function render() {
  const grade = current.grade;
  const subs = current.subgrades;
  const sub = subs.find((s) => s.position === current.subgrade);

  const blocos = [];
  const welcome = renderWelcome();
  if (welcome) blocos.push(welcome);
  const news = renderProgressNews(grade, sub);
  if (news) blocos.push(news);

  blocos.push(el("div", { class: "inicio" },
    el("div", { class: "inicio-principal" },
      renderHere(grade, subs, sub),
      renderToReview(),
      renderMonth(grade, sub),
      renderPair(grade),
      renderNextMeeting(),
      renderHowItWorks()),
    el("aside", { class: "inicio-lado", "aria-label": "Gravura do grau e cartão de selos" }, gravura(me.grade_level), sealCard(grades, me.grade_level, 128))));

  blocos.push(renderStudy());
  app.replaceChildren(...blocos);
}

function renderWelcome() {
  const key = `agora:boas-vindas:${me.id}`;
  if (storage((s) => s.getItem(key))) return null;
  const box = el("section", { class: "boas-vindas", "aria-label": "Boas-vindas" },
    el("div", {},
      el("p", { class: "boas-vindas-titulo" }, "Boas-vindas à Ágora."),
      el("p", {}, "Em “Este mês” estão a leitura, a prática e a pergunta do momento; os encontros são sempre às 21h, horário de Brasília."),
      el("p", {}, "Se tiver dúvida sobre graus, selos ou a prova, abra “Como funciona”.")),
    el("button", {
      type: "button", class: "link", "aria-label": "Fechar as boas-vindas",
      onclick: () => { storage((s) => s.setItem(key, "1")); box.remove(); },
    }, icon("fechar"), el("span", { class: "sr-only" }, "Fechar")));
  return box;
}

function renderHere(grade, subs, sub) {
  const name = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)} · ${grade.name}`;
  const box = el("section", { class: "aqui", "aria-labelledby": "t-aqui" },
    el("p", { class: "rotulo" }, "Você está aqui"),
    el("h1", { id: "t-aqui" }, name),
    sub && el("p", { class: "aqui-subgrau" }, `Subgrau ${me.grade_level}.${sub.position} · ${sub.name}, ${sub.meaning.toLowerCase()}`),
    grade.description && el("p", { class: "aqui-objetivo prosa" }, grade.description));

  if (subs.length) {
    const cur = current.subgrade ?? 1;
    const next = futureMeetings()[0];
    const nextSeal = futureMeetings().find((m) => /selo|oitava/i.test(m.name));
    const caption = cur < 4
      ? (next ? `Etapa ${cur} de 4 · próxima etapa em ${dateParts(next.date).curta}` : `Etapa ${cur} de 4`)
      : (nextSeal ? `Etapa 4 de 4 · próximo selo em ${dateParts(nextSeal.date).curta}` : "Etapa 4 de 4");
    box.append(el("div", { class: "progresso" },
      el("ol", { "aria-label": caption }, subs.map((s) => el("li", {
        class: s.position < cur ? `feito${s.position === justCompleted ? " recem-feito" : ""}` : s.position === cur ? "atual" : "",
        title: `${me.grade_level}.${s.position} · ${s.name}`,
      }))),
      el("p", { class: "progresso-legenda" }, caption)));
  }
  if (reqs?.next) box.append(renderRequirements());
  return box;
}

/** O que falta para o próximo grau (subida automática na data do selo). */
function renderRequirements() {
  const n = reqs.next;
  const nome = n.level === 8 ? n.name : `${gradeLabel(n.level)} · ${n.name}`;
  const quando = reqs.next_date ? ` em ${dateParts(reqs.next_date).curta}` : "";
  return el("div", { class: "falta" },
    el("p", { class: "falta-titulo" }, reqs.ready
      ? `Tudo pronto para subir ao ${nome}${quando}.`
      : `Para subir ao ${nome}${quando}:`),
    el("ul", { class: "falta-lista" }, reqs.items.map((i) => el("li", { class: i.done ? "feito" : "" },
      icon(i.done ? "check" : "pendente", "16"),
      el("span", {}, i.label, el("span", { class: "falta-det" }, ` · ${i.detail}`))))),
    el("p", { class: "ajuda" }, "A subida é automática na data do selo para quem cumpriu tudo."));
}

/** Provas atribuídas para ler (avaliadores). */
function renderToReview() {
  const abertas = reviews.filter((r) => !r.verdict);
  if (!abertas.length) return null;
  const prazo = abertas.map((r) => r.due_at).sort()[0];
  return el("section", { class: "bloco aviso-avaliar", "aria-label": "Provas para ler" },
    icon("ler", "24"),
    el("div", {},
      el("p", { class: "tarefa-verbo" }, "Avaliar"),
      el("p", {}, `${abertas.length} ${abertas.length === 1 ? "prova espera" : "provas esperam"} a sua leitura. Prazo mais próximo: ${formatDate(prazo)}.`),
      el("a", { class: "link link-ouro", href: "avaliar.html" }, "Ler e avaliar", icon("seta", "16"))));
}

function renderMonth(grade, sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const text = current.texts.find((t) => inSub(t));
  const centrals = current.readings.filter((r) => inSub(r) && r.layer === "central");
  const central = centrals.find((r) => !r.read) ?? centrals[0];
  const anchor = sub ? `#sub-${me.grade_level}-${sub.position}` : "#estudo";

  const ler = [text && [text.code, text.title].filter(Boolean).join(" · "),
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
    el("h2", { id: "t-mes" }, "Este mês"),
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

// ---------- Sua dupla (irmão de selo) e padrinho ----------

function renderPair(grade) {
  const section = el("section", { class: "bloco dupla", id: "dupla", "aria-labelledby": "t-dupla" },
    el("h2", { id: "t-dupla" }, "Sua dupla"));
  const d = rel?.dupla;

  if (!d) {
    section.append(el("p", { class: "vazio-proximo" },
      me.grade_level === 0
        ? "A dupla de estudo começa no Grau I: na entrada, a Ágora sorteia um irmão ou irmã de selo entre quem entrou com você."
        : "Sua dupla é sorteada entre quem entrou no grau com você. Assim que o sorteio sair, ela aparece aqui."));
  } else {
    section.append(
      el("ul", { class: "dupla-membros" }, (d.membros ?? []).map((m) => el("li", {},
        avatar(m, "m"),
        el("div", {},
          el("p", { class: "dupla-nome" }, m.nickname ? `${m.nickname} · ${m.name}` : m.name),
          el("p", { class: "dupla-estado" }, m.checked_this_week ? [icon("check", "16"), "marcou a conversa desta semana"] : "ainda não marcou a conversa desta semana"))))),
      renderPairDay(d),
      el("div", { class: "dupla-acoes" },
        d.checked_this_week
          ? el("p", { class: "tag tag-ok" }, icon("check", "16"), "Conversa desta semana registrada")
          : el("button", {
            type: "button", class: "btn", onclick: async (e) => {
              e.currentTarget.disabled = true;
              const { error } = await sb.rpc("seal_checkin", { p_group: d.group_id });
              if (error) { e.currentTarget.disabled = false; return toast(authMessage(error), "erro"); }
              d.checked_this_week = true; d.my_checkins += 1;
              toast("Conversa desta semana registrada.");
              section.replaceWith(renderPair(grade));
            },
          }, "Conversamos esta semana"),
        d.open_swap
          ? el("p", { class: "ajuda" }, "Pedido de troca enviado à equipe.")
          : el("button", { type: "button", class: "link", onclick: () => openSwap(d, () => section.replaceWith(renderPair(grade))) }, "Pedir troca")),
      grade.min_checkins > 0 ? el("p", { class: "ajuda" },
        `Neste grau, as conversas semanais contam como prática: ${Math.min(d.my_checkins, grade.min_checkins)} de ${grade.min_checkins}.`) : "");
  }

  // Padrinho ou madrinha
  const p = rel?.padrinho;
  section.append(el("div", { class: "padrinho" },
    p ? [avatar(p, "s"), el("p", {}, "Padrinho ou madrinha: ", el("strong", {}, p.nickname || p.name))]
      : el("p", { class: "ajuda" }, "Você ainda não tem padrinho ou madrinha. A equipe indica alguém, ou ",
        el("a", { href: "perfil.html#convites" }, "use um código de convite"), ".")));
  return section;
}

function renderPairDay(d) {
  const box = el("div", { class: "dupla-dia" });
  const view = () => box.replaceChildren(
    icon("calendario", "16"),
    el("span", {}, d.meeting_day ? `Conversa semanal: ${d.meeting_day}` : "Combinem um dia para a conversa semanal."),
    el("button", { type: "button", class: "link link-ouro", onclick: edit }, d.meeting_day ? "mudar" : "combinar dia"));
  const edit = () => {
    const input = el("input", { type: "text", maxlength: "60", value: d.meeting_day ?? "", placeholder: "ex.: quarta, 20h", "aria-label": "Dia da conversa semanal" });
    const form = el("form", { class: "dupla-dia-form", onsubmit: async (e) => {
      e.preventDefault();
      const { error } = await sb.rpc("set_seal_day", { p_group: d.group_id, p_day: input.value });
      if (error) return toast(authMessage(error), "erro");
      d.meeting_day = input.value.trim() || null;
      toast("Dia da conversa salvo.");
      view();
    } }, input, el("button", { type: "submit", class: "btn btn-pequeno" }, "Salvar"),
    el("button", { type: "button", class: "link", onclick: view }, "cancelar"));
    box.replaceChildren(form);
    input.focus();
  };
  view();
  return box;
}

function openSwap(d, done) {
  const reason = el("textarea", { id: "troca-motivo", maxlength: "2000", placeholder: "Opcional. Só a equipe lê." });
  const dlg = el("dialog", {},
    el("form", { method: "dialog", class: "dialogo", onsubmit: async (e) => {
      e.preventDefault();
      const { error } = await sb.rpc("request_seal_swap", { p_group: d.group_id, p_reason: reason.value });
      if (error) return toast(authMessage(error), "erro");
      d.open_swap = true;
      dlg.close();
      toast("Pedido de troca enviado à equipe.");
      done();
    } },
    el("h2", {}, "Pedir troca de dupla"),
    el("p", { class: "secundario" }, "A equipe recebe o pedido e sorteia ou indica outra dupla. A outra pessoa não vê o motivo."),
    el("div", {}, el("label", { for: "troca-motivo" }, "Motivo"), reason),
    el("div", { class: "dialogo-acoes" },
      el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
      el("button", { type: "submit", class: "btn" }, "Enviar pedido"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

function renderNextMeeting() {
  const [next, ...rest] = meetings;
  if (!next) {
    return el("section", { class: "bloco", "aria-labelledby": "t-encontro" },
      el("h2", { id: "t-encontro" }, "Próximo encontro"),
      el("p", { class: "secundario" }, "As próximas datas ainda não foram marcadas."));
  }
  return el("section", { class: "bloco encontro", "aria-labelledby": "t-encontro" },
    el("h2", { id: "t-encontro" }, "Próximo encontro"),
    el("p", { class: "encontro-data" }, longDate(next.date)),
    el("p", { class: "encontro-hora" }, `${HORA}, horário de Brasília · ${next.name}`),
    el("p", { class: "secundario prosa" }, describeMeeting(next.name)),
    rest.length > 0 && el("details", { class: "recolhivel" },
      el("summary", {}, "Ver as próximas datas", icon("abrir", "16")),
      el("ul", { class: "lista-filetes datas" }, rest.slice(0, 5).map((m) => el("li", {},
        el("span", { class: "numero" }, formatDate(m.date)), el("span", {}, m.name))))));
}

function renderHowItWorks() {
  const qa = [
    ["O que é um grau?", "Uma etapa do percurso, com cerca de três meses de leituras, uma prática e uma roda por mês. São sete graus, da Lua a Saturno, e a Oitava."],
    ["O que é um subgrau?", "Cada grau tem quatro subgraus, um por lua cheia. A cada lua cheia abre o subgrau seguinte, com um novo texto e uma nova leitura central."],
    ["O que é um selo?", "O encontro que marca a passagem de um grau para o seguinte, nos solstícios e equinócios. Nele, quem cumpriu os requisitos recebe a senha do novo grau."],
    ["Como se sobe de grau?", "Você entrega a prova do grau, uma monografia curta. Dois membros sorteados leem e respondem “passa” ou “ainda não”, com perguntas. Com “passa”, você sobe no selo seguinte; com “ainda não”, tenta de novo no próximo, sem punição."],
    ["O que são as três camadas de leitura?", "A leitura central é para todos e é a base da roda. A complementar amplia o tema; o aprofundamento traz um texto mais difícil ou acadêmico. Essas duas são opcionais."],
  ];
  return el("section", { class: "bloco", "aria-label": "Como funciona" },
    el("details", { class: "recolhivel como-funciona" },
      el("summary", {}, el("span", { class: "como-titulo" }, "Como funciona"), icon("abrir", "16")),
      el("dl", {}, qa.map(([q, a]) => el("div", {}, el("dt", {}, q), el("dd", {}, a))))));
}

// ---------- Estudo do grau ----------

function renderStudy() {
  const section = el("section", { class: "bloco estudo", id: "estudo", "aria-labelledby": "t-estudo" },
    el("h2", { id: "t-estudo" }, "Estudo do grau"));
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
  area.replaceChildren(el("p", { class: "secundario" }, "Carregando…"));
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
  if (g.texts.length) parts.push(el("div", {}, el("h3", { class: "rotulo" }, "Textos da Ágora"), el("ul", { class: "itens" }, g.texts.map(renderText))));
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
  return el("li", { class: `item${t.locked ? " bloqueado" : ""}` },
    el("p", { class: "item-titulo" }, [t.code, t.title].filter(Boolean).join(" · ")),
    t.summary && el("p", { class: "item-det" }, t.summary),
    !t.locked && (t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); logOpen(t.id, "pdf"); } }, icon("arquivo", "16"), "Ler PDF"),
      t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); logOpen(t.id, "audio"); } }, icon("audio", "16"), "Ouvir áudio")),
    lockNote(t.locked));
}

function renderLesson(l) {
  const li = el("li", { class: `item${l.locked ? " bloqueado" : ""}` },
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
  return el("li", { class: `item${r.locked ? " bloqueado" : ""}` },
    el("p", { class: "item-titulo" }, el("span", { class: "item-autor" }, r.author), " · ", el("cite", {}, r.title)),
    [r.excerpt, r.note].some(Boolean) && el("p", { class: "item-det" }, [r.excerpt, r.note].filter(Boolean).join(" · ")),
    r.locked !== "subgrau" && el("div", { class: "item-acoes" },
      !r.locked && r.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", r.pdf_path) }, icon("arquivo", "16"), "Abrir PDF"),
      !r.locked && r.url && el("a", { class: "btn btn-linha btn-pequeno", href: r.url, target: "_blank", rel: "noopener" }, icon("seta-fora", "16"), r.pdf_path ? "Link" : "Abrir PDF"),
      readToggle(r)),
    !r.locked && r.file_locked && lockNote("assinatura"),
    lockNote(r.locked));
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  const [p, g, m] = await Promise.all([
    sb.rpc("my_profile"),
    sb.from("grades").select(GRADE_COLUMNS).order("level"),
    sb.from("meetings").select("date, name").gte("date", todayBR()).order("date").limit(8),
  ]);
  for (const r of [p, g, m]) if (r.error) throw r.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data;
  setGradeAccent(me.grade_level);
  grades = g.data;
  meetings = m.data;
  const [c, r, q, v] = await Promise.all([
    sb.rpc("grade_content", { p_level: me.grade_level }),
    sb.rpc("my_relationships"),
    sb.rpc("my_requirements"),
    sb.rpc("my_reviews"),
  ]);
  if (c.error) throw c.error;
  current = c.data;
  rel = r.data ?? null;
  reqs = q.data ?? null;
  reviews = v.data ?? [];
  if (me.reviewer_volunteer || reviews.length) document.getElementById("nav-avaliar").hidden = false;
  render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
