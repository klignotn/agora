// @ts-check
// Painel, aba Níveis (acolhimento e escada): quem assina a Tutoria VIP, as tutorias marcadas (e os
// pedidos de remarcar), as rodas do Círculo e as devolutivas das monografias de Círculo e VIP.
// Aba Captação (só o fundador): indicações a aplicar, presentes, e-mails das fontes do Grau I e o funil.
import { el, formatDate, formatDateTime, sb } from "./sb.js";
import { dialog, rpc, run, select, table, toLocalInput } from "./painel-comum.js";

/** datetime-local (horário de Brasília) para ISO. */
const deBrasilia = (v) => (v ? new Date(`${v}:00-03:00`).toISOString() : null);
const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const STATUS_T = [["marcada", "Marcada"], ["realizada", "Realizada"], ["faltou", "Faltou"], ["cancelada", "Cancelada"]];

export async function renderNiveisAdmin(area) {
  const d = await rpc("staff_niveis");
  const recarregar = () => renderNiveisAdmin(area);
  const equipe = d.equipe.map((p) => [p.id, p.nome]);

  const marcar = (v) => {
    const tutor = select(equipe, equipe[0]?.[0], { "aria-label": "Tutor" });
    const primeira = el("input", { type: "datetime-local", "aria-label": "Primeira tutoria" });
    const semanas = el("input", { type: "number", min: "1", max: "8", value: "4", "aria-label": "Semanas" });
    const link = el("input", { type: "url", placeholder: "https://meet.google.com/…", "aria-label": "Link da sala" });
    dialog(`Marcar tutorias · ${v.nome}`, el("div", {},
      el("label", {}, "Tutor ", tutor), el("label", {}, "Primeira (horário de Brasília)", primeira),
      el("label", {}, "Quantas semanas (uma por semana, mesmo horário)", semanas), el("label", {}, "Link da sala (opcional)", link),
      el("p", { class: "ajuda" }, "A pessoa recebe um e-mail e vê os horários em Seu plano.")),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_marcar_tutorias", { p_aluno: v.profile_id, p_tutor: tutor.value, p_primeira: deBrasilia(primeira.value), p_semanas: Number(semanas.value), p_link: link.value }), "Tutorias marcadas.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Marcar")]);
  };

  const tutoria = (t) => {
    const st = select(STATUS_T, t.status, { "aria-label": "Situação" });
    const inicio = el("input", { type: "datetime-local", value: toLocalInput(t.inicio), "aria-label": "Horário" });
    const link = el("input", { type: "url", value: t.link ?? "", "aria-label": "Link" });
    const nota = el("textarea", { rows: "3", "aria-label": "Nota da equipe" }, t.nota_equipe ?? "");
    dialog(`Tutoria · ${t.aluno}`, el("div", {},
      t.pedido_remarcar ? el("p", { class: "aviso" }, el("strong", {}, "Pedido de remarcar: "), t.pedido_remarcar) : null,
      el("label", {}, "Situação ", st), el("label", {}, "Horário (Brasília)", inicio), el("label", {}, "Link", link), el("label", {}, "Nota da equipe", nota)),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      const novo = deBrasilia(inicio.value);
      if (await run(() => rpc("staff_tutoria", { p_id: t.id, p_status: st.value, p_inicio: novo !== t.inicio ? novo : null, p_link: link.value, p_nota: nota.value || null }), "Tutoria atualizada.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const roda = (r) => {
    const inicio = el("input", { type: "datetime-local", value: toLocalInput(r?.inicio), "aria-label": "Horário" });
    const tema = el("input", { type: "text", maxlength: "200", value: r?.tema ?? "", "aria-label": "Tema" });
    const link = el("input", { type: "url", value: r?.link ?? "", "aria-label": "Link" });
    dialog(r ? "Roda do Círculo" : "Nova roda do Círculo", el("div", {},
      el("label", {}, "Horário (Brasília)", inicio), el("label", {}, "Tema", tema), el("label", {}, "Link da sala", link)),
    [r ? el("button", { class: "btn btn-linha", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_apagar_roda", { p_id: r.id }), "Roda apagada.")) { e.target.closest("dialog").close(); recarregar(); }
    } }, "Apagar") : null,
    el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_salvar_roda", { p_id: r?.id ?? null, p_inicio: deBrasilia(inicio.value), p_tema: tema.value, p_link: link.value }), "Roda salva.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const devolutiva = async (m) => {
    const dados = await rpc("staff_devolutiva", { p_monografia: m.monografia_id });
    const texto = el("textarea", { rows: "12", "aria-label": "Devolutiva" }, dados?.texto ?? "");
    dialog(`Devolutiva · ${m.nome} · Grau ${m.grau}`, el("div", {},
      el("h3", {}, dados?.titulo || "(sem título)"),
      el("div", { class: "rolagem", style: "max-height: 40vh; white-space: pre-wrap" }, dados?.corpo || (dados?.arquivo ? "A monografia foi enviada como arquivo (aba Provas)." : "")),
      el("label", {}, "Devolutiva escrita da equipe", texto),
      el("p", { class: "ajuda" }, "A pessoa recebe um e-mail e lê a devolutiva em Seu plano.")),
    [el("button", { class: "btn", type: "button", onclick: async (e) => {
      if (await run(() => rpc("staff_salvar_devolutiva", { p_monografia: m.monografia_id, p_texto: texto.value }), "Devolutiva salva.")) {
        e.target.closest("dialog").close();
        recarregar();
      }
    } }, "Salvar")]);
  };

  const pedidos = d.tutorias.filter((t) => t.pedido_remarcar && t.status === "marcada");
  area.replaceChildren(
    el("section", { class: "bloco" }, el("h2", {}, "Tutoria Individual VIP"),
      table([
        { label: "Pessoa", render: (r) => r.nome },
        { label: "Desde", render: (r) => r.desde ? formatDate(r.desde) : "—" },
        { label: "Marcadas no mês", render: (r) => `${r.marcadas_mes} de 4` },
        { label: "Próxima", render: (r) => r.proxima ? formatDateTime(r.proxima) : "—" },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => marcar(r) }, "Marcar tutorias") },
      ], d.vips, "Ninguém assina a Tutoria VIP ainda.")),
    pedidos.length ? el("section", { class: "bloco" }, el("h2", {}, "Pedidos de remarcar"),
      table([
        { label: "Pessoa", render: (r) => r.aluno },
        { label: "Marcada para", render: (r) => formatDateTime(r.inicio) },
        { label: "Pedido", render: (r) => r.pedido_remarcar },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => tutoria(r) }, "Remarcar") },
      ], pedidos)) : null,
    el("section", { class: "bloco" }, el("h2", {}, "Tutorias (últimos 35 dias e próximas)"),
      table([
        { label: "Quando", render: (r) => formatDateTime(r.inicio) },
        { label: "Pessoa", render: (r) => r.aluno },
        { label: "Tutor", render: (r) => r.tutor ?? "—" },
        { label: "Situação", render: (r) => STATUS_T.find(([v]) => v === r.status)?.[1] ?? r.status },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => tutoria(r) }, "Abrir") },
      ], d.tutorias, "Nenhuma tutoria marcada.")),
    el("section", { class: "bloco" }, el("h2", {}, `Rodas do Círculo (${d.circulo} no Círculo ou VIP)`),
      el("p", {}, el("button", { type: "button", class: "btn btn-pequeno", onclick: () => roda(null) }, "Nova roda")),
      table([
        { label: "Quando", render: (r) => formatDateTime(r.inicio) },
        { label: "Tema", render: (r) => r.tema },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => roda(r) }, "Editar") },
      ], d.rodas, "Nenhuma roda marcada.")),
    el("section", { class: "bloco" }, el("h2", {}, "Devolutivas (Círculo e VIP)"),
      table([
        { label: "Pessoa", render: (r) => r.nome },
        { label: "Grau", render: (r) => r.grau },
        { label: "Monografia", render: (r) => r.titulo || "(sem título)" },
        { label: "Enviada", render: (r) => r.enviada ? formatDate(r.enviada) : "—" },
        { label: "Devolutiva", render: (r) => r.feita ? "feita" : "pendente" },
        { label: "", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => devolutiva(r) }, r.feita ? "Rever" : "Escrever") },
      ], d.devolutivas, "Nenhuma monografia de Círculo ou VIP enviada.")));
}

