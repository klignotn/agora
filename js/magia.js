// Magia na Prática: a vitrine dos assinantes. O ritual do mês, oficinas, o encontro ao vivo e a
// biblioteca, mais as horas planetárias do dia. Quem não assina vê títulos, resumos e prévias
// e as horas planetárias de hoje; quem assina abre tudo. O conteúdo vem de magia_lista(), que já filtra.
import { authMessage, el, icon, ajustarNavegacao, formatDateTime, gradeLabel, openFile, requireSession, sb, setGradeAccent, signedUrl } from "./sb.js";
import { markdown } from "./markdown.js";
import { quadroHoras } from "./horas-quadro.js";
import { apresentarParte } from "./jornada.js";
import { vazio } from "./ui.js";
import { cartaoOniromante } from "./oniromante.js";
import { secaoSorte } from "./sorte.js";
import { secaoNascimento } from "./nascimento.js";
import { secaoAgendar } from "./agendar.js";
import { secaoCirculos } from "./circulos.js";
import { montarTarot } from "./tarot.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, assinante = false, itens = [], leituras = [];
const assinarHref = () => `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;

const SECOES = [
  ["ritual", "O ritual do mês", "Um rito por lunação, com o passo a passo e o áudio para fazer em casa."],
  ["oficina", "Oficinas", "Gravações práticas: talismãs, sigilos, incensos, velas, consagração de objetos."],
  ["ao_vivo", "Ao vivo", "Um encontro por mês de perguntas e respostas, com a gravação depois."],
  ["biblioteca", "Biblioteca", "Os PDFs de estudo, reunidos num só lugar."],
];

// ---------- Horas planetárias ----------
// Hoje, para todos; os próximos sete dias, para quem assina. O quadro é o mesmo da página pública.
function renderHoras() {
  const depois = !assinante && el("div", { class: "magia-trancado" }, icon("cadeado", "16"),
    el("p", {}, "Os próximos sete dias, para planejar a semana, são para assinantes. ",
      el("a", { class: "link link-ouro", href: assinarHref() }, "Assinar")));
  return el("section", { class: "bloco magia-horas", "aria-labelledby": "t-horas" },
    el("h2", { id: "t-horas" }, "Horas planetárias"),
    el("p", { class: "secundario prosa" }, "Na tradição, cada dia e cada hora têm um planeta regente. As horas planetárias dividem o dia, do nascer ao pôr do sol, e a noite, do pôr ao nascer, em doze partes cada, que mudam de tamanho com as estações. Use para escolher a hora da prática."),
    quadroHoras({ semana: assinante, depois: depois || null }));
}

// ---------- Conteúdo ----------

function midia(item) {
  const partes = [];
  if (item.youtube_id) {
    const box = el("div", { class: "video" });
    box.append(el("button", { type: "button", "aria-label": `Assistir: ${item.title}`,
      onclick: () => box.replaceChildren(el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${item.youtube_id}?autoplay=1&rel=0&modestbranding=1`,
        title: item.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true })) },
      el("img", { src: `https://i.ytimg.com/vi/${item.youtube_id}/hqdefault.jpg`, alt: "", loading: "lazy" }), icon("video", "32")));
    partes.push(box);
  }
  if (item.audio_path) {
    const audio = el("audio", { controls: true, preload: "none", class: "magia-audio" });
    signedUrl("magia", item.audio_path).then((u) => { audio.src = u; }).catch(() => {});
    partes.push(audio);
  }
  if (item.body) partes.push(el("div", { class: "prosa magia-texto" }, ...markdown(item.body).nos));
  const acoes = el("div", { class: "item-acoes" },
    item.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "magia", item.pdf_path) }, icon("arquivo", "16"), "Abrir o PDF"),
    item.kind === "ao_vivo" && item.link && (!item.starts_at || new Date(item.starts_at).getTime() > Date.now() - 3 * 3600e3)
      && el("a", { class: "btn btn-pequeno", href: item.link, target: "_blank", rel: "noopener" }, "Entrar na sala", icon("seta-fora", "16")));
  if (acoes.childElementCount) partes.push(acoes);
  return partes;
}

