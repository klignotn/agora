// @ts-check
// Painel: abas Assinaturas e Financeiro (só o fundador). Assinaturas: quem remover do grupo,
// boas-vindas pendentes, o link do grupo, os cupons de bolsa e as bolsas solidárias dos padrinhos.
// Financeiro: assinaturas ativas, receita, entradas e saídas por mês, o funil por origem e o engajamento.
import { el, formatDate, gradeLabel, sb, toast } from "./sb.js";
import { rpc, run, select, table } from "./painel-comum.js";

// ---------- Assinaturas ----------

export async function renderAssinaturasAdmin(area) {
  const [mem, rem, cup, link] = await Promise.all([
    sb.from("members").select("id, name, email, whatsapp, whatsapp_optin_at, status, plan, payment_method, price, welcome_sent_at, paid_until").order("created_at", { ascending: false }),
    sb.from("removal_queue").select("id, reason, created_at, member_id").is("removed_at", null).order("created_at"),
    sb.from("coupons").select("*").order("created_at", { ascending: false }),
    sb.from("settings").select("value").eq("key", "group_link").maybeSingle(),
  ]);
  for (const r of [mem, rem, cup, link]) if (r.error) throw r.error;
  const bolsas = await rpc("staff_bolsas_padrinhos").catch(() => null);
  const byId = Object.fromEntries(mem.data.map((m) => [m.id, m]));
  const pendWelcome = mem.data.filter((m) => m.status === "ativo" && !m.welcome_sent_at && m.whatsapp_optin_at);

  const linkInput = el("input", { type: "url", value: link.data?.value ?? "", placeholder: "https://chat.whatsapp.com/…", "aria-label": "Link do grupo" });
  const code = el("input", { type: "text", placeholder: "BOLSA-NOME", "aria-label": "Código do cupom" });
  const pct = select([[100, "100%"], [50, "50%"]], 100, { "aria-label": "Desconto" });
  const uses = el("input", { type: "number", min: "1", value: "1", "aria-label": "Limite de usos" });

  area.replaceChildren(...[
    el("section", { class: "bloco" }, el("h2", {}, "Remover do grupo"),
      table([
        { label: "Pessoa", render: (r) => byId[r.member_id]?.name ?? "—" },
        { label: "WhatsApp", render: (r) => byId[r.member_id]?.whatsapp ?? "—" },
        { label: "Motivo", render: (r) => r.reason },
        { label: "Desde", render: (r) => formatDate(r.created_at) },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
          if (await run(async () => { const x = await sb.from("removal_queue").update({ removed_at: new Date().toISOString() }).eq("id", r.id); if (x.error) throw x.error; }, "Marcado como removido.")) renderAssinaturasAdmin(area);
        } }, "Já removi") },
      ], rem.data, "Ninguém para remover.")),
    el("section", { class: "bloco" }, el("h2", {}, "Boas-vindas pendentes"),
      el("p", { class: "secundario prosa intro-aba" }, "Assinantes ativos que ainda não receberam o link do grupo. Mande pelo WhatsApp e marque aqui."),
      table([
        { label: "Pessoa", render: (r) => r.name },
        { label: "WhatsApp", render: (r) => r.whatsapp },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          if (await run(async () => { const x = await sb.from("members").update({ welcome_sent_at: new Date().toISOString() }).eq("id", r.id); if (x.error) throw x.error; }, "Boas-vindas marcada como enviada.")) renderAssinaturasAdmin(area);
        } }, "Marcar enviada") },
      ], pendWelcome, "Nenhuma boas-vindas pendente.")),
    el("section", { class: "bloco" }, el("h2", {}, "Link do grupo"),
      el("form", { class: "linha-campos", onsubmit: async (e) => {
        e.preventDefault();
        if (!/^https:\/\/\S+$/.test(linkInput.value.trim())) return toast("O link precisa começar com https://", "erro");
        await run(async () => { const x = await sb.from("settings").upsert({ key: "group_link", value: linkInput.value.trim() }); if (x.error) throw x.error; }, "Link salvo.");
      } }, linkInput, el("button", { type: "submit", class: "btn btn-pequeno" }, "Salvar"))),
    el("section", { class: "bloco" }, el("h2", {}, "Cupons de bolsa"),
      el("form", { class: "linha-campos", onsubmit: async (e) => {
        e.preventDefault();
        const c = code.value.trim().toUpperCase();
        if (!/^[A-Z0-9-]{4,40}$/.test(c)) return toast("Código: 4 a 40 letras, números ou hífen.", "erro");
        if (await run(async () => {
          const x = await sb.from("coupons").insert({ code: c, percent_off: Number(pct.value), max_uses: uses.value ? Number(uses.value) : null });
          if (x.error) throw x.error;
        }, "Cupom criado.")) renderAssinaturasAdmin(area);
      } }, code, pct, uses, el("button", { type: "submit", class: "btn btn-pequeno" }, "Criar")),
      table([
        { label: "Código", render: (r) => r.code },
        { label: "Desconto", render: (r) => `${r.percent_off}%` },
        { label: "Usos", render: (r) => `${r.uses}${r.max_uses ? ` / ${r.max_uses}` : ""}` },
        { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "link link-ouro", onclick: async () => {
          if (await run(async () => { const x = await sb.from("coupons").update({ active: !r.active }).eq("code", r.code); if (x.error) throw x.error; }, "Cupom atualizado.")) renderAssinaturasAdmin(area);
        } }, r.active ? "desativar" : "reativar") },
      ], cup.data, "Nenhum cupom.")),
    bolsas && el("section", { class: "bloco" }, el("h2", {}, "Bolsas solidárias"),
      el("p", { class: "secundario prosa intro-aba" }, "A cada três afilhados com assinatura paga ativa, abre sozinha uma bolsa integral em nome do padrinho: um cupom de 100%, de um uso. Entregue o código a quem não pode pagar e conte ao padrinho."),
      table([
        { label: "Padrinho", render: (r) => `${r.padrinho} · ${gradeLabel(r.grau)}` },
        { label: "Afilhados", render: (r) => `${r.afilhados} (${r.assinantes} ${r.assinantes === 1 ? "assina" : "assinam"})` },
        { label: "Próxima bolsa", render: (r) => { const f = 3 - (r.assinantes % 3); return `falta${f === 1 ? "" : "m"} ${f}`; } },
        { label: "Bolsas abertas", render: (r) => r.bolsas.length
          ? r.bolsas.map((b) => `${b.cupom} (${b.usada ? "usada" : b.ativa ? "livre" : "desativada"})`).join(", ") : "—" },
      ], bolsas, "Nenhum padrinho com afilhados ainda.")),
  ].filter(Boolean));
}

