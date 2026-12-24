// Painel: aba E-mails (papéis acolhimento e membros). Para o suporte de "não recebi o e-mail":
// busca por pessoa (com o que o Auth e o sistema enviaram para ela), contas sem confirmar, a fila de
// cadastro e os últimos e-mails do sistema, com "Reenviar confirmação", "Enviar link de acesso" e
// "Reenviar". As funções ficam em supabase/migrations/20261211000000_emails.sql.
import { authMessage, el, formatDateTime, sb, toast } from "./sb.js";
import { vazio } from "./ui.js";

const ESTADOS = { entregue: ["entregue", "tag-ok"], enviando: ["enviando", ""], aguardando: ["na fila", "assid-esfriando"], erro: ["erro", "assid-ausente"] };

async function rpc(name, args = {}) {
  const { data, error } = await sb.rpc(name, args);
  if (error) throw error;
  return data;
}

const quando = (iso) => (iso ? formatDateTime(iso) : "—");
const minutos = (de, ate) => {
  if (!de || !ate) return null;
  const m = (new Date(ate) - new Date(de)) / 60000;
  return m < 1 ? "menos de 1 min" : m < 90 ? `${Math.round(m)} min` : `${Math.round(m / 60)} h`;
};

function tabela(colunas, linhas, vazioTexto) {
  if (!linhas.length) return vazio({ nivel: 0, texto: vazioTexto });
  return el("div", { class: "rolagem" }, el("table", { class: "tabela" },
    el("thead", {}, el("tr", {}, colunas.map((c) => el("th", { scope: "col" }, c.label)))),
    el("tbody", {}, linhas.map((r) => el("tr", {}, colunas.map((c) => el("td", { class: c.class ?? null }, c.render(r))))))));
}

/** Pede ao Auth o e-mail e acompanha a resposta por alguns segundos. */
async function pedirAuth(botao, id, tipo) {
  const texto = botao.textContent;
  botao.disabled = true;
  botao.textContent = "Enviando…";
  try {
    const pedido = await rpc("staff_pedir_email_auth", { p_user: id, p_tipo: tipo });
    let r = { pronto: false };
    for (let i = 0; i < 8 && !r.pronto; i++) {
      await new Promise((ok) => setTimeout(ok, 1500));
      r = await rpc("staff_resultado_pedido", { p_pedido: pedido });
    }
    if (!r.pronto) toast("Pedido feito. O Auth ainda não respondeu; confira em um minuto.");
    else if (r.ok) toast(tipo === "signup" ? "Confirmação reenviada." : "Link de acesso enviado.");
    else toast(r.mensagem || "O envio falhou.", "erro");
    botao.textContent = r.ok ? "Enviado" : texto;
    if (!r.ok) botao.disabled = false;
  } catch (err) {
    toast(authMessage(err), "erro");
    botao.disabled = false;
    botao.textContent = texto;
  }
}

function acoesConta(c) {
  return el("div", { class: "item-acoes" },
    !c.confirmada && el("button", { type: "button", class: "btn btn-pequeno", onclick: (e) => pedirAuth(e.currentTarget, c.id, "signup") }, "Reenviar confirmação"),
    el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => pedirAuth(e.currentTarget, c.id, "recover") }, "Enviar link de acesso"));
}

function fichaConta(c) {
  return el("article", { class: "bloco email-ficha" },
    el("h3", {}, c.nome || "(sem nome)", " ", el("span", { class: "ajuda" }, c.email)),
    el("dl", { class: "ficha-dados" },
      [["Conta", c.confirmada ? `confirmada em ${quando(c.confirmada)}` : el("span", { class: "tag assid-ausente" }, "e-mail não confirmado")],
        ["Criada", quando(c.criada)],
        ["Último login", quando(c.ultimo_login)],
        ["Confirmação enviada", quando(c.confirmacao_enviada)],
        ["Link de acesso enviado", quando(c.acesso_enviado)],
      ].map(([k, v]) => el("div", {}, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))),
    c.emails.length ? el("div", {}, el("p", { class: "rotulo" }, "Últimos e-mails do sistema"),
      el("ul", { class: "lista-filetes compacta" }, c.emails.map((m) => el("li", {},
        `${quando(m.criado)} · ${m.assunto} · `, m.erro ? el("span", { class: "tag assid-ausente" }, "erro") : m.entregue ? "entregue à Resend" : "na fila")))) : null,
    acoesConta(c));
}

