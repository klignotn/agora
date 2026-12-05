// @ts-check
// Livro do grau: o diário, os sonhos, as meditações e as leituras guardadas de um grau, numa página
// de impressão (salvar em PDF pelo navegador). livro.html?grau=N abre um grau já vivido (nunca acima
// do atual); sem o parâmetro, abre o grau atual, ainda em curso. Tudo vem do próprio dono (RLS).
import { authMessage, el, gradeLabel, icon, requireSession, sb, toast } from "./sb.js";
import { dataLonga, diaDoPlaneta, PLANETAS } from "./oficio.js";
import { GRAUS, selo } from "./ui.js";
import { TIPOS_MACROBIO } from "./diario.js";

const app = document.getElementById("app");
const NOME_TIPO = Object.fromEntries(TIPOS_MACROBIO.map(([k, n]) => [k, n]));
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const diaBR = (ts) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(ts));
const comAno = (iso) => { const [a, m, d] = iso.slice(0, 10).split("-").map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };
const paragrafos = (texto) => (texto ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => el("p", {}, p));
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** Os graus que a pessoa já viveu (pelo histórico), do menor ao atual. */
function grausVividos(me) {
  const vistos = (me.history ?? []).flatMap((h) => [h.from, h.to]);
  return [...new Set([...vistos, me.grade_level])].filter((n) => n != null && n <= me.grade_level).sort((a, b) => a - b);
}

/** Início e fim (datas de Brasília) da última passagem pelo grau n; fim null = grau atual. */
function periodo(me, n) {
  const hist = me.history ?? [];
  const i = hist.findLastIndex((h) => h.to === n);
  let ini = i >= 0 ? hist[i].at : null;
  let fim = i >= 0 ? hist[i + 1]?.at ?? null : null;
  if (!ini && n === me.grade_level) ini = me.grade_since ?? me.created_at;
  if (!ini && n === 0) { ini = me.created_at; fim = hist[0]?.at ?? null; }
  if (n === me.grade_level) fim = null;
  return { ini: ini && diaBR(ini), fim: fim && diaBR(fim) };
}

const ordem = (a, b) => a.date.localeCompare(b.date) || (a.hour ?? "").localeCompare(b.hour ?? "") || (a.created_at ?? "").localeCompare(b.created_at ?? "");

function parte(id, titulo, ajuda, itens, desenhar) {
  if (!itens.length) return null;
  return el("section", { class: "livro-parte", "aria-labelledby": `t-${id}` },
    el("h2", { id: `t-${id}` }, titulo),
    el("p", { class: "ajuda" }, ajuda),
    ...itens.map(desenhar));
}

const anotacao = (j) => el("article", { class: "livro-entrada" },
  el("p", { class: "meta" }, dataLonga(j.date)),
  ...paragrafos(j.body));

const sonho = (j) => el("article", { class: "livro-entrada" },
  el("p", { class: "meta" }, [dataLonga(j.date), j.hour && j.hour.slice(0, 5).replace(":", "h"), NOME_TIPO[j.dream_type]].filter(Boolean).join(", ")),
  j.title && el("h3", {}, j.title),
  j.intention && el("p", { class: "rotulo-interno" }, `Intenção da noite: ${j.intention}`),
  ...paragrafos(j.body),
  j.tags?.length > 0 && el("p", { class: "tags" }, `Imagens: ${j.tags.join(", ")}`));

const meditacao = (j) => el("article", { class: "livro-entrada" },
  el("p", { class: "meta" }, [dataLonga(j.date),
    j.duration_min != null && `${String(j.duration_min).replace(".", ",")} min`,
    j.intensity != null && `intensidade ${j.intensity} de 5`].filter(Boolean).join(", ")),
  j.title && el("h3", {}, j.title),
  ...paragrafos(j.body),
  j.felt && el("p", { class: "rotulo-interno" }, "No corpo"),
  ...paragrafos(j.felt));

const leitura = (c) => el("article", { class: "livro-entrada" },
  el("p", { class: "meta" }, `${dataLonga(c.date)}, ${diaDoPlaneta(c.planet)} ${PLANETAS[c.planet]?.simbolo ?? ""}${c.kind === "raro" ? ", fragmento raro" : c.recovered ? ", recuperado na Vigília" : ""}`),
  el("h3", {}, c.title),
  c.context && el("p", { class: "meta" }, c.context),
  ...paragrafos(c.body),
  c.source && el("p", { class: "fonte" }, c.source));