// ---------- Financeiro ----------

export async function renderFinanceiroAdmin(area) {
  const [f, m, fu] = await Promise.all([rpc("staff_finance"), rpc("staff_metrics").catch(() => null), rpc("staff_funil", { p_dias: 90 }).catch(() => null)]);
  const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const cards = [
    ["Assinaturas ativas", f.ativos, `${f.ativos_pagantes} pagantes · ${f.bolsistas} bolsistas`],
    ["Receita recorrente (mês)", brl(f.receita_recorrente), `${f.mensais} mensais · ${f.anuais} anuais${f.apoiadores ? ` · ${f.apoiadores} mecenas` : ""}${f.circulos ? ` · ${f.circulos} Círculo` : ""}${f.vips ? ` · ${f.vips} VIP` : ""}`],
    ["Recebido neste mês", brl(f.receita_mes), `cobranças confirmadas${f.cursos_mes ? ` · ${brl(f.cursos_mes)} em cursos` : ""}${f.presentes_mes ? ` · ${brl(f.presentes_mes)} em presentes` : ""}`],
    ["Fora", f.cancelados + f.inadimplentes, `${f.cancelados} cancelados · ${f.inadimplentes} inadimplentes · ${f.pendentes} pendentes`],
  ];
  area.replaceChildren(...[
    el("div", { class: "numeros" }, cards.map(([k, v, d]) => el("div", { class: "numero-card" },
      el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d)))),
    el("section", { class: "bloco" }, el("h2", {}, "Entradas e saídas por mês"),
      table([
        { label: "Mês", render: (r) => r.mes },
        { label: "Entradas", render: (r) => r.entradas },
        { label: "Saídas", render: (r) => r.saidas },
      ], f.por_mes)),
    fu && renderFunil(fu),
    m && renderMetrics(m),
  ].filter(Boolean));
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : "—");