function cartao(item) {
  const formatos = [item.tem_video && "vídeo", item.tem_audio && "áudio", item.tem_pdf && "PDF", item.tem_texto && "texto"].filter(Boolean);
  const det = [item.starts_at && formatDateTime(item.starts_at), item.duration_min ? `${item.duration_min} min` : null, formatos.join(", ")].filter(Boolean).join(" · ");
  const corpo = el("div", { class: "magia-corpo", hidden: true });
  const art = el("article", { class: `magia-item${item.locked ? " bloqueado" : ""}`, id: `m-${item.id}` },
    el("h3", { class: "magia-titulo" }, item.locked && icon("cadeado", "16"), item.title),
    item.antecipado && el("p", { class: "selo-antecipado" }, item.liberado_em && new Date(item.liberado_em) > new Date()
      ? `Antes para o plano anual · abre para todos em ${new Date(item.liberado_em).toLocaleDateString("pt-BR")}` : "Antes para o plano anual"),
    det && el("p", { class: "item-det" }, det),
    item.summary && el("p", { class: "secundario" }, item.summary),
    item.preview && el("p", { class: "magia-previa prosa" }, item.preview));
  if (item.locked) {
    art.append(el("p", { class: "magia-trancado" }, icon("cadeado", "16"),
      el("span", {}, "O conteúdo completo é para assinantes. "), el("a", { class: "link link-ouro", href: assinarHref() }, "Assinar")));
  } else if (item.body || item.youtube_id || item.audio_path || item.pdf_path || item.link) {
    const botao = el("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-expanded": "false", onclick: () => {
      const abrir = corpo.hidden;
      if (abrir && !corpo.childElementCount) corpo.append(...midia(item));
      corpo.hidden = !abrir;
      botao.setAttribute("aria-expanded", String(abrir));
      botao.textContent = abrir ? "Fechar" : "Abrir";
    } }, "Abrir");
    art.append(botao, corpo);
  }
  return art;
}


