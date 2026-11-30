// Marcar a prática para a próxima hora de um planeta (Magia na Prática, assinantes). O cálculo das
// horas é o mesmo do quadro (horas.js), na cidade escolhida no quadro. O banco guarda o início e o
// fim da hora, e avisar_praticas() manda o aviso (push ou e-mail) uns minutos antes. O .ics leva a
// prática para a agenda do aparelho, com um alarme de dez minutos.
import { DIA_MS, diaValido, hm, horasDoDia, PLANETAS } from "./horas.js";
import { lerLocal } from "./horas-quadro.js";
import { authMessage, el, icon, sb, toast } from "./sb.js";

const TIPOS = { etapa: "A etapa da prática do grau", sigilo: "Um sigilo ou talismã", ritual: "Um ritual", livre: "Prática livre" };
const de = (p) => `${PLANETAS[p].artigo} ${PLANETAS[p].nome}`;

/** As próximas `n` horas do planeta, a partir de agora, na cidade (procura até oito dias à frente). */
export function proximasHoras(planeta, local, n = 5, agora = new Date()) {
  const achadas = [];
  for (let d = -1; d <= 8 && achadas.length < n; d += 1) {
    const dia = horasDoDia(new Date(agora.getTime() + d * DIA_MS), local.lat, local.lng);
    if (!diaValido(dia)) continue;
    for (const h of dia.horas) {
      if (h.planeta === planeta && h.inicio > agora && !achadas.some((x) => x.inicio.getTime() === h.inicio.getTime())) achadas.push(h);
      if (achadas.length >= n) break;
    }
  }
  return achadas.sort((a, b) => a.inicio - b.inicio).slice(0, n);
}

const dataHora = (d, tz) => `${d.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", timeZone: tz || undefined })}, ${hm(d, tz)}`;

const icsEscape = (s) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line) => line.length <= 74 ? line : line.match(/.{1,73}/g).join("\r\n ");
const utc = (d) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");

/** Baixa um .ics com a prática marcada (horários em UTC, alarme dez minutos antes). */
export function baixarIcsPratica(p) {
  const titulo = `Prática na hora ${de(p.planeta)} · Ágora`;
  const linhas = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Agora//Pratica//PT-BR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:pratica-${p.id}@novaagora.org`,
    `DTSTAMP:${utc(new Date())}`,
    `DTSTART:${utc(new Date(p.quando))}`,
    `DTEND:${utc(new Date(p.ate))}`,
    `SUMMARY:${icsEscape(titulo)}`,
    `DESCRIPTION:${icsEscape([TIPOS[p.tipo] ?? "", p.nota ?? ""].filter(Boolean).join(". "))}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-PT10M", `DESCRIPTION:${icsEscape(`Hora ${de(p.planeta)} em 10 minutos`)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ].map(fold).join("\r\n") + "\r\n";
  const url = URL.createObjectURL(new Blob([linhas], { type: "text/calendar;charset=utf-8" }));
  const a = el("a", { href: url, download: `pratica-${p.planeta}.ics`, hidden: true });
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
}

