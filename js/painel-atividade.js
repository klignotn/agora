// @ts-check
// Painel: aba Atividade (papéis membros e acolhimento). Quem está entrando no portal e o que está
// fazendo, cada pessoa com o último acesso e cada dupla com o último acesso dos dois. As duplas são
// formadas só entre quem deu sinal nos últimos 7 dias e desfeitas quando alguém fica 14 dias sem
// entrar (ver supabase/migrations/20261210000000_atividade_duplas.sql). Só datas e contagens:
// nada de diário, anotações, mensagens ou pagamento.
import { authMessage, avatar, el, formatDate, gradeLabel, sb, toast } from "./sb.js";
import { vazio } from "./ui.js";

const ATIVIDADES = {
  oficio: "Ofício do dia completo",
  vela: "Velas acesas (presença diária)",
  texto: "Textos abertos (PDF ou áudio)",
  leitura: "Leituras marcadas",
  pratica: "Práticas registradas",
  conversa: "Conversas da dupla registradas",
  video: "Chamadas de vídeo da dupla",
  mensagem: "Mensagens nas conversas",
  mural: "Publicações no mural",
  encontro: "Presenças em encontros e rodas",
  taro: "Aulas de tarô estudadas",
};
const PAGINAS = {
  portal: "Portal", perfil: "Perfil e diário", sessao: "Conversa da dupla (vídeo)", conversa: "Conversas",
  caderno: "Cadernos", leituras: "Leituras", livro: "Livros", magia: "Magia e tarô", meditacao: "Meditação",
  florilegio: "Florilégio", busca: "Busca", pessoa: "Perfil de outra pessoa", avaliar: "Avaliar provas",
  diploma: "Diploma", pagamento: "Pagamento",
};
const SITUACOES = [
  ["", "Todas as situações"],
  ["semana", "Entraram nos últimos 7 dias"],
  ["esfriando", "Sem entrar há 7 a 13 dias"],
  ["sumidos", "Sem entrar há 14 dias ou mais"],
  ["nunca", "Nunca entraram"],
];
const DIA = 864e5;

const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / DIA) : null);

/** "hoje", "ontem", "há 5 dias", "há 3 semanas", "nunca". */
function quando(iso) {
  const d = diasDesde(iso);
  if (d == null) return "nunca";
  if (d <= 0) return "hoje";
  if (d === 1) return "ontem";
  if (d < 21) return `há ${d} dias`;
  if (d < 60) return `há ${Math.round(d / 7)} semanas`;
  return `em ${formatDate(iso)}`;
}

function situacao(iso) {
  const d = diasDesde(iso);
  if (d == null) return "nunca";
  if (d < 7) return "semana";
  if (d < 14) return "esfriando";
  return "sumidos";
}

/** Último acesso com a cor da situação: em dia, esfriando (7 a 13 dias) ou sumido (14+). */
function ultimoAcesso(iso) {
  const s = situacao(iso);
  const classe = { semana: "tag-ok", esfriando: "assid-esfriando", sumidos: "assid-ausente", nunca: "assid-ausente" }[s];
  return el("span", { class: `tag ${classe}` }, quando(iso));
}

function tabela(colunas, linhas, vazioTexto) {
  if (!linhas.length) return vazio({ nivel: 0, texto: vazioTexto });
  return el("div", { class: "rolagem" }, el("table", { class: "tabela" },
    el("thead", {}, el("tr", {}, colunas.map((c) => el("th", { scope: "col", class: c.class ?? null }, c.label)))),
    el("tbody", {}, linhas.map((r) => el("tr", {}, colunas.map((c) => el("td", { class: c.class ?? null }, c.render(r))))))));
}

function seletor(opcoes, valor, attrs) {
  return el("select", attrs, opcoes.map(([v, t]) => el("option", { value: v, selected: String(v) === String(valor) }, t)));
}