async function montar(me, n, graus) {
  const { ini, fim } = periodo(me, n);
  const [{ data: journal, error }, { data: flor }] = await Promise.all([
    sb.from("journal_entries").select("*").eq("grade_level", n),
    sb.rpc("my_florilegio"),
  ]);
  if (error) throw error;
  const doGrau = (journal ?? []).slice().sort(ordem);
  const notas = doGrau.filter((j) => j.kind === "grau" && j.body);
  const sonhos = doGrau.filter((j) => j.kind === "sonho" && j.body);
  const meditacoes = doGrau.filter((j) => j.kind === "meditacao");
  const leituras = (flor?.open ?? []).filter((c) => ini && c.date >= ini && (!fim || c.date < fim)).sort(ordem);
  const nome = me.name ?? flor?.name ?? "";
  const g = GRAUS[n];
  document.title = `Livro do ${gradeLabel(n)} · ${nome} · Ágora`;

  const escolha = graus.length > 1 && el("label", { class: "livro-escolha" }, "Grau ",
    el("select", { id: "livro-grau", onchange: (e) => abrir(me, Number(e.target.value), graus) },
      ...graus.map((x) => el("option", { value: x, selected: x === n }, `${gradeLabel(x)}, ${GRAUS[x].nome}${x === me.grade_level ? " (atual)" : ""}`))));
  const sumario = [
    notas.length && plural(notas.length, "anotação do diário", "anotações do diário"),
    sonhos.length && plural(sonhos.length, "sonho", "sonhos"),
    meditacoes.length && plural(meditacoes.length, "meditação", "meditações"),
    leituras.length && plural(leituras.length, "leitura do Florilégio", "leituras do Florilégio"),
  ].filter(Boolean);
  const vazio = !sumario.length;

  app.replaceChildren(...[
    el("div", { class: "flor-barra" },
      !vazio && el("button", { type: "button", class: "btn", onclick: () => print() }, icon("arquivo", "16"), "Salvar em PDF ou imprimir"),
      escolha,
      el("a", { class: "btn btn-linha", href: "perfil.html#diario" }, "Voltar ao perfil")),
    !vazio && impressao(n),
    el("section", { class: "flor-capa livro-capa" },
      selo(n, 120),
      el("p", { class: "rotulo" }, "Ágora · escola livre"),
      el("h1", {}, "Livro do grau"),
      el("p", { class: "grau" }, `${gradeLabel(n)}, ${g?.nome ?? ""}`),
      el("p", { class: "nome" }, nome),
      ini && el("p", { class: "secundario" }, !fim ? `Desde ${comAno(ini)}, grau em curso`
        : `De ${ini.slice(0, 4) === fim.slice(0, 4) ? comAno(ini).slice(0, -8) : comAno(ini)} a ${comAno(fim)}`),
      sumario.length > 0 && el("ul", { class: "livro-sumario", "aria-label": "Neste livro" }, ...sumario.map((s) => el("li", {}, s)))),
    vazio && el("p", { class: "secundario livro-vazio" }, "Ainda não há nada escrito neste grau. O livro se monta sozinho com o diário, os sonhos, as meditações e as leituras que você guarda no Florilégio. ",
      el("a", { class: "link link-ouro", href: "perfil.html#diario" }, "Abrir o diário")),
    parte("diario", "Diário", "O que você anotou ao longo do grau, na ordem dos dias.", notas, anotacao),
    parte("sonhos", "Sonhos", "Os sonhos registrados, com a intenção da noite quando houve.", sonhos, sonho),
    parte("meditacoes", "Meditações", "As meditações com o sigilo: o que apareceu e o que o corpo sentiu.", meditacoes, meditacao),
    parte("florilegio", "Florilégio", "As leituras do dia que você guardou durante o grau.", leituras, leitura),
    !vazio && el("p", { class: "livro-colofao" }, `Livro composto na Ágora em ${comAno(diaBR(Date.now()))}.`),
  ].filter(Boolean));
}


// ---------- Livro impresso (plano anual com livro) ----------
// Quem assina o anual com livro pede a impressão de um livro por ano: salva este livro em PDF pelo
// navegador e envia o arquivo (bucket "livros", pasta da própria pessoa). A equipe vê o PDF e o
// endereço de entrega, imprime e manda o rastreio por e-mail. Sem o plano, nada aparece (ou o
// convite, quando o plano estiver aberto no config.js).
const STATUS_PEDIDO = { recebido: "Recebido", em_impressao: "Em impressão", enviado: "Enviado", cancelado: "Cancelado" };