export async function renderEmailsAdmin(area) {
  const d = await rpc("staff_emails");
  const r = d.resumo;
  const card = ([k, v, s]) => el("div", { class: "numero-card" },
    el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, s));

  const busca = el("input", { type: "search", placeholder: "E-mail ou nome de quem pediu ajuda", "aria-label": "Buscar conta", minlength: "3" });
  const resultado = el("div", { class: "painel-cartoes", "aria-live": "polite" });
  const buscar = async () => {
    const termo = busca.value.trim();
    if (termo.length < 3) return resultado.replaceChildren();
    try {
      const b = (await rpc("staff_emails", { p_busca: termo })).busca ?? [];
      resultado.replaceChildren(...(b.length ? b.map(fichaConta) : [el("p", { class: "ajuda" }, "Nenhuma conta com esse e-mail ou nome. Se a pessoa entrou na fila de cadastro, ela aparece mais abaixo.")]));
    } catch (err) { toast(authMessage(err), "erro"); }
  };
  let t;
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(buscar, 400); });

  area.replaceChildren(...[
    el("p", { class: "secundario prosa intro-aba" }, "Para quem diz que o e-mail não chegou: busque a pessoa, veja o que foi enviado e reenvie. A confirmação de conta e o link de acesso saem pelo Auth; os avisos do sistema (reunião, grau, provas…) saem em lote a cada minuto pela Resend, e o que ela recusar volta para a fila sozinho."),
    el("section", { class: "bloco", "aria-labelledby": "t-busca-email" },
      el("h2", { id: "t-busca-email" }, "Buscar uma pessoa"),
      el("div", { class: "filtros" }, busca),
      resultado),
    el("div", { class: "numeros" }, [
      ["Contas novas (7 dias)", r.contas_7d, `${r.confirmadas_7d} confirmaram o e-mail`],
      ["Sem confirmar", r.pendentes, r.fila ? `e ${r.fila} na fila de cadastro` : "contas que ainda não abriram o link"],
      ["Tempo até confirmar", r.confirmar_min == null ? "—" : `${String(r.confirmar_min).replace(".", ",")} min`, "mediana dos últimos 7 dias, do envio ao clique"],
      ["Avisos do sistema (24 h)", r.enviados_24h, `${r.atraso_min == null ? "" : `atraso mediano de ${String(r.atraso_min).replace(".", ",")} min · `}${r.aguardando} na fila · ${r.erros_7d} com erro na semana`],
    ].map(card)),

    el("section", { class: "bloco", "aria-labelledby": "t-pendentes" },
      el("h2", { id: "t-pendentes" }, `Sem confirmar (${d.pendentes.length})`),
      el("p", { class: "ajuda intro-aba" }, "Contas criadas que ainda não abriram o link de confirmação. “Reenviar confirmação” manda o mesmo e-mail de novo; “Enviar link de acesso” manda o link de senha nova, que também confirma o e-mail."),
      tabela([
        { label: "Pessoa", render: (c) => el("span", {}, el("span", { class: "pessoa-nome" }, c.nome || "(sem nome)"), el("br"), el("span", { class: "ajuda" }, c.email)) },
        { label: "Criada", render: (c) => quando(c.criada) },
        { label: "Último envio", render: (c) => quando([c.enviado, c.acesso_enviado].filter(Boolean).sort().at(-1)) },
        { label: "", class: "dir", render: (c) => acoesConta({ ...c, confirmada: null }) },
      ], d.pendentes, "Todas as contas confirmaram o e-mail.")),

    d.fila.length ? el("section", { class: "bloco", "aria-labelledby": "t-fila" },
      el("h2", { id: "t-fila" }, "Fila de cadastro"),
      el("p", { class: "ajuda intro-aba" }, "Quem pediu para entrar quando o teto de envios estava perto. A fila manda o link sozinha, 2 por minuto."),
      tabela([
        { label: "Pessoa", render: (f) => el("span", {}, f.nome, el("br"), el("span", { class: "ajuda" }, f.email)) },
        { label: "Pediu em", render: (f) => quando(f.criado) },
        { label: "Situação", render: (f) => (f.erro ? el("span", { class: "tag assid-ausente" }, f.erro)
          : f.enviado ? `link enviado em ${quando(f.enviado)} (${minutos(f.criado, f.enviado)} de espera)` : `esperando${f.assinou ? " · assinou, na frente" : ""}`) },
      ], d.fila, "")) : null,

    el("section", { class: "bloco", "aria-labelledby": "t-recentes" },
      el("h2", { id: "t-recentes" }, "Últimos avisos do sistema"),
      tabela([
        { label: "Para", render: (m) => el("span", {}, m.nome ?? "", m.nome ? el("br") : null, el("span", { class: "ajuda" }, m.para)) },
        { label: "Assunto", render: (m) => m.assunto },
        { label: "Criado", render: (m) => quando(m.criado) },
        { label: "Situação", render: (m) => {
          const [txt, cls] = ESTADOS[m.estado] ?? [m.estado, ""];
          return el("span", { title: m.erro ?? "" }, el("span", { class: `tag ${cls}` }, txt),
            m.estado === "entregue" ? el("span", { class: "ajuda" }, ` em ${minutos(m.criado, m.entregue)}`) : null,
            m.tentativas ? el("span", { class: "ajuda" }, ` · ${m.tentativas} ${m.tentativas === 1 ? "nova tentativa" : "novas tentativas"}`) : null);
        } },
        { label: "", class: "dir", render: (m) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try { await rpc("staff_reenviar_email", { p_id: m.id }); toast("Na fila: sai em até um minuto."); b.textContent = "Na fila"; }
          catch (err) { toast(authMessage(err), "erro"); b.disabled = false; }
        } }, "Reenviar") },
      ], d.recentes, "Nenhum aviso enviado ainda."))].filter(Boolean));
}
