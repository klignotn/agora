// Portal: o capítulo "Pessoas e encontros". A dupla (a conversa da semana, o dia, a sala, a agenda e o
// pedido de troca), o padrinho e os afilhados com os três encontros, as monografias para avaliar, o
// próximo encontro da Ágora e o grupo dos assinantes. portal.js carrega o estado e passa a cada função
// o que ela usa.
import { assinarHref, authMessage, avatar, el, formatDate, gradeLabel, icon, sb, toast } from "./sb.js";
import { describeMeeting, DISCORD, HORA, longDate } from "./agenda.js";
import {
  abrirComoFunciona, baixarIcs, descreveHorario, horaCurta, linkGoogleAgenda, nomeSala, PERGUNTA_PADRAO, proximaConversa, quandoCurto, salaAberta, salaValida,
} from "./dupla.js";
import { vazio } from "./ui.js";
import { perguntaDoMes } from "./portal-estado.js";

// ---------- Sua dupla (irmão de selo) ----------

/** ctx: { me, rel } */
export function renderPair(ctx, grade) {
  const { me, rel } = ctx;
  const section = el("section", { class: "bloco dupla", id: "dupla", "aria-labelledby": "t-dupla" },
    el("div", { class: "bloco-topo" },
      el("h2", { id: "t-dupla" }, "Sua dupla"),
      el("button", { type: "button", class: "link link-ouro", onclick: abrirComoFunciona }, "Como funciona")));
  const d = rel?.dupla;
  const redraw = () => section.replaceWith(renderPair(ctx, grade));

  if (!d) {
    section.append(vazio({
      nivel: Math.max(1, me.grade_level),
      texto: me.grade_level === 0
        ? "Sua dupla sai no sorteio de quem entrou junto com você e aparece aqui."
        : "Sua dupla sai no sorteio da turma e aparece aqui.",
      acao: { label: "Como funciona", onclick: abrirComoFunciona },
    }));
    return section;
  }

  section.append(
    el("p", { class: "ajuda dupla-intro" }, "Vinte minutos por semana, entre iguais, sobre a leitura e a prática do mês."),
    el("ul", { class: "dupla-membros" }, (d.membros ?? []).map((m) => el("li", {},
      avatar(m, "m"),
      el("p", { class: "dupla-nome" }, m.nickname ? `${m.nickname} (${m.name})` : m.name)))),
    renderNextTalk(d),
    renderSchedule(d, redraw),
    renderRoom(d, redraw),
    renderCalendar(d, perguntaDoMes()) ?? "");

  const min = grade.min_checkins;
  section.append(el("div", { class: "dupla-acoes" },
    d.checked_this_week
      ? el("p", { class: "tag tag-ok" }, icon("check", "16"), `Conversa desta semana registrada${d.checked_by_name ? ` por ${d.checked_by_name}` : ""}`)
      : el("a", { class: "btn btn-linha btn-pequeno", href: `sessao.html?dupla=${d.group_id}` }, icon("video", "16"), "Entrar na sala"),
    el("a", { class: "btn btn-linha btn-pequeno", href: "conversa.html#dupla" }, "Mensagens da dupla"),
    d.open_swap
      ? el("p", { class: "ajuda" }, "Pedido de troca enviado à equipe.")
      : el("button", { type: "button", class: "link", onclick: () => openSwap(d, redraw) }, "Pedir troca")),
  el("p", { class: "ajuda" }, min > 0
    ? `${Math.min(d.my_checkins, min)} de ${min} conversas para o próximo selo.`
    : `${d.my_checkins} ${d.my_checkins === 1 ? "conversa registrada" : "conversas registradas"} neste grau.`));
  return section;
}

/** "Próxima conversa: quarta, 20h · Entrar na sala" (em destaque de 10 min antes a 30 min depois). */
export function renderNextTalk(d) {
  const prox = proximaConversa(d);
  if (!prox) return el("p", { class: "dupla-proxima secundario" }, "Escolham o dia da conversa: terça ou sábado, às 21h.");
  const aberta = salaAberta(prox);
  return el("div", { class: `dupla-proxima${aberta ? " agora" : ""}` },
    icon("calendario", "16"),
    el("p", {}, "Próxima conversa: ", el("strong", {}, `${quandoCurto(prox)}, ${horaCurta(d.time_local)}`)),
    el("a", { class: `btn btn-pequeno${aberta ? "" : " btn-linha"}`, href: `sessao.html?dupla=${d.group_id}` },
      icon("video", "16"), aberta ? "Entrar na sala agora" : "Entrar na sala"));
}

