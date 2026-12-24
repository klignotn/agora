// Portal: o capítulo "Pessoas e encontros". O padrinho e os afilhados com os três encontros, as
// monografias para avaliar, o próximo encontro da Ágora e o grupo dos assinantes. portal.js carrega o
// estado e passa a cada função o que ela usa. A reunião de quinta tem o cartão dela (reunioes.js).
import { assinarHref, authMessage, avatar, el, formatDate, gradeLabel, icon, sb, toast } from "./sb.js";
import { describeMeeting, DISCORD, HORA, longDate } from "./agenda.js";
import { vazio } from "./ui.js";

// ---------- Padrinho (e afilhados) no Grau I ----------

const TEXTO_PADRINHO = "Quem te convidou. Acompanha seus primeiros passos no Grau I: uma conversa antes da sua primeira Porta de Prata, uma depois da sua primeira reunião de quinta e uma antes do 2º selo.";
const REGRAS = [
  ["Sem autoridade", "O padrinho não manda em você. É companhia de caminho."],
  ["Sem avaliação", "As monografias são lidas por outras pessoas, sorteadas."],
];

function abrirComoFunciona() {
  const dlg = el("dialog", { class: "largo", "aria-labelledby": "t-como-vinculos" },
    el("div", { class: "dialogo como-vinculos" },
      el("h2", { id: "t-como-vinculos" }, "Padrinho ou madrinha"),
      el("p", {}, TEXTO_PADRINHO),
      el("ul", { class: "regras" }, REGRAS.map(([t, x]) => el("li", {}, el("strong", {}, t), `. ${x}`))),
      el("p", { class: "ajuda" }, "Ninguém vê o seu e-mail nem o seu WhatsApp: vocês combinam pela Conversa ou pelo Discord."),
      el("div", { class: "dialogo-acoes" }, el("button", { type: "button", class: "btn", onclick: () => dlg.close() }, "Entendi"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

/** Datas sugeridas dos três encontros, a partir do início do vínculo e do calendário (allMeetings). */
export function sponsorPlan(since, allMeetings) {
  const desde = since.slice(0, 10);
  const porta = allMeetings.find((m) => m.date >= desde && /porta de prata/i.test(m.name))?.date;
  const selo = allMeetings.find((m) => m.date > (porta ?? desde) && /selo|oitava/i.test(m.name))?.date;
  const mais = (iso, dias) => iso && new Date(new Date(`${iso}T12:00:00-03:00`).getTime() + dias * 86400000).toISOString().slice(0, 10);
  return [
    { step: 1, label: "Antes da primeira Porta de Prata", date: mais(porta, -3) },
    { step: 2, label: "Depois da primeira reunião de quinta", date: mais(porta, 10) },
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
          el("div", {}, el("p", { class: "vinculo-nome" }, p.nickname || p.name),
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
          el("p", { class: "vinculo-nome" }, a.nickname || a.name, el("span", { class: "ajuda" }, ` · ${gradeLabel(a.grade_level)}`))),
        sponsorChecklist(a, redraw, allMeetings)));
    }
  }
  return section;
}

// ---------- Avaliar, encontros e o grupo ----------

/** Só para quem tinha mensagens com a dupla quando elas acabaram: a conversa continua guardada. */
export function renderAntigaDupla(rel) {
  const d = rel?.antiga_dupla;
  if (!d) return null;
  const nomes = d.membros.map((m) => m.nickname || m.name.split(" ")[0]).join(" e ");
  return el("section", { class: "bloco", "aria-labelledby": "t-antiga-dupla" },
    el("h2", { id: "t-antiga-dupla" }, "Sua antiga dupla"),
    el("p", { class: "secundario prosa" }, `As duplas viraram a reunião de quinta. As mensagens com ${nomes} continuam guardadas, e dá para seguir a conversa em Particular.`),
    el("a", { class: "btn btn-linha btn-pequeno", href: "conversa.html#dupla" }, "Ver as mensagens"));
}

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