/** Colunas: pessoas que deram sinal em cada dia da janela. */
function graficoPorDia(porDia) {
  const W = 640, H = 180, E = 28, B = 22, T = 10;
  const maior = Math.max(1, ...porDia.map((d) => d.pessoas));
  const passo = (W - E) / Math.max(1, porDia.length);
  const larg = Math.max(2, passo * 0.7);
  const y = (v) => T + (H - T - B) * (1 - v / maior);
  const marcas = [0, Math.round(maior / 2), maior].filter((v, i, a) => a.indexOf(v) === i);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("class", "atividade-grafico");
  svg.setAttribute("role", "img");
  const ult = porDia.at(-1);
  svg.setAttribute("aria-label", `Pessoas ativas por dia, de ${formatDate(porDia[0]?.dia)} a ${formatDate(ult?.dia)}: máximo de ${maior}, hoje ${ult?.pessoas ?? 0}.`);
  const rotuloCada = porDia.length > 45 ? 14 : 7;
  svg.innerHTML =
    marcas.map((v) => `<line x1="${E}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="rgba(237,231,217,.12)"${v ? ' stroke-dasharray="3 3"' : ""}/>`
      + `<text x="${E - 6}" y="${y(v) + 3}" font-size="10" text-anchor="end" fill="rgba(237,231,217,.58)">${v}</text>`).join("")
    + porDia.map((d, i) => {
      const x = E + i * passo + (passo - larg) / 2;
      const h = Math.max(d.pessoas ? 1.5 : 0, H - B - y(d.pessoas));
      const dia = `${d.dia.slice(8, 10)}/${d.dia.slice(5, 7)}`;
      const hoje = i === porDia.length - 1;
      return `<rect x="${x.toFixed(1)}" y="${(H - B - h).toFixed(1)}" width="${larg.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="#C9A45A"${hoje ? "" : ' fill-opacity=".75"'}><title>${dia}: ${d.pessoas} ${d.pessoas === 1 ? "pessoa" : "pessoas"}</title></rect>`
        + ((porDia.length - 1 - i) % rotuloCada === 0 ? `<text x="${(x + larg / 2).toFixed(1)}" y="${H - 6}" font-size="10" text-anchor="middle" fill="rgba(237,231,217,.58)">${hoje ? "hoje" : dia}</text>` : "");
    }).join("");
  return svg;
}

function barras(itens, rotulo) {
  const maior = Math.max(1, ...itens.map((i) => i.valor));
  return el("ul", { class: "barras barras-largas", "aria-label": rotulo }, itens.map((i) =>
    el("li", {}, el("span", { class: "barras-rotulo" }, i.rotulo),
      el("span", { class: "barras-trilho" }, el("span", { class: "barras-valor", style: `width: ${(100 * i.valor) / maior}%` })),
      el("span", { class: "barras-numero" }, i.numero ?? String(i.valor)))));
}

/**
 * Troca de dupla pela equipe: quem sai (de uma dupla, ou uma pessoa sem dupla) e a nova dupla, do
 * mesmo grau. Quem ficar sozinho nos grupos desfeitos forma dupla entre si, se forem dois do mesmo grau.
 */