export function secaoAgendar({ assinante, assinarHref }) {
  const lista = el("ul", { class: "lista-filetes agendadas", "aria-live": "polite" });
  const local = lerLocal();

  async function carregar() {
    const { data, error } = await sb.from("praticas_agendadas").select("*").gte("ate", new Date().toISOString()).order("quando");
    if (error) { lista.replaceChildren(el("li", { class: "ajuda" }, authMessage(error))); return; }
    const futuras = (data ?? []).filter((p) => new Date(p.ate) > new Date()).sort((a, b) => new Date(a.quando) - new Date(b.quando));
    lista.replaceChildren(...(futuras.length ? futuras.map((p) => el("li", { class: "linha-acao" },
      el("div", {},
        el("p", {}, `${PLANETAS[p.planeta]?.simbolo ?? ""} Hora ${de(p.planeta)} · ${TIPOS[p.tipo] ?? p.tipo}`),
        el("p", { class: "ajuda" }, [dataHora(new Date(p.quando)), p.cidade, p.nota].filter(Boolean).join(" · "))),
      el("div", { class: "item-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => baixarIcsPratica(p) }, "Agenda (.ics)"),
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
          e.currentTarget.disabled = true;
          const { error: err } = await sb.from("praticas_agendadas").delete().eq("id", p.id);
          if (err) { e.currentTarget.disabled = false; return toast(authMessage(err), "erro"); }
          toast("Prática desmarcada.");
          carregar();
        } }, "Desmarcar"))))
      : [el("li", { class: "ajuda" }, "Nenhuma prática marcada.")]));
  }

  const planeta = el("select", { id: "ag-planeta" }, Object.entries(PLANETAS).map(([k, p]) => el("option", { value: k }, `${p.simbolo} ${p.nome}`)));
  const quando = el("select", { id: "ag-quando" });
  const tipo = el("select", { id: "ag-tipo" }, Object.entries(TIPOS).map(([k, t]) => el("option", { value: k }, t)));
  const nota = el("input", { id: "ag-nota", type: "text", maxlength: "200", placeholder: "Ex.: consagrar o talismã de Júpiter" });
  let opcoes = [];
  function atualizarHoras() {
    opcoes = proximasHoras(planeta.value, local);
    quando.replaceChildren(...opcoes.map((h, i) => el("option", { value: String(i) },
      `${h.inicio.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: local.tz || undefined })}, ${hm(h.inicio, local.tz)}–${hm(h.fim, local.tz)}${h.noite ? " (noite)" : ""}`)));
  }
  planeta.addEventListener("change", atualizarHoras);
  planeta.value = "jupiter";
  atualizarHoras();

  const marcar = el("button", { type: "submit", class: "btn btn-pequeno" }, "Marcar e avisar");
  const form = el("form", { class: "agendar-form", onsubmit: async (e) => {
    e.preventDefault();
    const h = opcoes[Number(quando.value)];
    if (!h) return;
    marcar.disabled = true;
    const { data: id, error } = await sb.rpc("agendar_pratica", { p_quando: h.inicio.toISOString(), p_ate: h.fim.toISOString(),
      p_planeta: planeta.value, p_tipo: tipo.value, p_nota: nota.value.trim() || null, p_cidade: local.id === "aqui" ? null : local.nome });
    marcar.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    nota.value = "";
    toast("Marcada. Você recebe um aviso uns minutos antes.");
    baixarIcsPratica({ id, quando: h.inicio, ate: h.fim, planeta: planeta.value, tipo: tipo.value, nota: null });
    carregar();
  } },
    el("div", { class: "linha-campos" },
      el("div", {}, el("label", { for: "ag-planeta" }, "Planeta"), planeta),
      el("div", {}, el("label", { for: "ag-quando" }, "Quando"), quando)),
    el("div", { class: "linha-campos" },
      el("div", {}, el("label", { for: "ag-tipo" }, "O que fazer"), tipo),
      el("div", {}, el("label", { for: "ag-nota" }, "Nota (opcional)"), nota)),
    el("p", { class: "ajuda" }, `Horários em ${local.nome}, a cidade escolhida no quadro das horas. O aviso chega uns minutos antes, e o arquivo de agenda baixa junto.`),
    marcar);

  if (assinante) carregar();
  return el("section", { class: "bloco agendar", id: "agendar", "aria-labelledby": "t-agendar" },
    el("h2", { id: "t-agendar" }, "Marcar a prática na hora do planeta"),
    el("p", { class: "secundario prosa" }, "Escolha o planeta e uma das próximas horas dele. A Ágora avisa quando a hora estiver chegando."),
    assinante ? el("div", {}, form, el("h3", {}, "Marcadas"), lista)
      : el("p", { class: "magia-trancado" }, icon("cadeado", "16"), el("span", {}, "Marcar com aviso é para assinantes. "),
        el("a", { class: "link link-ouro", href: assinarHref }, "Assinar")));
}
