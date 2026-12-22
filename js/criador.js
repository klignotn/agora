// @ts-check
// Espaço de criação: cursos (rascunho → revisão → publicado pela equipe), aulas, vendas e o extrato.
// Quem tem banca no Mercado recebe os cursos junto com ela; para os outros, a equipe paga por fora. Aqui fica o
// livro-razão (venda, estorno, repasse, ajuste).
import { authMessage, el, formatDate, requireSession, sb, toast } from "./sb.js";
import { brl } from "./compra.js";

const area = /** @type {HTMLElement} */ (document.getElementById("criador"));
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const STATUS = { rascunho: "Rascunho", em_revisao: "Em revisão pela equipe", publicado: "Na vitrine", arquivado: "Arquivado" };
const TIPO = { venda: "Venda", estorno: "Estorno", repasse: "Repasse recebido", ajuste: "Ajuste" };

async function chamar(nome, args, ok) {
  const { data, error } = await sb.rpc(nome, args);
  if (error) { toast(authMessage(error), "erro"); return null; }
  if (ok) toast(ok);
  return data ?? true;
}

function formCurso(c) {
  const f = el("form", { class: "formulario", novalidate: true },
    el("div", {}, el("label", {}, "Título", el("input", { name: "titulo", type: "text", maxlength: "160", required: true, value: c?.titulo ?? "" }))),
    el("div", {}, el("label", {}, "Resumo (uma ou duas frases)", el("input", { name: "resumo", type: "text", maxlength: "400", value: c?.resumo ?? "" }))),
    el("div", {}, el("label", {}, "Descrição: o que é, para quem, o que se aprende", el("textarea", { name: "descricao", rows: "6", maxlength: "20000" }, c?.descricao ?? ""))),
    el("div", {}, el("label", {}, "Formato", el("select", { name: "formato" },
      el("option", { value: "curso", selected: c?.formato !== "oficina" }, "Curso gravado"),
      el("option", { value: "oficina", selected: c?.formato === "oficina" }, "Oficina")))),
    el("div", {}, el("label", {}, "Preço (R$)", el("input", { name: "preco", type: "number", min: "5", max: "5000", step: "0.10", required: true, value: c?.preco ?? "" }))),
    el("button", { class: "btn btn-pequeno", type: "submit" }, c ? "Salvar o curso" : "Criar o curso"));
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(f);
    const r = await chamar("criador_salvar_curso", {
      p_id: c?.id ?? null, p_titulo: d.get("titulo"), p_resumo: d.get("resumo"), p_descricao: d.get("descricao"),
      p_formato: d.get("formato"), p_preco: Number(d.get("preco")),
    }, "Curso salvo.");
    if (r) await carregar();
  });
  return f;
}

function formAula(curso, a) {
  const f = el("form", { class: "formulario formulario-linha", novalidate: true },
    el("input", { name: "posicao", type: "number", min: "1", value: a?.posicao ?? curso.aulas.length + 1, "aria-label": "Ordem", style: "width: 5rem" }),
    el("input", { name: "titulo", type: "text", maxlength: "160", required: true, placeholder: "Título da aula", value: a?.titulo ?? "", "aria-label": "Título da aula" }),
    el("input", { name: "youtube", type: "text", maxlength: "11", placeholder: "ID do vídeo no YouTube (11 caracteres)", value: a?.youtube_id ?? "", "aria-label": "ID do vídeo no YouTube" }),
    el("input", { name: "duracao", type: "number", min: "1", max: "600", placeholder: "min", value: a?.duracao_min ?? "", "aria-label": "Duração em minutos", style: "width: 6rem" }),
    el("label", { class: "check" }, el("input", { name: "aberta", type: "checkbox", checked: Boolean(a?.aberta) }), " aberta a todos"),
    el("button", { class: "btn btn-pequeno", type: "submit" }, a ? "Salvar" : "Adicionar aula"),
    a ? el("button", { class: "btn btn-linha btn-pequeno", type: "button", onclick: async () => {
      if (await chamar("criador_apagar_aula", { p_id: a.id }, "Aula apagada.")) await carregar();
    } }, "Apagar") : null);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = new FormData(f);
    const r = await chamar("criador_salvar_aula", {
      p_curso: curso.id, p_id: a?.id ?? null, p_posicao: Number(d.get("posicao")) || 1, p_titulo: d.get("titulo"), p_descricao: "",
      p_youtube_id: d.get("youtube"), p_duracao_min: Number(d.get("duracao")) || null, p_aberta: d.get("aberta") === "on",
    }, "Aula salva.");
    if (r) await carregar();
  });
  return f;
}