/** Biblioteca: os PDFs e links das leituras do grau, juntos, sem procurar no estudo. */
function renderLeiturasDoGrau() {
  const comArquivo = leituras.filter((r) => r.locked !== "subgrau" && (r.pdf_path || r.url || r.file_locked));
  if (!comArquivo.length) return null;
  return el("div", { class: "magia-leituras" },
    el("h3", {}, `Leituras · ${gradeLabel(me.grade_level)}`),
    el("ul", { class: "lista-filetes" }, comArquivo.map((r) => el("li", { class: "linha-acao" },
      el("div", {}, el("p", {}, `${r.author} · ${r.title}`), el("p", { class: "ajuda" }, [r.excerpt, r.layer].filter(Boolean).join(" · "))),
      r.file_locked
        ? el("a", { class: "cadeado", href: assinarHref() }, icon("cadeado", "16"), "com a assinatura")
        : el("div", { class: "item-acoes" },
          r.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", r.pdf_path) }, icon("arquivo", "16"), "PDF"),
          r.url && el("a", { class: "btn btn-linha btn-pequeno", href: r.url, target: "_blank", rel: "noopener" }, "Link", icon("seta-fora", "16")))))));
}
function render() {
  const cabeca = el("header", { class: "magia-cabeca" },
    el("p", { class: "rotulo" }, assinante ? "Para assinantes" : el("span", {}, icon("cadeado", "16"), " Para assinantes")),
    el("h1", {}, "Magia na Prática"),
    el("p", { class: "secundario prosa" }, "A prática diária é de todos. Aqui fica o que leva a prática para a vida: rituais completos, oficinas, o encontro ao vivo com perguntas e respostas e a biblioteca de estudo."));
  const blocos = [cabeca];
  if (!assinante) {
    blocos.push(el("section", { class: "bloco magia-convite" },
      el("h2", {}, "O que a assinatura abre"),
      el("ul", { class: "magia-lista-beneficios" },
        el("li", {}, el("strong", {}, "O ritual do mês"), ", com passo a passo e áudio"),
        el("li", {}, el("strong", {}, "Oficinas gravadas"), ": talismãs, sigilos, incensos, velas"),
        el("li", {}, el("strong", {}, "Encontro ao vivo"), " mensal de perguntas e respostas, com gravação"),
        el("li", {}, el("strong", {}, "Os PDFs e links das leituras"), " do seu grau, todos reunidos na biblioteca"),
        el("li", {}, el("strong", {}, "Horas planetárias"), " dos próximos sete dias, e a prática marcada com aviso na hora do planeta"),
        el("li", {}, el("strong", {}, "O arquivo das leituras"), ", a sorte do dia e o céu do seu nascimento"),
        el("li", {}, el("strong", {}, "Círculos de leitura"), " do seu grau, com um encontro por mês"),
        el("li", {}, el("strong", {}, "Análise do diário por IA"), " e o ", el("strong", {}, "grupo dos assinantes"), " no WhatsApp")),
      el("a", { class: "btn", href: assinarHref() }, "Assinar por R$ 29,90 por mês")));
  }
  blocos.push(cartaoOniromante(me, { assinarHref: assinarHref() }));
  blocos.push(renderHoras());
  const ctx = { me, assinante, assinarHref: assinarHref() };
  blocos.push(secaoAgendar(ctx));
  blocos.push(secaoSorte(ctx));
  blocos.push(el("section", { class: "bloco magia-arquivo" },
    el("h2", {}, "Arquivo das leituras"),
    el("p", { class: "secundario prosa" }, "Todas as leituras do dia que já passaram, com busca por palavra e por planeta, e a pergunta ao texto."),
    el("a", { class: "btn btn-linha btn-pequeno", href: "leituras.html" }, "Abrir o arquivo")));
  blocos.push(secaoNascimento(ctx));
  blocos.push(secaoCirculos(ctx));
  for (const [kind, titulo, texto] of SECOES) {
    const doTipo = itens.filter((i) => i.kind === kind);
    const doGrau = kind === "biblioteca" ? renderLeiturasDoGrau() : null;
    blocos.push(el("section", { class: "bloco", "aria-labelledby": `t-${kind}` },
      el("h2", { id: `t-${kind}` }, titulo),
      el("p", { class: "secundario prosa" }, texto),
      doGrau,
      doTipo.length ? el("div", { class: "magia-grade" }, doTipo.map(cartao))
        : !doGrau && el("p", { class: "ajuda" }, "Em breve.")));
  }
  // Duas abas: a prática de sempre e o curso de tarô (com o selo de novo). O endereço guarda a aba:
  // #taro (a grade) ou #taro-N (a aula); sem nada, abre a prática.
  const [cabecaBloco, ...resto] = blocos;
  const painelPratica = el("div", { class: "magia-painel", id: "painel-pratica", role: "tabpanel", "aria-labelledby": "aba-pratica" }, ...resto);
  const painelTaro = el("div", { class: "magia-painel", id: "painel-taro", role: "tabpanel", "aria-labelledby": "aba-taro", hidden: true });
  const aba = (id, rotulo, ...extra) => el("button", { type: "button", role: "tab", id: `aba-${id}`, "aria-controls": `painel-${id}`,
    "aria-selected": "false", onclick: () => { history.pushState(null, "", id === "taro" ? "#taro" : location.pathname + location.search); mostrarAba(); } },
    rotulo, ...extra);
  const abas = el("div", { class: "abas abas-portal magia-abas", role: "tablist", "aria-label": "Partes de Magia na Prática" },
    aba("pratica", "Prática"),
    aba("taro", "Tarô", el("span", { class: "tag tag-ouro magia-novo" }, "Novo"), !assinante && icon("cadeado", "16")));
  app.replaceChildren(el("div", { class: "magia" }, cabecaBloco, abas, painelPratica, painelTaro));
  let tarot = null;
  function mostrarAba() {
    const taro = location.hash.startsWith("#taro");
    painelPratica.hidden = taro;
    painelTaro.hidden = !taro;
    document.getElementById("aba-pratica").setAttribute("aria-selected", String(!taro));
    document.getElementById("aba-taro").setAttribute("aria-selected", String(taro));
    if (!taro) return;
    if (!tarot) tarot = montarTarot(painelTaro, { me, assinante, assinarHref: assinarHref() });
    else tarot.atualizar();
  }
  // Setas do teclado entre as abas (padrão de tablist).
  abas.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
    const outra = document.getElementById(e.target.id === "aba-taro" ? "aba-pratica" : "aba-taro");
    outra.focus(); outra.click();
  });
  addEventListener("hashchange", mostrarAba);
  mostrarAba();
}

try {
  const [p, l] = await Promise.all([sb.rpc("my_profile"), sb.rpc("magia_lista")]);
  if (p.error) throw p.error;
  if (l.error) throw l.error;
  me = p.data;
  assinante = Boolean(l.data?.assinante);
  itens = l.data?.itens ?? [];
  const gc = await sb.rpc("grade_content", { p_level: me.grade_level });
  leituras = gc.data?.readings ?? [];
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  render();
  if (location.hash.startsWith("#m-")) document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: "center" });
  apresentarParte("magia", me);
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