function renderSchedule(d, redraw) {
  const box = el("div", { class: "dupla-linha" });
  const recente = d.schedule_at && Date.now() - new Date(d.schedule_at).getTime() < 14 * 86400000;
  const view = () => box.replaceChildren(
    el("p", {}, el("span", { class: "rotulo" }, "Horário"), " ",
      descreveHorario(d) ? `${[0, 6].includes(d.weekday) ? "todo" : "toda"} ${descreveHorario(d)}` : "não combinado",
      !d.schedule_by_me && recente && d.schedule_by_name
        ? el("span", { class: "ajuda" }, `, alterado por ${d.schedule_by_name} em ${formatDate(d.schedule_at)}`) : null),
    el("button", { type: "button", class: "link link-ouro", onclick: edit }, descreveHorario(d) ? "Mudar o dia" : "Escolher o dia"));
  // A conversa é sempre às 21h (Brasília); a dupla escolhe terça ou sábado.
  const edit = () => {
    const opcoes = [[2, "Toda terça, 21h"], [6, "Todo sábado, 21h"]].map(([v, label]) => el("label", { class: "opcao" },
      el("input", { type: "radio", name: "dupla-dia", value: v, checked: d.weekday === v }), label));
    box.replaceChildren(el("form", { class: "dupla-form dupla-form-dia", onsubmit: async (e) => {
      e.preventDefault();
      const escolha = box.querySelector("input[name=dupla-dia]:checked");
      if (!escolha) return toast("Escolha terça ou sábado.", "erro");
      const dia = Number(escolha.value);
      const { error } = await sb.rpc("set_seal_schedule", { p_group: d.group_id, p_weekday: dia, p_time: "21:00" });
      if (error) return toast(authMessage(error), "erro");
      Object.assign(d, { weekday: dia, time_local: "21:00", schedule_by_me: true, schedule_at: new Date().toISOString() });
      toast("Dia salvo. A dupla vê a mudança no portal.");
      redraw();
    } },
    el("fieldset", {}, el("legend", {}, "Dia da conversa (horário de Brasília)"), opcoes),
    el("div", { class: "dupla-form-acoes" },
      el("button", { type: "submit", class: "btn btn-pequeno" }, "Salvar"),
      el("button", { type: "button", class: "link", onclick: view }, "Cancelar"))));
    box.querySelector("input[name=dupla-dia]").focus();
  };
  view();
  return box;
}