async function carregar() {
  const { data: p, error } = await sb.rpc("meu_painel_criador");
  if (error) throw error;
  if (!p) {
    area.replaceChildren(el("p", {}, "Este espaço abre quando a equipe aprova a sua proposta. ",
      el("a", { href: "cursos.html#t-criadores" }, "Mandar uma proposta")));
    return;
  }
  const editavel = (c) => c.status === "rascunho" || c.status === "em_revisao";
  area.replaceChildren(
    el("section", { class: "pub-artigo" },
      el("h2", {}, "A receber: ", brl(p.saldo)),
      el("p", { class: "secundario" }, "Você fica com 80% de cada venda. Com uma ", el("a", { href: "/minha-banca.html" }, "banca no Mercado"), " e a chave Pix conferida, os cursos entram no repasse de sexta-feira. Cada venda é liberada 33 dias depois, passado o prazo de desistência e o crédito do cartão. Sem banca, a equipe paga por fora e registra aqui."),
      p.extrato.length ? el("div", { class: "rolagem" }, el("table", { class: "tabela extrato" },
        el("thead", {}, el("tr", {}, el("th", {}, "Data"), el("th", {}, "Lançamento"), el("th", {}, "Curso"), el("th", {}, "Valor"))),
        el("tbody", {}, p.extrato.map((l) => el("tr", {}, el("td", {}, formatDate(l.em)), el("td", {}, TIPO[l.tipo] ?? l.tipo, l.nota ? ` (${l.nota})` : ""),
          el("td", {}, l.curso ?? "—"), el("td", { class: "valor" }, brl(l.valor)))))))
        : el("p", {}, "Nenhum lançamento ainda.")),
    el("section", { class: "pub-artigo" },
      el("h2", {}, "Seus cursos"),
      p.cursos.map((c) => el("article", { class: "curso-criador" },
        el("h3", {}, c.titulo), el("p", { class: "rotulo" }, STATUS[c.status] ?? c.status, ` · ${brl(c.preco)} · ${c.vendas} ${c.vendas === 1 ? "venda" : "vendas"}`),
        c.nota_equipe ? el("p", { class: "secundario" }, el("strong", {}, "Nota da equipe: "), c.nota_equipe) : null,
        el("p", {}, el("a", { href: `curso.html?c=${encodeURIComponent(c.slug)}` }, "Ver a página"),
          c.status === "publicado" ? el("span", {}, " · seu link: ", el("code", {}, `${location.origin}/curso.html?c=${c.slug}&ref=criador`)) : null),
        editavel(c) ? el("details", {}, el("summary", {}, "Editar o curso"), formCurso(c)) : null,
        el("h4", {}, "Aulas"),
        c.aulas.length ? c.aulas.map((a) => editavel(c) ? formAula(c, a) : el("p", {}, `${a.posicao}. ${a.titulo}`)) : el("p", { class: "secundario" }, "Nenhuma aula ainda."),
        editavel(c) ? formAula(c, null) : null,
        c.status === "rascunho" ? el("button", { class: "btn", type: "button", onclick: async () => {
          if (await chamar("criador_enviar_revisao", { p_id: c.id }, "Enviado para a equipe revisar.")) await carregar();
        } }, "Enviar para revisão") : null)),
      el("details", { class: "curso-criador" }, el("summary", {}, "Novo curso"), formCurso(null))));
}

try {
  await requireSession();
  await carregar();
} catch (err) {
  area.replaceChildren(el("p", { class: "erro" }, authMessage(err)));
}