function impressao(n) {
  const area = el("section", { class: "livro-impressao", "aria-labelledby": "t-impressao", "aria-live": "polite" });
  sb.rpc("meu_livro_impresso").then(({ data, error }) => {
    if (error || !data) return;
    const pedidos = data.pedidos ?? [];
    if (!data.plano && !pedidos.length) {
      if (window.AGORA_CONFIG?.planoLivro) {
        area.append(el("p", { class: "ajuda" }, "Quer este livro impresso e encadernado? Ele vem com o ",
          el("a", { class: "link link-ouro", href: "assinar.html" }, "plano anual com o livro"), "."));
      }
      return;
    }
    const lista = !pedidos.length ? null : el("ul", { class: "lista-simples" }, pedidos.map((p) => el("li", {},
      `${gradeLabel(p.grade_level)} · pedido em ${new Date(p.created_at).toLocaleDateString("pt-BR")} · ${STATUS_PEDIDO[p.status] ?? p.status}`,
      p.rastreio ? ` · rastreio ${p.rastreio}` : "")));
    const arquivo = el("input", { id: "livro-pdf", type: "file", accept: "application/pdf" });
    const aceite = el("input", { id: "livro-aceite", type: "checkbox" });
    const enviar = el("button", { type: "submit", class: "btn btn-pequeno" }, "Pedir a impressão");
    const form = !data.pode ? null : el("form", { class: "formulario", onsubmit: async (e) => {
      e.preventDefault();
      const f = arquivo.files?.[0];
      if (!f) return toast("Escolha o PDF do livro.", "erro");
      if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) return toast("O arquivo precisa ser um PDF.", "erro");
      if (f.size > 40 * 1024 * 1024) return toast("O PDF passa de 40 MB.", "erro");
      if (!aceite.checked) return toast("Marque a autorização para a equipe ler o PDF.", "erro");
      enviar.disabled = true;
      try {
        const { data: { user } } = await sb.auth.getUser();
        const caminho = `${user.id}/grau-${n}-${Date.now()}.pdf`;
        const up = await sb.storage.from("livros").upload(caminho, f, { contentType: "application/pdf" });
        if (up.error) throw up.error;
        const { error: err } = await sb.rpc("pedir_livro", { p_grade: n, p_path: caminho });
        if (err) throw err;
        toast("Pedido recebido. Você recebe um e-mail quando o livro for enviado.");
        area.replaceWith(impressao(n));
      } catch (err) {
        enviar.disabled = false;
        toast(authMessage(err), "erro");
      }
    } },
      el("p", { class: "secundario" }, `1. Use "Salvar em PDF ou imprimir" acima e salve o livro do ${gradeLabel(n)} como PDF. 2. Envie o arquivo aqui.`),
      el("div", {}, el("label", { for: "livro-pdf" }, "PDF do livro (até 40 MB)"), arquivo),
      el("label", { class: "check" }, aceite, el("span", {}, "Autorizo a equipe da Ágora a abrir este PDF só para imprimir e enviar o livro.")),
      enviar);
    area.append(
      el("h2", { id: "t-impressao" }, "Livro impresso"),
      el("p", { class: "secundario" }, data.pode ? "O seu plano inclui um livro do grau impresso e enviado pelo correio por ano de assinatura." : data.motivo ?? ""),
      form, lista);
  });
  return area;
}
async function abrir(me, n, graus) {
  const url = new URL(location.href);
  url.searchParams.set("grau", String(n));
  history.replaceState(null, "", url);
  app.setAttribute("aria-busy", "true");
  try {
    await montar(me, n, graus);
    document.getElementById("livro-grau")?.focus();
  } catch (err) {
    app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
  } finally {
    app.removeAttribute("aria-busy");
  }
}

await requireSession();
try {
  const { data: me, error } = await sb.rpc("my_profile");
  if (error) throw error;
  const graus = grausVividos(me);
  const pedido = Number.parseInt(new URLSearchParams(location.search).get("grau") ?? "", 10);
  const n = graus.includes(pedido) ? pedido : me.grade_level;
  await montar(me, n, graus);
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