function renderRoom(d, redraw) {
  const box = el("div", { class: "dupla-linha" });
  const view = () => box.replaceChildren(
    el("p", {}, el("span", { class: "rotulo" }, "Sala"), " ",
      d.call_url ? `aqui no site, ou o link de vocês (${nomeSala(d.call_url)})` : "aqui no site, por vídeo direto entre vocês"),
    el("button", { type: "button", class: "link link-ouro", onclick: edit }, d.call_url ? "Trocar o link" : "Usar outro serviço"));
  const edit = () => {
    const input = el("input", { id: "dupla-sala", type: "url", inputmode: "url", placeholder: "https://meet.google.com/abc-defg-hij", value: d.call_url ?? "" });
    const msg = el("p", { class: "erro", role: "alert", hidden: true });
    const auto = window.AGORA_CONFIG?.dailyRooms
      ? el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
        const botao = e.currentTarget;
        botao.disabled = true;
        try {
          const { data: { session } } = await sb.auth.getSession();
          const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/criar-sala`, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ group_id: d.group_id }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Não foi possível criar a sala.");
          d.call_url = data.url;
          toast("Sala criada.");
          redraw();
        } catch (err) { msg.textContent = err.message; msg.hidden = false; botao.disabled = false; }
      } }, "Criar sala automaticamente")
      : null;
    box.replaceChildren(el("form", { class: "dupla-form dupla-form-sala", onsubmit: async (e) => {
      e.preventDefault();
      const url = input.value.trim();
      if (url && !salaValida(url)) {
        msg.textContent = "Use um link do Google Meet, Zoom, Whereby ou Daily, começando com https://.";
        msg.hidden = false;
        return;
      }
      const { error } = await sb.rpc("set_seal_room", { p_group: d.group_id, p_url: url });
      if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
      d.call_url = url || null;
      toast(url ? "Sala salva. O link vale para todas as semanas." : "Link da sala apagado.");
      redraw();
    } },
    el("p", { class: "ajuda" }, "A dupla já tem uma sala aqui no site. Se preferirem outro serviço (Google Meet, Zoom), um de vocês cria a sala uma vez e cola o link aqui: ele aparece como opção dentro da sala, todas as semanas."),
    el("div", { class: "item-acoes" },
      el("a", { class: "btn btn-linha btn-pequeno", href: "https://meet.google.com/new", target: "_blank", rel: "noopener" }, "Criar sala no Google Meet", icon("seta-fora", "16")),
      auto),
    el("label", { for: "dupla-sala" }, "Cole aqui o link da sala"), input, msg,
    el("div", { class: "dupla-form-acoes" },
      el("button", { type: "submit", class: "btn btn-pequeno" }, "Salvar"),
      el("button", { type: "button", class: "link", onclick: view }, "Cancelar"))));
    input.focus();
  };
  view();
  return box;
}

/** Botões de agenda da conversa; a pergunta do diário do grau vai na descrição do evento. */
function renderCalendar(d, perguntaDoGrau) {
  if (!descreveHorario(d)) return null;
  const pergunta = perguntaDoGrau || PERGUNTA_PADRAO;
  return el("div", { class: "dupla-linha" },
    el("p", {}, el("span", { class: "rotulo" }, "Agenda")),
    el("div", { class: "item-acoes" },
      el("a", { class: "btn btn-linha btn-pequeno", href: linkGoogleAgenda(d, pergunta), target: "_blank", rel: "noopener" }, "Google Agenda", icon("seta-fora", "16")),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => baixarIcs(d, pergunta) }, "Baixar .ics (outras agendas)")));
}

function openSwap(d, done) {
  const dlg = el("dialog", {},
    el("form", { method: "dialog", class: "dialogo", onsubmit: async (e) => {
      e.preventDefault();
      const { error } = await sb.rpc("request_seal_swap", { p_group: d.group_id, p_reason: "" });
      if (error) return toast(authMessage(error), "erro");
      d.open_swap = true;
      dlg.close();
      toast("Pedido de troca enviado à equipe.");
      done();
    } },
    el("h2", {}, "Pedir troca de dupla"),
    el("p", { class: "secundario" }, "A equipe sorteia ou indica outra dupla. Não precisa explicar o motivo, e a outra pessoa não é avaliada por isso."),
    el("div", { class: "dialogo-acoes" },
      el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
      el("button", { type: "submit", class: "btn" }, "Pedir troca"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

// ---------- Padrinho (e afilhados) no Grau I ----------

/** Datas sugeridas dos três encontros, a partir do início do vínculo e do calendário (allMeetings). */
export function sponsorPlan(since, allMeetings) {
  const desde = since.slice(0, 10);
  const porta = allMeetings.find((m) => m.date >= desde && /porta de prata/i.test(m.name))?.date;
  const selo = allMeetings.find((m) => m.date > (porta ?? desde) && /selo|oitava/i.test(m.name))?.date;
  const mais = (iso, dias) => iso && new Date(new Date(`${iso}T12:00:00-03:00`).getTime() + dias * 86400000).toISOString().slice(0, 10);
  return [
    { step: 1, label: "Antes da primeira Porta de Prata", date: mais(porta, -3) },
    { step: 2, label: "Depois da primeira roda", date: mais(porta, 10) },
    { step: 3, label: "Antes do 2º selo", date: mais(selo, -7) },
  ];
}

function sponsorChecklist(link, redraw, allMeetings) {
  return el("ol", { class: "encontros-padrinho" }, sponsorPlan(link.since, allMeetings).map((s) => {
    const done = (link.steps ?? []).includes(s.step);
    const id = `pad-${link.rel_id}-${s.step}`;
    return el("li", { class: done ? "feito" : "" },
      el("div", {},
        el("p", {}, s.label),
        el("p", { class: "ajuda" }, s.date ? `sugerido: ${longDate(s.date)}` : "data a combinar")),
      el("label", { class: "check", for: id },
        el("input", { id, type: "checkbox", checked: done, onchange: async (e) => {
          const box = e.currentTarget;
          box.disabled = true;
          const { error } = await sb.rpc("set_sponsor_step", { p_rel: link.rel_id, p_step: s.step, p_done: box.checked });
          box.disabled = false;
          if (error) { box.checked = !box.checked; return toast(authMessage(error), "erro"); }
          link.steps = box.checked ? [...(link.steps ?? []), s.step] : (link.steps ?? []).filter((x) => x !== s.step);
          redraw();
        } }), "Feito"));
  }));
}

/** ctx: { me, rel, allMeetings } */
export function renderSponsor(ctx) {
  const { me, rel, allMeetings } = ctx;
  const p = rel?.padrinho;
  const afilhados = (rel?.afilhados ?? []).filter((a) => a.grade_level <= 1);
  const showOwn = me.grade_level <= 1;
  if (!showOwn && !afilhados.length) return null;

  const section = el("section", { class: "bloco padrinho-bloco", id: "padrinho", "aria-labelledby": "t-padrinho" });
  const redraw = () => section.replaceWith(renderSponsor(ctx));
  section.append(el("div", { class: "bloco-topo" },
    el("h2", { id: "t-padrinho" }, showOwn ? "Seu padrinho" : "Seus afilhados"),
    el("button", { type: "button", class: "link link-ouro", onclick: abrirComoFunciona }, "Como funciona")));

  if (showOwn) {
    if (p) {
      section.append(
        el("div", { class: "vinculo-linha" }, avatar(p, "m"),
          el("div", {}, el("p", { class: "dupla-nome" }, p.nickname || p.name),
            el("p", { class: "ajuda" }, "Acompanha seus primeiros passos no Grau I. Não manda em você nem avalia seu trabalho."))),
        sponsorChecklist(p, redraw, allMeetings));
    } else {
      section.append(vazio({
        nivel: 1,
        texto: "Ainda sem padrinho ou madrinha. Se alguém te convidou, use o código.",
        acao: { href: "perfil.html#convites", label: "Usar código de convite" },
      }));
    }
  }
  if (afilhados.length) {
    if (showOwn) section.append(el("h3", { class: "rotulo afilhados-titulo" }, "Seus afilhados"));
    for (const a of afilhados) {
      section.append(el("div", { class: "afilhado" },
        el("div", { class: "vinculo-linha" }, avatar(a, "s"),
          el("p", { class: "dupla-nome" }, a.nickname || a.name, el("span", { class: "ajuda" }, ` · ${gradeLabel(a.grade_level)}`))),
        sponsorChecklist(a, redraw, allMeetings)));
    }
  }
  return section;
}

// ---------- Avaliar, encontros e o grupo ----------

/** Provas atribuídas para ler (avaliadores). */
export function renderToReview(reviews) {
  const abertas = reviews.filter((r) => !r.verdict);
  if (!abertas.length) return null;
  const prazo = abertas.map((r) => r.due_at).sort()[0];
  return el("section", { class: "bloco aviso-avaliar", "aria-label": "Monografias para ler" },
    icon("ler", "24"),
    el("div", {},
      el("p", { class: "tarefa-verbo" }, "Avaliar"),
      el("p", {}, `${abertas.length} ${abertas.length === 1 ? "monografia espera" : "monografias esperam"} a sua leitura. Prazo mais próximo: ${formatDate(prazo)}.`),
      el("a", { class: "link link-ouro", href: "avaliar.html" }, "Ler e avaliar", icon("seta", "16"))));
}

export function renderNextMeeting(meetings) {
  const [next, ...rest] = meetings;
  if (!next) {
    return el("section", { class: "bloco", "aria-labelledby": "t-encontro" },
      el("h2", { id: "t-encontro" }, "Próximo encontro"),
      vazio({ nivel: 0, texto: "As próximas datas ainda não foram marcadas.", acao: { href: DISCORD, label: "Ver no Discord" } }));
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

/**
 * Grupo de WhatsApp dos assinantes. Quem assina recebe o link (vem do banco, nunca do código do site);
 * quem ainda não assina vê o convite: o grupo principal está lotado e o dos assinantes tem vagas.
 * ctx: { me, grupo }
 */
export function renderGrupo({ me, grupo }) {
  const titulo = el("h2", { id: "t-grupo" }, "Grupo dos assinantes");
  if (grupo) {
    return el("section", { class: "bloco grupo-whatsapp", "aria-labelledby": "t-grupo" },
      titulo,
      el("p", { class: "secundario prosa" }, "O grupo exclusivo de quem assina, no WhatsApp: avisos dos encontros, conversas entre os graus e o contato direto com a equipe."),
      el("a", { class: "btn", href: grupo, target: "_blank", rel: "noopener" }, icon("pessoa", "16"), " Entrar no grupo"));
  }
  if (me.subscribed || me.is_staff) return null;
  return el("section", { class: "bloco grupo-whatsapp grupo-trancado", "aria-labelledby": "t-grupo" },
    titulo,
    el("p", { class: "grupo-selo" }, icon("cadeado", "16"), " Exclusivo para assinantes"),
    el("p", { class: "secundario prosa" }, "O grupo principal da Ágora está lotado. Quem assina entra no grupo exclusivo dos assinantes no WhatsApp, que ainda tem vagas."),
    el("a", { class: "btn btn-linha", href: assinarHref(me) }, "Assinar e entrar no grupo"));
}