function abrirTroca(a, { grupo = null, pessoa = null }, recarregar) {
  const porId = new Map(a.pessoas.map((p) => [p.id, p]));
  const membros = grupo ? grupo.membros.map((m) => porId.get(m.id)).filter(Boolean) : [porId.get(pessoa)];
  const parceiros = (p) => {
    const g = a.duplas.find((d) => d.group_id === p.dupla);
    return g ? g.membros.filter((m) => m.id !== p.id).map((m) => m.name).join(" e ") : null;
  };
  const quem = seletor(membros.map((p) => [p.id, `${p.name} (${quando(p.visto)})`]), membros[0].id, { id: "troca-quem" });
  const nova = el("select", { id: "troca-nova" });
  const juntar = el("input", { type: "checkbox", checked: true });
  const avisar = el("input", { type: "checkbox", checked: true });
  const preencher = () => {
    const eu = porId.get(quem.value);
    const opcoes = a.pessoas
      .filter((p) => p.id !== eu.id && p.grade_level === eu.grade_level && !(grupo && p.dupla === grupo.group_id))
      .sort((x, y) => (x.dupla ? 1 : 0) - (y.dupla ? 1 : 0) || (diasDesde(x.visto) ?? 1e9) - (diasDesde(y.visto) ?? 1e9));
    nova.replaceChildren(
      el("option", { value: "" }, "Ninguém: só tirar da dupla"),
      ...opcoes.map((p) => el("option", { value: p.id }, `${p.name} · ${quando(p.visto)} · ${parceiros(p) ? `hoje com ${parceiros(p)}` : "sem dupla"}`)));
    const livre = opcoes.find((p) => !p.dupla && situacao(p.visto) === "semana");
    nova.value = livre ? livre.id : "";
  };
  quem.addEventListener("change", preencher);
  preencher();

  const enviar = el("button", { type: "submit", class: "btn", form: "form-troca" }, "Trocar dupla");
  const form = el("form", { id: "form-troca", class: "formulario" },
    el("label", { for: "troca-quem" }, "Quem sai da dupla atual"), quem,
    el("label", { for: "troca-nova" }, "Nova dupla (mesmo grau)"), nova,
    el("p", { class: "ajuda" }, "A lista começa por quem está sem dupla e entrou há menos tempo. Se a pessoa escolhida já tem dupla, ela sai dela."),
    el("label", { class: "check" }, juntar, " Juntar quem ficar sozinho (se forem dois do mesmo grau)"),
    el("label", { class: "check" }, avisar, " Avisar por e-mail as duplas novas e quem ficar sem dupla"));
  const dlg = el("dialog", { class: "largo" },
    el("div", { class: "dialogo" },
      el("div", { class: "dialogo-topo" }, el("h2", {}, "Trocar dupla"),
        el("button", { type: "button", class: "link", onclick: () => dlg.close() }, "Fechar")),
      form,
      el("div", { class: "dialogo-acoes" },
        el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"), enviar)));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    enviar.disabled = true;
    try {
      const { data, error } = await sb.rpc("staff_trocar_dupla", {
        p_pessoa: quem.value, p_nova: nova.value || null, p_juntar: juntar.checked, p_avisar: avisar.checked });
      if (error) throw error;
      const sos = data?.sozinhos ?? [];
      toast(`Dupla trocada.${sos.length ? ` Sem dupla agora: ${sos.join(", ")} (entra no sorteio diário).` : ""}`);
      dlg.close();
      recarregar();
    } catch (err) {
      toast(authMessage(err), "erro");
      enviar.disabled = false;
    }
  });
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

export async function renderAtividadeAdmin(area, dias = 30) {
  const { data: a, error } = await sb.rpc("staff_atividade", { p_dias: dias });
  if (error) throw error;
  const r = a.resumo;
  const periodo = seletor([[7, "Últimos 7 dias"], [30, "Últimos 30 dias"], [90, "Últimos 90 dias"]], a.dias, { "aria-label": "Período" });
  periodo.addEventListener("change", () => renderAtividadeAdmin(area, Number(periodo.value)));

  const card = ([k, v, d]) => el("div", { class: "numero-card" },
    el("p", { class: "rotulo" }, k), el("p", { class: "numero-valor" }, String(v)), el("p", { class: "ajuda" }, d));

  // Pessoas: filtros na tela (a lista vem inteira).
  const busca = el("input", { type: "search", placeholder: "Nome ou apelido", "aria-label": "Buscar pessoa" });
  const grau = seletor([["", "Todos os graus"], ...Array.from({ length: 9 }, (_, l) => [l, gradeLabel(l)])], "", { "aria-label": "Filtrar por grau" });
  const sit = seletor(SITUACOES, "", { "aria-label": "Filtrar por situação" });
  const lista = el("div", {});
  const nomeDupla = new Map();
  for (const d of a.duplas) nomeDupla.set(d.group_id, d.membros);
  const filtrar = () => {
    const termo = busca.value.trim().toLocaleLowerCase("pt-BR");
    const linhas = a.pessoas.filter((p) =>
      (!termo || `${p.name} ${p.nickname ?? ""}`.toLocaleLowerCase("pt-BR").includes(termo))
      && (grau.value === "" || p.grade_level === Number(grau.value))
      && (!sit.value || situacao(p.visto) === sit.value));
    const mostradas = linhas.slice(0, 300);
    lista.replaceChildren(
      el("p", { class: "ajuda contagem" }, `${linhas.length} ${linhas.length === 1 ? "pessoa" : "pessoas"}${linhas.length > mostradas.length ? ` (mostrando ${mostradas.length})` : ""}`),
      tabela([
        { label: "Pessoa", render: (p) => el("span", { class: "pessoa" }, avatar(p, "s"), el("span", { class: "pessoa-nome" }, p.name)) },
        { label: "Grau", render: (p) => gradeLabel(p.grade_level) },
        { label: "Último acesso", render: (p) => ultimoAcesso(p.visto) },
        { label: `Dias ativos (${a.dias})`, class: "numero", render: (p) => String(p.dias) },
        { label: "Atividades", render: (p) => (p.atividades
          ? el("span", { title: Object.entries(p.feito ?? {}).map(([k, v]) => `${ATIVIDADES[k] ?? k}: ${v}`).join("\n") }, String(p.atividades))
          : "—") },
        { label: "Dupla", render: (p) => {
          const outros = (nomeDupla.get(p.dupla) ?? []).filter((m) => m.id !== p.id);
          if (!(p.grade_level >= 0 && p.grade_level <= 7)) return "—";
          return el("span", {}, outros.length ? outros.map((m) => `${m.name} (${quando(m.visto)})`).join(", ") : "sem dupla", " ",
            el("button", { type: "button", class: "link link-ouro", onclick: () => abrirTroca(a, { pessoa: p.id }, recarregar) }, outros.length ? "trocar" : "formar dupla"));
        } },
      ], mostradas, "Ninguém com esses filtros."));
  };
  let t;
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(filtrar, 200); });
  grau.addEventListener("change", filtrar);
  sit.addEventListener("change", filtrar);

  const recarregar = () => renderAtividadeAdmin(area, a.dias);
  const atividades = a.atividades.filter((x) => ATIVIDADES[x.chave]);
  const emRisco = a.duplas.filter((d) => d.membros.some((m) => situacao(m.visto) !== "semana"));

  area.replaceChildren(...[
    el("div", { class: "linha-acao" },
      el("p", { class: "secundario prosa intro-aba" }, "Quem está entrando no portal e o que está fazendo. Um dia ativo é um dia em que a pessoa abriu o portal, acendeu a vela ou fez o ofício. Só datas e contagens: nunca o diário, as anotações ou as mensagens."),
      periodo),
    el("div", { class: "numeros" }, [
      ["Hoje", r.hoje, "pessoas que entraram hoje"],
      ["Últimos 7 dias", r.semana, `de ${r.contas} contas`],
      [`Últimos ${a.dias} dias`, r.periodo, "deram algum sinal no período"],
      ["Sumidas", r.sumidos, `do Grau I em diante, há 14 dias ou mais sem entrar${r.nunca ? ` · ${r.nunca} nunca entraram` : ""}`],
    ].map(card)),

    el("section", { class: "bloco", "aria-labelledby": "t-por-dia" },
      el("h2", { id: "t-por-dia" }, "Pessoas ativas por dia"),
      graficoPorDia(a.por_dia)),

    el("div", { class: "atividade-colunas" },
      el("section", { class: "bloco", "aria-labelledby": "t-fizeram" },
        el("h2", { id: "t-fizeram" }, "O que fizeram"),
        el("p", { class: "ajuda" }, `Quantas pessoas fizeram cada coisa nos últimos ${a.dias} dias (e quantas vezes, no total).`),
        atividades.length
          ? barras(atividades.map((x) => ({ rotulo: ATIVIDADES[x.chave], valor: x.pessoas, numero: `${x.pessoas} · ${x.vezes}×` })), "Pessoas por atividade")
          : vazio({ nivel: 0, texto: "Nenhuma atividade no período." })),
      el("section", { class: "bloco", "aria-labelledby": "t-paginas" },
        el("h2", { id: "t-paginas" }, "Páginas mais abertas"),
        el("p", { class: "ajuda" }, "Pessoas que abriram cada página nos últimos 7 dias."),
        a.paginas.length
          ? barras(a.paginas.slice(0, 12).map((x) => ({ rotulo: PAGINAS[x.pagina] ?? x.pagina, valor: x.pessoas })), "Pessoas por página")
          : vazio({ nivel: 0, texto: "O registro de páginas começou agora; os números aparecem nos próximos dias." }))),

    el("section", { class: "bloco", "aria-labelledby": "t-duplas" },
      el("h2", { id: "t-duplas" }, `Duplas (${a.duplas.length})`),
      el("p", { class: "ajuda intro-aba" }, "O sorteio diário (10h) só forma duplas entre quem entrou nos últimos 7 dias e junta quem tem ritmo parecido. Se alguém fica 14 dias sem entrar, a dupla é desfeita e quem está presente ganha outra no mesmo dia, com um aviso por e-mail. Quem sumiu volta ao sorteio quando voltar a entrar. Para trocar à mão, use “Trocar” na dupla ou “formar dupla” na lista de pessoas."),
      emRisco.length ? el("p", { class: "ajuda" }, `${emRisco.length} ${emRisco.length === 1 ? "dupla tem" : "duplas têm"} alguém sem entrar há 7 dias ou mais (no topo da lista).`) : null,
      tabela([
        { label: "Grau", render: (d) => gradeLabel(d.grade_level) },
        { label: "Quem", render: (d) => el("ul", { class: "dupla-acessos" }, d.membros.map((m) =>
          el("li", {}, el("span", {}, m.name), " ", ultimoAcesso(m.visto), m.ausente ? el("span", { class: "ajuda" }, " · troca no próximo sorteio") : null))) },
        { label: `Conversas (${a.dias} dias)`, class: "numero", render: (d) => String(d.conversas) },
        { label: "Desde", render: (d) => formatDate(d.desde) },
        { label: "", class: "dir", render: (d) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => abrirTroca(a, { grupo: d }, recarregar) }, "Trocar") },
      ], a.duplas, "Nenhuma dupla formada.")),

    a.trocas.length ? el("section", { class: "bloco", "aria-labelledby": "t-trocas" },
      el("h2", { id: "t-trocas" }, "Duplas desfeitas por ausência"),
      el("ul", { class: "lista-filetes compacta" }, a.trocas.map((x) =>
        el("li", {}, `${formatDate(x.quando)} · ${gradeLabel(x.grade_level)} · ${(x.nomes ?? []).join(" e ")}`)))) : null,

    el("section", { class: "bloco", "aria-labelledby": "t-pessoas" },
      el("h2", { id: "t-pessoas" }, "Pessoas"),
      el("div", { class: "filtros" }, busca, grau, sit),
      lista)].filter(Boolean));
  filtrar();
}