/** Funil por origem e a estrela-guia (ofício completo em 3 ou mais dias da semana). */
function renderFunil(fu) {
  const maior = Math.max(1, ...fu.estrela_semanas.map((s) => s.pessoas));
  const card = ([k, v, d]) => el("div", { class: "numero-card" },
    el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d));
  return el("section", { class: "bloco" }, el("h2", {}, `Funil dos últimos ${fu.dias} dias`),
    el("div", { class: "numeros" }, [
      ["Estrela-guia", fu.estrela_norte, "pessoas com o ofício completo em 3 ou mais dos últimos 7 dias"],
      ["Plano anual", fu.pct_anual == null ? "—" : `${fu.pct_anual}%`, "das assinaturas pagas ativas"],
      ["Continuam no 2º mês", fu.retencao_2o_mes == null ? "—" : `${fu.retencao_2o_mes}%`, `de ${fu.coorte_2o_mes} que entraram há 2 a 4 meses`],
      ["Chegaram por convite", fu.pct_convite == null ? "—" : `${fu.pct_convite}%`, "das contas criadas no período"],
    ].map(card)),
    el("h3", { class: "subtitulo-bloco" }, "Estrela-guia por semana"),
    el("ul", { class: "barras", "aria-label": "Pessoas com ofício em 3 ou mais dias, por semana" }, fu.estrela_semanas.map((s) =>
      el("li", {}, el("span", { class: "barras-rotulo" }, `${s.semana.slice(8, 10)}/${s.semana.slice(5, 7)}`),
        el("span", { class: "barras-trilho" }, el("span", { class: "barras-valor", style: `width: ${(100 * s.pessoas) / maior}%` })),
        el("span", { class: "barras-numero" }, String(s.pessoas))))),
    el("h3", { class: "subtitulo-bloco" }, "Cadastros por origem"),
    table([
      { label: "Origem", render: (r) => r.origem },
      { label: "Cadastros", render: (r) => r.cadastros },
      { label: "Ofício em 48 h", render: (r) => `${r.ativaram_48h} (${pct(r.ativaram_48h, r.cadastros)})` },
      { label: "Assinaram", render: (r) => `${r.assinaram} (${pct(r.assinaram, r.cadastros)})` },
    ], fu.por_origem, "Nenhum cadastro no período."));
}

function renderMetrics(m) {
  return el("section", { class: "bloco" }, el("h2", {}, "Engajamento"),
    el("div", { class: "numeros" }, [
      ["Leram o texto do mês", `${m.leram_texto_mes} de ${m.ativos_portal}`, "abriram o PDF ou o áudio nos últimos 30 dias"],
      ["Marcaram leituras", m.marcaram_leitura, "contas com leitura marcada nos últimos 30 dias"],
      ["Conversas de dupla", m.conversas_semana, "registradas nesta semana"],
      ["Provas", `${m.provas_abertas} abertas`, `${m.provas_passa} passa · ${m.provas_ainda_nao} ainda não (total)`],
    ].map(([k, v, d]) => el("div", { class: "numero-card" },
      el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d)))));
}