/** O link do PDF das fontes do Grau I (settings fontes_grau1_url), que o primeiro e-mail da sequência leva. */
function linkPdf(recarregar) {
  const input = el("input", { type: "url", placeholder: "https://…/fontes-grau-i.pdf", "aria-label": "Link do PDF das fontes do Grau I" });
  sb.from("settings").select("value").eq("key", "fontes_grau1_url").maybeSingle().then(({ data }) => { input.value = data?.value ?? ""; });
  return el("div", { class: "linha-form" }, input, " ",
    el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
      const ok = await run(async () => {
        const x = await sb.from("settings").upsert({ key: "fontes_grau1_url", value: input.value.trim() });
        if (x.error) throw x.error;
      }, "Link salvo.");
      if (ok) recarregar();
    } }, "Salvar o link do PDF"));
}

const EVENTOS = {
  cta_hero: "Clique no CTA da home", cadastro_inicio: "Início do cadastro", conta_criada: "Conta criada",
  checkout_inicio: "Início do checkout", assinatura_concluida: "Assinatura concluída", fontes_pedidas: "Fontes do Grau I pedidas",
  curso_checkout: "Checkout de curso", presente_checkout: "Checkout de presente", candidatura_criador: "Candidatura de criador",
};

export async function renderCaptacaoAdmin(area) {
  const d = await rpc("staff_captacao", { p_dias: 30 });
  const recarregar = () => renderCaptacaoAdmin(area);
  const porEvento = Object.entries(d.funil.reduce((acc, r) => ({ ...acc, [r.evento]: (acc[r.evento] ?? 0) + r.total }), {}));
  area.replaceChildren(
    el("section", { class: "bloco" }, el("h2", {}, "Funil dos últimos 30 dias"),
      el("p", { class: "ajuda" }, "Contagem por evento e origem, sem cookie e sem dado pessoal."),
      table([{ label: "Evento", render: (r) => EVENTOS[r[0]] ?? r[0] }, { label: "Total", render: (r) => r[1] }], porEvento, "Nenhum evento ainda."),
      el("details", {}, el("summary", {}, "Por origem"),
        table([{ label: "Evento", render: (r) => EVENTOS[r.evento] ?? r.evento }, { label: "Origem", render: (r) => r.origem }, { label: "Total", render: (r) => r.total }], d.funil))),
    el("section", { class: "bloco" }, el("h2", {}, "Indicações: um mês para quem convidou"),
      el("p", { class: "ajuda" }, "Quando alguém que entrou por convite paga a primeira vez, quem convidou ganha um mês. Aplique o desconto na próxima cobrança no Asaas e marque aqui."),
      table([
        { label: "Quando", render: (r) => formatDate(r.em) },
        { label: "Quem convidou", render: (r) => `${r.padrinho}${r.padrinho_email ? ` (${r.padrinho_email})` : ""}` },
        { label: "Quem entrou", render: (r) => r.afilhado },
        { label: "Situação", render: (r) => r.status === "a_aplicar" ? "a aplicar" : r.status },
        { label: "", render: (r) => r.status === "a_aplicar" ? el("span", {},
          el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => { if (await run(() => rpc("staff_indicacao", { p_id: r.id, p_status: "aplicada" }), "Marcada como aplicada.")) recarregar(); } }, "Aplicada"), " ",
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => { if (await run(() => rpc("staff_indicacao", { p_id: r.id, p_status: "descartada" }), "Descartada.")) recarregar(); } }, "Descartar")) : "" },
      ], d.indicacoes, "Nenhuma indicação ainda.")),
    el("section", { class: "bloco" }, el("h2", {}, "Presentes"),
      table([
        { label: "Quando", render: (r) => formatDate(r.em) },
        { label: "Quem comprou", render: (r) => r.comprador },
        { label: "Presente", render: (r) => `${r.meses === 12 ? "1 ano" : `${r.meses} ${r.meses === 1 ? "mês" : "meses"}`} · ${brl(r.valor)}` },
        { label: "Situação", render: (r) => r.status },
        { label: "Código", render: (r) => r.codigo ?? "—" },
      ], d.presentes, "Nenhum presente ainda.")),
    el("section", { class: "bloco" }, el("h2", {}, "Fontes do Grau I (e-mails)"),
      el("p", {}, `${d.leads.total} na lista · ${d.leads.ultimos_30} nos últimos 30 dias · ${d.leads.descadastrados} saíram`),
      d.leads.pdf_configurado ? el("p", { class: "ajuda" }, "O link do PDF está configurado: a sequência de 3 e-mails está saindo.")
        : el("p", { class: "aviso" }, "Falta o link do PDF das fontes do Grau I (o texto é da equipe). Até ele existir, os e-mails ficam esperando."),
      linkPdf(recarregar),
      table([{ label: "Origem", render: (r) => r[0] }, { label: "Pessoas", render: (r) => r[1] }], Object.entries(d.leads.por_origem), "Ninguém ainda.")));
}
