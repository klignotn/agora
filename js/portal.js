// Portal do membro: onde estou, o que fazer este mês, próximo encontro e o estudo do grau.
import {
  authMessage, avatar, el, formatDate, formatDateTime, gradeLabel, icon, milhar, openFile, ajustarNavegacao, praticaLiberada, requireSession, ROMAN, sb, setGradeAccent, textLabel, toast, todayBR,
} from "./sb.js";
import { dateParts, describeMeeting, HORA } from "./agenda.js";
import {
  abrirComoFunciona, baixarIcs, descreveHorario, DIAS, horaCurta, linkGoogleAgenda, nomeSala, PERGUNTA_PADRAO, proximaConversa, quandoCurto, salaAberta, salaValida,
} from "./dupla.js";
import { aoSair, ehGrego, esqueleto, filete, GRAUS, GRAVURAS, imagemGravura, rascunho, selo, sigilo, transliterar, vazio } from "./ui.js";
import { renderOficio } from "./oficio.js";
import { renderSelosEtapa } from "./perfil-oficio.js";
import { playerLeitura } from "./player.js";
import { enviarOrigemUmaVez } from "./origem.js";

const app = document.getElementById("app");
const session = await requireSession();
enviarOrigemUmaVez(sb).catch(() => {});
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const DISCORD = "https://discord.com/invite/agoraobscur";

let grupo = null;
let oficio = null; // ofício de hoje (Grau I em diante): today_office()  // link do grupo dos assinantes (só vem para quem assina)
let me, grades, meetings, allMeetings = [], current, rel, reqs, reviews, notas = new Map(), presenca = null, meditacaoHoje = null;
let perguntaSelo = null; // pergunta_selo(): a nota da noite do selo, se ainda não respondida
let pratica = { sky: null, badges: [], stage: null }; // etapas da prática do grau (selos de etapa)

// ---------- Utilidades ----------

function assinarHref() {
  return `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;
}

const futureMeetings = () => meetings.filter((m) => m.date > todayBR());

/** "qua., 23 de dezembro" */
function longDate(iso) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "short", day: "numeric", month: "long" })
    .format(new Date(`${iso}T12:00:00-03:00`));
}

function storage(fn) {
  try { return fn(window.localStorage); } catch { return null; }
}

/** Registra que a pessoa abriu o texto do mês (medida de engajamento). */
function logOpen(textId, kind) {
  sb.rpc("log_text_open", { p_text: textId, p_kind: kind }).then(() => {}, () => {});
}

/**
 * Compara o grau e o subgrau de agora com os da última visita. Se avançou, devolve o aviso
 * de conclusão (com animação discreta) e grava a posição nova.
 */
function renderProgressNews(grade, sub) {
  const key = `agora:visto:${me.id}`;
  const now = { level: me.grade_level, sub: sub?.position ?? 1 };
  const before = storage((s) => JSON.parse(s.getItem(key) || "null"));
  storage((s) => s.setItem(key, JSON.stringify(now)));
  if (!before) return null;
  const subiuGrau = now.level > before.level;
  const novoSub = now.level === before.level && now.sub > before.sub;
  if (!subiuGrau && !novoSub) return null;
  justCompleted = novoSub ? before.sub : null;
  const nome = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)} · ${grade.name}`;
  const box = el("section", { class: "concluido", role: "status" },
    icon(subiuGrau ? GRADE_ICONS[me.grade_level] : "check", "24"),
    el("p", {}, subiuGrau
      ? `Você subiu para o ${nome}. As leituras, a prática e a nova dupla já estão aqui.`
      : `Subgrau ${before.level}.${before.sub} concluído. Começa agora o ${now.level}.${now.sub} · ${sub?.name ?? ""}.`),
    el("button", { type: "button", class: "link", "aria-label": "Fechar", onclick: () => box.remove() }, icon("fechar")));
  return box;
}
let justCompleted = null;

// ---------- A pergunta da noite do selo ----------

/** Uma vez por subida de grau, nos 7 dias seguintes: de 0 a 10, e por quê. Some ao responder ou dispensar. */
function renderPerguntaSelo() {
  if (!perguntaSelo) return null;
  const q = perguntaSelo;
  const porque = el("textarea", { id: "selo-porque", maxlength: "1000", rows: "3" });
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  const notas = el("div", { class: "notas" }, Array.from({ length: 11 }, (_, n) =>
    el("label", {}, el("input", { type: "radio", name: "selo-nota", value: String(n) }), el("span", {}, String(n)))));
  const enviar = async (nota) => {
    const { error } = await sb.rpc("responder_selo", { p_id: q.id, p_nota: nota, p_porque: nota == null ? null : porque.value });
    if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
    perguntaSelo = null;
    const livro = q.de >= 1 && el("a", { class: "link link-ouro", href: `livro.html?grau=${q.de}` }, `Abrir o livro do ${gradeLabel(q.de)}`);
    caixa.replaceChildren(...[el("p", { role: "status" }, nota == null ? "Tudo bem. Não perguntamos de novo." : "Obrigado. A sua resposta chegou à equipe."), livro].filter(Boolean));
  };
  const caixa = el("section", { class: "pergunta-selo", "aria-labelledby": "t-selo" },
    el("p", { class: "rotulo" }, q.grau === 1 ? "Depois da Porta de Prata" : `Depois do selo do ${gradeLabel(q.grau)}`),
    el("h2", { id: "t-selo" }, "De 0 a 10, quanto você indicaria a Ágora a alguém próximo?"),
    el("form", { onsubmit: (e) => {
      e.preventDefault();
      const marcada = notas.querySelector("input:checked");
      if (!marcada) { msg.textContent = "Escolha uma nota de 0 a 10."; msg.hidden = false; return; }
      enviar(Number(marcada.value));
    } },
      el("fieldset", {}, el("legend", { class: "sr-only" }, "Nota de 0 a 10"), notas,
        el("div", { class: "notas-extremos", "aria-hidden": "true" }, el("span", {}, "nada provável"), el("span", {}, "com certeza"))),
      el("label", { for: "selo-porque" }, "Por quê? (se quiser contar)"),
      porque,
      msg,
      el("div", { class: "acoes" },
        el("button", { type: "submit", class: "btn" }, "Enviar"),
        el("button", { type: "button", class: "link", onclick: () => enviar(null) }, "Agora não")),
      el("p", { class: "ajuda" }, "A equipe lê as notas e os porquês sem o seu nome.")));
  return caixa;
}
const GRADE_ICONS = ["oitava", "lua", "mercurio", "venus", "sol", "marte", "jupiter", "saturno", "oitava"];

function lockNote(reason) {
  if (reason === "assinatura") {
    return el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref() }, "disponível com a assinatura"));
  }
  if (reason === "subgrau") return el("p", { class: "cadeado" }, icon("cadeado", "16"), "abre com o subgrau");
  return null;
}

// ---------- Tela ----------

function render() {
  const grade = current.grade;
  const subs = current.subgrades;
  const sub = subs.find((s) => s.position === current.subgrade);

  const blocos = [];
  const senha = renderSenhaAviso();
  if (senha) blocos.push(senha);
  // As boas-vindas vêm depois do ofício: o que fazer hoje é sempre a primeira coisa da página.
  const welcome = renderWelcome();
  const news = renderProgressNews(grade, sub);
  if (news) blocos.push(news);

  // A página em capítulos, em ordem de importância: o que fazer hoje, onde você está,
  // o estudo do grau, a monografia, as pessoas e, por último, como funciona.
  // "Hoje" fica sempre aberto. No celular, os outros começam fechados, com uma linha do que há dentro.
  const of = renderOficio(oficio, { onUpdate: (novo) => { oficio = novo; render(); document.getElementById("oficio")?.scrollIntoView({ block: "nearest" }); } });
  if (of && oficio?.completed_at && !me.subscribed) { const convite = conviteMagia(); if (convite) of.append(convite); }
  const mono = renderMonograph(grade, subs);
  // O Início em três andares: onde você está (o grau, em destaque) → a mesa do dia (Hoje à esquerda;
  // Para ler e Esta semana ao lado) → o resto do grau, num índice de capítulos recolhidos.
  blocos.push(renderOnde(grade, subs, sub));
  // O Caderno de Instrução é o texto que funda o grau: fica no topo, antes da mesa do dia.
  blocos.push(renderInstrucao(grade));
  blocos.push(el("div", { class: "mesa" },
    el("section", { class: "mesa-hoje", "aria-labelledby": "t-hoje" },
      el("h2", { id: "t-hoje", class: "mesa-titulo" }, "Hoje"),
      ...[of, welcome, renderPractice(grade), renderPerguntaSelo()].filter(Boolean)),
    el("aside", { class: "mesa-lado", "aria-label": "Leituras e semana" },
      ...[renderParaLer(sub), renderEstaSemana(grade, sub)].filter(Boolean))));

  const caps = [
    ["grau", "Caminho até o selo", resumoGrau(grade, sub), [renderEscadaSecao(sub), renderTrilha(subs), renderSelosEtapa(pratica)]],
    ["estudo", "Estudo do grau", resumoEstudo(sub), [renderBusca(), renderStudyHead(grade), renderMonth(grade, sub),
      el("div", { class: "estudo-completo" },
        el("h3", { class: "estudo-completo-titulo" }, "Cadernos e leituras, subgrau a subgrau"),
        renderStudy())]],
    ["monografia", "Monografia do grau", resumoMonografia(grade), [mono]],
    ["pessoas", "Pessoas e encontros", resumoPessoas(),
      [el("div", { class: "pessoas-grade" }, [renderPair(grade), renderSponsor(), renderNextMeeting(), renderGrupo(), renderToReview()].filter(Boolean))]],
    ["como", "Como funciona", "Graus, subgraus, etapas, selos, monografia, dupla e padrinho.", [renderHowItWorks()]],
  ].filter(([, , , filhos]) => filhos.some((f) => f && !(f.classList?.contains("pessoas-grade") && !f.childElementCount)));
  blocos.push(el("h2", { class: "indice-titulo" }, "Todo o grau"));
  caps.forEach(([id, titulo, resumo, filhos]) => blocos.push(capitulo(id, titulo, resumo, filhos)));

  // Sem animação de entrada no portal: a página é redesenhada a cada ofício marcado.
  app.replaceChildren(el("h1", { class: "sr-only" }, "Portal de estudos"), ...blocos.filter(Boolean));
}

// ---------- Capítulos que abrem e fecham ----------

/** O que a pessoa abriu ou fechou nesta visita (sessionStorage), por capítulo. */
const CHAVE_CAPS = "agora:portal-capitulos";
const escolhasCaps = (() => { try { return JSON.parse(sessionStorage.getItem(CHAVE_CAPS) || "{}"); } catch { return {}; } })();
/** O índice do grau começa todo fechado: o Início é a mesa do dia; cada capítulo abre quando a pessoa pede (ou por um link). */
const capAberto = (id) => escolhasCaps[id] ?? false;

/**
 * Um capítulo do portal: título grande e, nos que recolhem, uma linha do que há dentro.
 * O título é um botão (aria-expanded) que mostra e esconde o corpo; "Hoje" não recolhe.
 */
function capitulo(id, titulo, resumo, filhos) {
  const corpo = filhos.filter(Boolean);
  if (id === "hoje") {
    return el("section", { class: "capitulo", id: `cap-${id}`, "aria-labelledby": `t-cap-${id}` },
      el("header", { class: "capitulo-cabeca" }, el("h2", { id: `t-cap-${id}`, class: "capitulo-titulo" }, titulo)),
      ...corpo);
  }
  const aberto = capAberto(id);
  const sec = el("section", { class: "capitulo capitulo-recolhivel", id: `cap-${id}`, "data-cap": id, "aria-labelledby": `t-cap-${id}` },
    el("header", { class: "capitulo-cabeca" },
      el("h2", { id: `t-cap-${id}`, class: "capitulo-titulo" },
        el("button", { type: "button", class: "capitulo-botao", "aria-expanded": String(aberto), "aria-controls": `cap-${id}-corpo`,
          "aria-describedby": resumo ? `cap-${id}-resumo` : null, onclick: () => alternarCapitulo(sec, sec.querySelector(".capitulo-corpo").hidden) },
        el("span", {}, titulo), icon("abrir", "24"))),
      resumo && el("p", { class: "capitulo-resumo", id: `cap-${id}-resumo` }, resumo)),
    el("div", { class: "capitulo-corpo", id: `cap-${id}-corpo`, hidden: !aberto }, ...corpo));
  return sec;
}

function alternarCapitulo(sec, abrir) {
  sec.querySelector(".capitulo-corpo").hidden = !abrir;
  sec.querySelector(".capitulo-botao").setAttribute("aria-expanded", String(abrir));
  escolhasCaps[sec.dataset.cap] = abrir;
  try { sessionStorage.setItem(CHAVE_CAPS, JSON.stringify(escolhasCaps)); } catch { /* sem armazenamento */ }
}

/** Abre o capítulo e os <details> em volta de um elemento (links internos, a busca e os e-mails). */
function abrirAte(alvo) {
  const sec = alvo.closest(".capitulo-recolhivel");
  if (sec && sec.querySelector(".capitulo-corpo").hidden && alvo !== sec) alternarCapitulo(sec, true);
  for (let d = alvo.closest("details"); d; d = d.parentElement?.closest("details")) d.open = true;
}

// Um link interno (#estudo, #monografia, #dupla...) abre o capítulo fechado antes de rolar até ele.
app.addEventListener("click", (e) => {
  const a = e.target.closest?.('a[href^="#"]');
  if (!a || a.getAttribute("href").length < 2) return;
  let alvo = null;
  try { alvo = document.getElementById(decodeURIComponent(a.getAttribute("href").slice(1))); } catch { return; }
  if (alvo) abrirAte(alvo);
});

// ---------- O que há dentro de cada capítulo, em uma linha ----------

function resumoGrau(grade, sub) {
  const itens = reqs?.items ?? [];
  const feitos = itens.filter((i) => i.done).length;
  if (me.grade_level === 0) {
    const porta = futureMeetings().find((m) => /porta/i.test(m.name));
    return porta ? `Grau 0, a porta. A entrada no Grau I é na Porta de Prata de ${longDate(porta.date)}.` : "Grau 0, a porta. A entrada no Grau I é numa Porta de Prata.";
  }
  const nome = me.grade_level === 8 ? grade.name : `${gradeLabel(me.grade_level)}, ${grade.name}`;
  return [`${nome}.`, sub && `Subgrau ${me.grade_level}.${sub.position}, ${sub.name}.`,
    itens.length && `${feitos} de ${itens.length} requisitos para o selo.`].filter(Boolean).join(" ");
}

function resumoEstudo(sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const centrais = current.readings.filter((r) => inSub(r) && r.layer === "central");
  const central = centrais.find((r) => !r.read) ?? centrais[0];
  if (central) return `Leitura central do mês: ${[central.author, central.title].filter(Boolean).join(", ")}.`;
  const texto = current.texts.find((t) => inSub(t));
  return texto ? `${textLabel(texto)}.` : "Cadernos, leituras e aulas do grau.";
}

function resumoMonografia(grade) {
  if (!grade.requires_monograph || !grade.monograph_theme) return null;
  const item = reqs?.items?.find((i) => i.key === "monografia");
  const selo = reqs?.next_date;
  const prazo = selo ? formatDate(new Date(new Date(`${selo}T12:00:00-03:00`).getTime() - 14 * 86400000).toISOString()) : null;
  const aberta = (current.subgrade ?? 4) >= 3;
  const quando = aberta ? (prazo ? `Envio aberto até ${prazo}.` : "Envio aberto.") : `Abre no subgrau ${me.grade_level}.3.`;
  return [quando, item?.detail && `${item.detail}.`].filter(Boolean).join(" ").replace(/\.\./g, ".");
}

function resumoPessoas() {
  const d = rel?.dupla;
  const prox = d && proximaConversa(d);
  const dupla = prox && `Conversa da dupla ${quandoCurto(prox)} às ${horaCurta(d.time_local)}.`;
  const next = meetings[0];
  const encontro = next && `${next.name}: ${longDate(next.date)}, ${HORA}.`;
  return [dupla, encontro].filter(Boolean).join(" ") || "Sua dupla, quem te acompanha e quando a Ágora se reúne.";
}

/** Depois do ofício completo, um convite discreto para quem não assina (some com "Hoje não" até amanhã). */
function conviteMagia() {
  let dispensado = null;
  try { dispensado = localStorage.getItem("agora-convite-magia"); } catch { /* sem armazenamento */ }
  if (dispensado === todayBR()) return null;
  const caixa = el("div", { class: "oficio-convite" },
    el("p", { class: "secundario" }, icon("cadeado", "16"), " Quem assina tem o ritual do mês com áudio, oficinas e as horas planetárias da semana em Magia na Prática."),
    el("div", { class: "item-acoes" },
      el("a", { class: "btn btn-linha btn-pequeno", href: "magia.html" }, "Conhecer"),
      el("button", { type: "button", class: "link", onclick: () => {
        try { localStorage.setItem("agora-convite-magia", todayBR()); } catch { /* sem armazenamento */ }
        caixa.remove();
      } }, "Hoje não")));
  return caixa;
}

/**
 * Contas criadas pela equipe (importação do Primeiro Selo) entram com uma senha provisória e
 * user_metadata.trocar_senha = true. O aviso fica até a pessoa trocar a senha; "Depois" só o esconde nesta visita.
 */
function renderSenhaAviso() {
  // Conta criada pela fila de cadastro: entrou pelo link e ainda não tem senha.
  if (session.user?.user_metadata?.criar_senha) {
    return el("section", { class: "boas-vindas aviso-senha", role: "status", "aria-label": "Crie sua senha" },
      el("div", {},
        el("p", { class: "boas-vindas-titulo" }, "Sua conta foi criada pelo link da fila."),
        el("p", {}, "Escolha uma senha para entrar das próximas vezes.")),
      el("div", { class: "aviso-senha-acoes" }, el("a", { class: "btn btn-pequeno", href: "perfil.html#seguranca" }, "Criar senha")));
  }
  if (!session.user?.user_metadata?.trocar_senha) return null;
  const key = `agora:senha-depois:${me.id}`;
  let adiado = false;
  try { adiado = sessionStorage.getItem(key) === "1"; } catch { /* sem armazenamento: mostra */ }
  if (adiado) return null;
  const box = el("section", { class: "boas-vindas aviso-senha", role: "status", "aria-label": "Troque sua senha" },
    el("div", {},
      el("p", { class: "boas-vindas-titulo" }, "Sua conta foi criada pela equipe com uma senha provisória."),
      el("p", {}, "Ela é a mesma de outras pessoas. Troque por uma senha só sua assim que puder.")),
    el("div", { class: "aviso-senha-acoes" },
      el("a", { class: "btn btn-pequeno", href: "perfil.html#seguranca" }, "Trocar senha"),
      el("button", {
        type: "button", class: "link",
        onclick: () => { try { sessionStorage.setItem(key, "1"); } catch { /* ok */ } box.remove(); },
      }, "Depois")));
  return box;
}

function renderWelcome() {
  const key = `agora:boas-vindas:${me.id}`;
  if (storage((s) => s.getItem(key))) return null;
  // Só nas duas primeiras semanas desde a primeira visita (neste aparelho): depois, é ruído.
  const chave1 = `agora:primeira-visita:${me.id}`;
  let primeira = Number(storage((s) => s.getItem(chave1)));
  if (!primeira) { primeira = Date.now(); storage((s) => s.setItem(chave1, String(primeira))); }
  if (Date.now() - primeira > 14 * 864e5) return null;
  const box = el("section", { class: "boas-vindas", "aria-label": "Boas-vindas" },
    el("div", {},
      el("p", { class: "boas-vindas-titulo" }, "Boas-vindas à Ágora."),
      el("p", {}, "Em “Este mês” estão a leitura, a prática e a pergunta do momento; os encontros são sempre às 21h, horário de Brasília."),
      el("p", {}, "Se tiver dúvida sobre graus, selos ou a prova, abra “Como funciona”.")),
    el("button", {
      type: "button", class: "link", "aria-label": "Fechar as boas-vindas",
      onclick: () => { storage((s) => s.setItem(key, "1")); box.remove(); },
    }, icon("fechar"), el("span", { class: "sr-only" }, "Fechar")));
  return box;
}

/**
 * O alto do Início: onde a pessoa está. O selo, o nome do grau em destaque, as quatro luas do grau
 * (uma por subgrau: feita, atual, por vir) e os requisitos do selo, que levam ao caminho completo.
 */
function renderOnde(grade, subs, sub) {
  const g = GRAUS[me.grade_level];
  const nome = me.grade_level === 8 ? grade.name
    : me.grade_level === 0 ? `Grau 0 · ${grade.name}` : `${gradeLabel(me.grade_level)} · ${grade.name} · ${g.planeta}`;
  const itens = reqs?.items ?? [];
  const feitos = itens.filter((i) => i.done).length;
  const atual = sub?.position ?? 0;
  const luas = me.grade_level >= 1 && me.grade_level <= 7 && subs.length
    ? el("ol", { class: "onde-luas", "aria-label": `Subgrau ${atual} de ${subs.length}` }, subs.map((s) => {
      const estado = s.position < atual ? "feita" : s.position === atual ? "atual" : "por-vir";
      return el("li", { class: `onde-lua lua-${estado}`, title: `${me.grade_level}.${s.position} · ${s.name}` }, luaSvg(estado === "por-vir" ? "vir" : estado));
    }))
    : null;
  return el("section", { class: "onde", "aria-labelledby": "t-onde" },
    el("a", { class: "onde-selo", href: "#cap-grau", "aria-label": "Ver o caminho até o selo" }, selo(me.grade_level, 72)),
    el("div", { class: "onde-texto" },
      el("h2", { id: "t-onde", class: "onde-nome" }, nome),
      el("p", { class: "onde-sub" }, ...[luas,
        sub && el("span", {}, `Subgrau ${me.grade_level}.${sub.position} · ${sub.name}`),
        itens.length ? el("a", { class: "onde-req", href: "#cap-grau" }, `${feitos} de ${itens.length} requisitos para o selo`) : null].filter(Boolean))));
}

/** "Para ler": o Caderno de Instrução e as leituras do subgrau (a central primeiro), lidas ou por ler. */
function renderParaLer(sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const ordem = { central: 0, complementar: 1, aprofundamento: 2 };
  const leituras = current.readings.filter((r) => inSub(r) && r.locked !== "subgrau")
    .sort((a, b) => (ordem[a.layer] ?? 3) - (ordem[b.layer] ?? 3)).slice(0, 4);
  const ancora = sub ? `#sub-${me.grade_level}-${sub.position}` : "#estudo";

  // "Ouvir" abre o player embaixo da linha e já começa a tocar; um segundo toque fecha.
  const botaoOuvir = (r, li) => {
    const b = el("button", { type: "button", class: "faixa-ouvir", "aria-expanded": "false", "aria-label": `Ouvir ${r.title} em voz alta` },
      icon("audio", "16"), "Ouvir");
    b.addEventListener("click", () => {
      const aberto = li.querySelector(".leitura-voz");
      if (aberto) { aberto.parar?.(); aberto.remove(); b.setAttribute("aria-expanded", "false"); return; }
      const voz = playerLeitura({ bucket: "textos", path: r.audio_path, rotulo: `${r.author} em voz alta` });
      li.append(voz);
      b.setAttribute("aria-expanded", "true");
      voz.querySelector(".leitura-play")?.click();
    });
    return b;
  };

  const linhaLeitura = (r) => {
    const li = el("li", { class: `faixa-leitura${r.read ? " lida" : ""}${r.locked ? " bloqueado" : ""}` });
    const abrir = r.locked
      ? el("a", { class: "link faixa-acao", href: assinarHref() }, icon("cadeado", "16"), "Assinar")
      : r.pdf_path
        ? el("button", { type: "button", class: "link link-ouro faixa-acao", onclick: (e) => openFile(e, "textos", r.pdf_path) }, "Abrir")
        : r.url && el("a", { class: "link link-ouro faixa-acao", href: r.url, target: "_blank", rel: "noopener" }, "Abrir", icon("seta-fora", "16"));
    li.append(
      el("span", { class: "faixa-marca", "aria-label": r.read ? "Lida" : "Por ler", role: "img" }, r.read ? icon("check", "16") : null),
      el("a", { class: "faixa-titulo", href: `#leitura-${r.id}` },
        el("span", { class: "item-autor" }, r.author), " · ", el("cite", {}, r.title),
        r.layer !== "central" && el("span", { class: "faixa-camada" }, r.layer === "complementar" ? " · complementar" : " · aprofundamento")),
      el("span", { class: "faixa-acoes" }, !r.locked && r.audio_path && botaoOuvir(r, li), abrir));
    return li;
  };

  return el("section", { class: "lado-bloco faixa-ler", "aria-labelledby": "t-ler" },
    el("h2", { id: "t-ler", class: "lado-titulo" }, "Para ler"),
    sub && el("p", { class: "lado-sub" }, `Subgrau ${me.grade_level}.${sub.position}`),
    leituras.length
      ? el("ul", { class: "faixa-leituras" }, leituras.map(linhaLeitura))
      : el("p", { class: "secundario" }, "As leituras deste subgrau aparecem aqui."),
    el("a", { class: "link faixa-todas", href: ancora }, "Todas as leituras do grau"));
}

/** "Esta semana": a próxima coisa marcada (conversa da dupla, prazo, encontro), em linha, sem cartão. */
function renderEstaSemana(grade, sub) {
  const acao = nextAction(grade, sub);
  if (!acao) return null;
  return el("section", { class: "lado-bloco esta-semana", "aria-labelledby": "t-semana" },
    el("h2", { id: "t-semana", class: "lado-titulo" }, acao.rotulo),
    el("p", { class: "semana-texto" }, acao.texto),
    acao.det && el("p", { class: "secundario semana-det" }, acao.det),
    (acao.link || acao.botao) && el("div", { class: "item-acoes" },
      acao.botao && el("button", { type: "button", class: "btn btn-pequeno", onclick: acao.botao.onclick }, acao.botao.label),
      acao.link && el("a", { class: acao.botao ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", href: acao.link.href, target: acao.link.ext ? "_blank" : null, rel: acao.link.ext ? "noopener" : null },
        acao.link.label, acao.link.ext ? icon("seta-fora", "16") : null),
      acao.link2 && el("a", { class: "btn btn-linha btn-pequeno", href: acao.link2.href }, acao.link2.label)));
}

/** No "Caminho até o selo": a escada dos graus, o sentido do subgrau e se o sigilo está ativo. */
function renderEscadaSecao(sub) {
  return el("section", { class: "escada-secao", "aria-label": "A escada dos graus" },
    sub?.meaning && el("p", { class: "secundario" }, `Subgrau ${me.grade_level}.${sub.position}, ${sub.name}: ${sub.meaning.toLowerCase()}.`),
    renderEscada(),
    el("p", {}, el("span", { class: `tag ${praticaLiberada(me) ? "tag-ouro" : ""} tag-sigilo` }, praticaLiberada(me) ? "Sigilo ativo" : "Sigilo desativado")));
}

/**
 * O Caderno de Instrução do grau, em destaque logo abaixo do "Você está aqui": é o texto que
 * funda o grau, então vem antes da trilha e das tarefas. Trancado para quem não assina, com o convite.
 */
function renderInstrucao(grade) {
  const t = (current.texts ?? []).find((x) => x.kind === "instrucao");
  if (!t) return null;
  const trancado = t.locked === "assinatura";
  if (t.locked && !trancado) return null; // abre num subgrau futuro: fica só na lista do Estudo
  const acoes = trancado
    ? [el("a", { class: "btn", href: assinarHref() }, icon("cadeado", "16"), "Assinar para ler")]
    : [t.has_body && el("a", { class: "btn", href: `caderno.html?id=${t.id}` }, icon("ler", "16"), "Ler o Caderno"),
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha", onclick: (e) => { openFile(e, "textos", t.pdf_path); logOpen(t.id, "pdf"); } }, icon("arquivo", "16"), "PDF")];
  // O áudio do Caderno toca aqui mesmo, sem abrir outra aba.
  const voz = !trancado && t.audio_path
    && playerLeitura({ bucket: "textos", path: t.audio_path, rotulo: "Ouvir em voz alta", aoAbrir: () => logOpen(t.id, "audio") });
  return el("section", { class: `instrucao-destaque${trancado ? " bloqueado" : ""}`, "aria-labelledby": "t-instrucao" },
    el("figure", { class: "instrucao-gravura" }, imagemGravura(me.grade_level, { decorativa: true })),
    el("div", { class: "instrucao-texto" },
      el("p", { class: "rotulo" }, `O texto do ${gradeLabel(me.grade_level)}`),
      el("h2", { id: "t-instrucao" }, el("span", { class: "instrucao-tipo" }, `Caderno de ${t.code || "Instrução"}`), t.title),
      t.summary && el("p", { class: "instrucao-resumo" }, t.summary),
      el("p", { class: "ajuda" }, trancado
        ? "O Caderno de Instrução abre o grau: o que ele pede, o céu que ele rege e por onde começar. É para assinantes."
        : `É a base do ${grade?.name ? `grau de ${grade.name}` : "grau"}: leia antes das leituras do mês e volte a ele ao longo do grau.`),
      el("div", { class: "item-acoes" }, ...acoes.filter(Boolean)),
      voz));
}

// ---------- Trilha: a escada, o caminho até o selo e o que falta ----------

/** A escada inteira, de 0 à Oitava: os graus já feitos, o atual e os de cima, trancados. */
function renderEscada() {
  const nivel = me.grade_level;
  // A explicação dos graus fechados vem uma vez, no rótulo da lista, e não repetida em cada grau.
  return el("ol", { class: "escada", "aria-label": `A escada dos graus. Você está no ${nivel === 8 ? "grau da Oitava" : gradeLabel(nivel)}; os graus de cima abrem quando você chegar.` },
    GRAUS.map((g, l) => {
      const estado = l < nivel ? "feito" : l === nivel ? "atual" : "trancado";
      const nome = l === 8 ? "Oitava" : `${gradeLabel(l)}, ${g.nome}`;
      const desc = estado === "feito" ? `${nome}, concluído` : estado === "atual" ? `${nome}, você está aqui` : nome;
      return el("li", { class: `escada-${estado}`, title: estado === "trancado" ? `${nome}, ainda fechado` : desc },
        el("span", { class: "escada-marca", style: g.cor && estado !== "trancado" ? `--cor-grau:${g.cor}` : null },
          icon(estado === "trancado" ? "cadeado" : g.icone, "16")),
        el("span", { class: "escada-rotulo", "aria-hidden": "true" }, l === 8 ? "✶" : l === 0 ? "0" : ROMAN[l]),
        el("span", { class: "sr-only" }, desc));
    }));
}

/** Extrai "x de y" do detalhe de um requisito, para a barra de progresso. */
function fracao(detail) {
  const m = /(\d+)\s+de\s+(\d+)/.exec(detail ?? "");
  return m ? { feito: Number(m[1]), total: Number(m[2]) } : null;
}

/**
 * O caminho até o próximo selo, numa linha: as 4 luas do grau (com a data de cada uma que falta)
 * e o selo no fim. No Grau 0, o caminho é a Porta de Prata que leva ao Grau I.
 */
function renderCaminho(subs) {
  const proximas = futureMeetings();
  const selo = reqs?.next_date ?? proximas.find((m) => /selo|oitava|porta/i.test(m.name))?.date ?? null;
  const proximo = reqs?.next;
  const passos = [];
  if (subs.length) {
    const cur = current.subgrade ?? 1;
    for (const s of subs) {
      const estado = s.position < cur ? "feita" : s.position === cur ? "atual" : "por-vir";
      const abre = estado === "por-vir" ? proximas[s.position - cur - 1]?.date : null;
      passos.push(el("li", { class: `passo passo-${estado}${s.position === justCompleted ? " recem-feita" : ""}` },
        el("span", { class: "passo-marca" }, luaSvg(estado)),
        el("span", { class: "passo-nome" }, `${me.grade_level}.${s.position}`, el("span", { class: "passo-titulo" }, ` · ${s.name}`)),
        el("span", { class: "passo-quando" }, estado === "feita" ? "feita" : estado === "atual" ? "você está aqui" : abre ? `abre em ${dateParts(abre).curta}` : "numa próxima lua")));
    }
  } else if (me.grade_level === 0) {
    passos.push(el("li", { class: "passo passo-atual" },
      el("span", { class: "passo-marca" }, luaSvg("atual")),
      el("span", { class: "passo-nome" }, "Grau 0", el("span", { class: "passo-titulo" }, " · Ágora aberta")),
      el("span", { class: "passo-quando" }, "você está aqui")));
  }
  if (proximo || selo) {
    const nome = proximo ? (proximo.level === 8 ? proximo.name : `${gradeLabel(proximo.level)} · ${proximo.name}`) : "Próximo grau";
    passos.push(el("li", { class: `passo passo-selo${reqs?.ready ? " passo-pronto" : ""}` },
      el("span", { class: "passo-marca" }, icon(proximo ? GRAUS[proximo.level].icone : "oitava", "16")),
      el("span", { class: "passo-nome" }, me.grade_level === 0 ? "Porta de Prata" : "Selo", el("span", { class: "passo-titulo" }, ` → ${nome}`)),
      el("span", { class: "passo-quando" }, selo ? `${dateParts(selo).curta} · 21h` : "data a definir")));
  }
  if (!passos.length) return null;
  return el("ol", { class: "caminho", "aria-label": "Caminho até o próximo selo" }, passos);
}

/** O que falta para o selo: cada requisito com barra de progresso e um atalho para fazer. */
function renderMetas() {
  const itens = reqs?.items ?? [];
  if (!itens.length) return null;
  const feitos = itens.filter((i) => i.done).length;
  const atalho = {
    leituras: { href: "#estudo", label: "Ver as leituras" },
    monografia: { href: "#monografia", label: "Abrir a monografia" },
    conversas: { href: "#dupla", label: "Ver a dupla" },
    assinatura: { href: assinarHref(), label: "Assinar" },
  };
  return el("div", { class: "metas" },
    el("p", { class: "metas-resumo" },
      el("strong", {}, `${feitos} de ${itens.length}`), " requisitos cumpridos",
      el("span", { class: "secundario" }, reqs.ready ? " · tudo pronto: você sobe na data do selo." : " · a subida é automática na data do selo.")),
    el("ul", { class: "metas-lista" }, itens.map((i) => {
      const f = fracao(i.detail);
      const pct = i.done ? 100 : f ? Math.round((Math.min(f.feito, f.total) / Math.max(1, f.total)) * 100) : 0;
      const ir = !i.done && atalho[i.key];
      return el("li", { class: `meta${i.done ? " meta-feita" : ""}` },
        el("span", { class: "meta-marca", "aria-hidden": "true" }, i.done ? icon("check", "16") : null),
        el("div", { class: "meta-corpo" },
          el("p", { class: "meta-nome" }, i.label, el("span", { class: "sr-only" }, i.done ? " (cumprido)" : " (pendente)")),
          el("div", { class: "meta-barra", role: "progressbar", "aria-label": i.label, "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(pct) },
            el("span", { style: `width:${pct}%` })),
          el("p", { class: "meta-det" }, i.detail, ir && el("a", { class: "link link-ouro", href: ir.href }, ir.label, icon("seta", "16")))));
    })));
}

/** Grau 0: o que a Porta de Prata abre (a vela, a meditação, a dupla...), para nada sumir sem explicação. */
function renderAbreNoGrauI() {
  const itens = [
    !praticaLiberada(me) && ["lua", "Sigilo ativo e a vela", "Você escolhe um horário fixo; a vela mostra a sua constância nos últimos 14 dias."],
    !praticaLiberada(me) && ["praticar", "Meditação com o sigilo", "De 5 a 20 minutos por dia, com sino e registro no diário."],
    ["conversar", "Uma dupla", "Alguém do seu grau para 20 minutos de conversa por semana."],
    ["grupo", "Um padrinho", "Três encontros para acompanhar os primeiros passos."],
    ["escrever", "Diário de sonhos e de meditação", "Com incubação, os tipos de Macróbio e a leitura opcional pela IA."],
    ["ler", "Cadernos, leituras e a monografia", "O estudo do céu da Lua, liberado lua a lua."],
  ].filter(Boolean);
  const porta = futureMeetings().find((m) => /porta/i.test(m.name));
  return el("div", { class: "abre-grau" },
    el("p", { class: "rotulo" }, "O que abre no Grau I"),
    el("p", { class: "secundario" }, porta
      ? `A entrada é na Porta de Prata de ${longDate(porta.date)}, às 21h (lua cheia).`
      : "A entrada é numa Porta de Prata (lua cheia), às 21h."),
    el("ul", { class: "abre-lista" }, itens.map(([ic, t, d]) => el("li", {},
      el("span", { class: "abre-icone" }, icon(ic, "24")),
      el("span", {}, el("strong", {}, t), el("span", { class: "secundario" }, d))))),
    el("a", { class: "link link-ouro", href: "index.html#primeiro-selo-video" }, "Veja como foi o Primeiro Selo", icon("seta", "16")));
}

/** A trilha inteira, logo abaixo do topo. */
function renderTrilha(subs) {
  const caminho = renderCaminho(subs);
  const resto = me.grade_level === 0 ? renderAbreNoGrauI() : renderMetas();
  if (!caminho && !resto) return null;
  return el("section", { class: "trilha", id: "requisitos", "aria-labelledby": "t-trilha" },
    el("h3", { id: "t-trilha", class: "rotulo" }, me.grade_level === 0 ? "Seu caminho até o Grau I" : "Sua trilha até o selo"),
    caminho, resto);
}

/** Desenho de uma lua: cheia (feita), crescente dourada (atual) ou contorno (por vir). */
function luaSvg(estado) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = estado === "feita"
    ? '<circle cx="12" cy="12" r="9" fill="currentColor"/>'
    : estado === "atual"
      ? '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.25"/><path d="M12 3a9 9 0 0 1 0 18a6 9 0 0 0 0-18z" fill="currentColor"/>'
      : '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="1.25" stroke-dasharray="2 2.5"/>';
  return svg;
}


/** Minutos entre agora e o horário fixo (Brasília), pelo caminho mais curto no relógio. */
function minutosDoHorario() {
  const [h, m] = (me.horario_fixo ?? "21:00").split(":").map(Number);
  const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  const [ah, am] = agora.split(":").map(Number);
  const dif = Math.abs((ah * 60 + am) - (h * 60 + m));
  return Math.min(dif, 1440 - dif);
}

/** Noite de encontro (a partir das 20h30): o encontro de hoje, se houver. */
function encontroDeHoje() {
  const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
  if (agora < "20:30") return null;
  return meetings.find((m) => m.date === todayBR()) ?? null;
}

function nextAction(grade, sub) {
  // Perto do horário fixo: o ofício do dia (a chama da vela fica alta quando ele é feito no horário).
  if (oficio && !oficio.completed_at && minutosDoHorario() <= 60) {
    return { rotulo: "Seu horário", texto: `É a hora do seu ofício (${oficio.horario_fixo}).`,
      det: "Feito no horário fixo, a chama da vela fica alta.", link: { href: "#oficio", label: "Ir ao ofício" } };
  }
  if (praticaLiberada(me) && !oficio && !presenca?.no_horario && minutosDoHorario() <= 60) {
    return { rotulo: "Seu horário", texto: `É a hora da sua vela (${(me.horario_fixo ?? "21:00").slice(0, 5)}).`,
      det: "A constância é a primeira lição do Grau I: volte ao mesmo horário todos os dias.",
      botao: { label: "Acender a vela", onclick: acenderVela }, link: { href: "perfil.html#ceu", label: "Ver a vela" } };
  }
  // Noite de encontro: marcar presença.
  const enc = encontroDeHoje();
  if (enc && !presencaEncontro) {
    return { rotulo: "Hoje à noite", texto: `${enc.name}, ${HORA}.`, det: "Depois de participar, registre a sua presença.",
      botao: { label: "Estive no encontro", onclick: marcarEncontro } };
  }
  return nextActionResto(grade, sub);
}

let presencaEncontro = false;
async function acenderVela() {
  const { data, error } = await sb.rpc("registrar_presenca", { p_vela: true });
  if (error) return toast(authMessage(error), "erro");
  presenca = data;
  toast("Vela acesa. Até amanhã, no mesmo horário.");
  render();
}
async function marcarEncontro() {
  const { error } = await sb.rpc("marcar_presenca_encontro");
  if (error) return toast(authMessage(error), "erro");
  presencaEncontro = true;
  toast("Presença no encontro registrada.");
  render();
}

// ---------- Prática do dia: meditação com o sigilo ----------

const MINUTOS_SUBGRAU = [5, 5, 10, 15, 20];

function renderPractice(grade) {
  if (!praticaLiberada(me) || oficio?.stage) return null; // com o ofício, a prática do dia está no cartão do topo
  const min = MINUTOS_SUBGRAU[current.subgrade ?? 1] ?? 10;
  return el("section", { class: "bloco pratica-dia", id: "pratica-dia", "aria-labelledby": "t-pratica-dia" },
    el("h2", { id: "t-pratica-dia", class: "titulo-secao" }, el("span", { class: "romano", "aria-hidden": "true" }, "☾"), "Prática do dia"),
    el("div", { class: "pratica-dia-corpo" },
      sigilo(72, { classe: "pratica-sigilo" }),
      el("div", {},
        el("p", { class: "pratica-titulo" }, "Meditação com o sigilo"),
        el("p", { class: "secundario" }, `${min} minutos · vela acesa, olhar fixo, a palavra ${grade.word ? (ehGrego(grade.word) ? `${grade.word} (lê-se ${transliterar(grade.word)})` : grade.word) : "do grau"} como mantra.`),
        meditacaoHoje
          ? el("p", { class: "tag tag-ok" }, icon("check", "16"), `Feita hoje · ${String(meditacaoHoje.duration_min ?? min).replace(".", ",")} min`)
          : null,
        el("div", { class: "item-acoes" },
          el("a", { class: meditacaoHoje ? "btn btn-linha btn-pequeno" : "btn btn-pequeno", href: "meditacao.html" }, meditacaoHoje ? "Meditar de novo" : "Começar a prática"),
          el("a", { class: "link link-ouro", href: "perfil.html#diario" }, "Ver o diário")))));
}

// ---------- Minhas anotações em cada leitura ----------

function renderNotes(r) {
  const nota = notas.get(r.id);
  const area = el("textarea", { id: `nota-${r.id}`, maxlength: "5000", rows: "4", placeholder: "O que esta leitura despertou? Trechos, perguntas, ligações com a prática." });
  // O rascunho no aparelho vale mais que o do servidor se ficou algo sem gravar (página fechada,
  // rede caída): ele volta para o campo e é gravado de novo.
  const local = rascunho(`nota:${me.id}:${r.id}`);
  const guardado = local.ler();
  area.value = guardado ?? nota?.body ?? "";
  const estado = el("span", { class: "ajuda nota-estado", "aria-live": "polite" }, nota?.updated_at ? "salvo" : "");
  let timer, fila = Promise.resolve(), largar = null;
  // As gravações vão em fila: uma resposta atrasada nunca passa por cima de um texto mais novo.
  const gravar = () => {
    clearTimeout(timer);
    const texto = area.value;
    estado.textContent = "salvando…";
    fila = fila.then(async () => {
      const { error } = await sb.from("reading_notes").upsert({ profile_id: me.id, reading_id: r.id, body: texto, updated_at: new Date().toISOString() });
      if (error) { estado.textContent = `não salvou: ${authMessage(error)}. O texto fica guardado neste aparelho.`; return; }
      notas.set(r.id, { body: texto, updated_at: new Date().toISOString() });
      if (area.value === texto) { local.limpar(); largar?.(); largar = null; estado.textContent = "salvo agora"; }
    });
    return fila;
  };
  area.addEventListener("input", () => {
    estado.textContent = "não salvo";
    local.guardar(area.value);
    largar ??= aoSair(gravar);
    clearTimeout(timer);
    timer = setTimeout(gravar, 1200);
  });
  area.addEventListener("blur", () => { if (largar) gravar(); });
  if (guardado != null && guardado !== (nota?.body ?? "")) { largar = aoSair(gravar); gravar(); }
  else if (guardado != null) local.limpar();
  return el("details", { class: "notas-leitura", open: nota?.body ? false : null },
    el("summary", {}, "Minhas anotações", nota?.body ? el("span", { class: "ajuda" }, ` · ${nota.body.trim().split(/\s+/).length} palavras`) : "", icon("abrir", "16")),
    el("label", { for: `nota-${r.id}`, class: "sr-only" }, `Anotações sobre ${r.title}`), area, estado);
}

function nextActionResto(grade, sub) {
  const abertas = reviews.filter((r) => !r.verdict);
  if (abertas.length) {
    const prazo = abertas.map((r) => r.due_at).sort()[0];
    return { rotulo: "Esperando você", texto: `${abertas.length} ${abertas.length === 1 ? "monografia espera" : "monografias esperam"} a sua leitura.`,
      det: `Prazo mais próximo: ${formatDate(prazo)}.`, link: { href: "avaliar.html", label: "Ler e avaliar" } };
  }
  const d = rel?.dupla;
  const prox = d && proximaConversa(d);
  if (d && prox && !d.checked_this_week && prox.inicio - Date.now() < 2 * 86400000) {
    const nomes = (d.membros ?? []).map((m) => m.nickname || m.name.split(" ")[0]).join(" e ");
    return { rotulo: "Esta semana", texto: `Conversa com ${nomes}, ${quandoCurto(prox)} às ${horaCurta(d.time_local)}.`,
      det: "Vinte minutos sobre a leitura e a prática do mês.",
      link: { href: `sessao.html?dupla=${d.group_id}`, label: "Entrar na sala" }, link2: null };
  }
  const mono = reqs?.items?.find((i) => i.key === "monografia");
  const prazoMono = reqs?.next_date ? new Date(`${reqs.next_date}T12:00:00-03:00`).getTime() - 14 * 86400000 : null;
  if (mono && !mono.done && (current.subgrade ?? 4) >= 3 && prazoMono && !/Enviada|leitura/.test(mono.detail)
      && prazoMono - Date.now() < 21 * 86400000) {
    const dias = Math.max(0, Math.ceil((prazoMono - Date.now()) / 86400000));
    return { rotulo: "Prazo chegando", texto: `A monografia do grau vence em ${dias} ${dias === 1 ? "dia" : "dias"}.`,
      det: grade.monograph_theme, link: { href: "perfil.html?monografia=abrir#monografias", label: "Abrir o rascunho" } };
  }
  const p = rel?.padrinho;
  if (p && me.grade_level <= 1) {
    const passo = sponsorPlan(p.since).find((s) => !(p.steps ?? []).includes(s.step) && s.date);
    if (passo && new Date(`${passo.date}T12:00:00-03:00`) - Date.now() < 7 * 86400000) {
      return { rotulo: "Esta semana", texto: `Conversa com ${p.nickname || p.name}: ${passo.label.toLowerCase()}.`,
        det: `Data sugerida: ${longDate(passo.date)}.`, link: { href: "#padrinho", label: "Ver os encontros" } };
    }
  }
  // A leitura da semana fica em "Para ler" (renderParaLer), não aqui.
  const next = meetings[0];
  if (next) {
    return { rotulo: "Próximo encontro", texto: `${next.name}, ${longDate(next.date)}, ${HORA}.`, det: describeMeeting(next.name) };
  }
  return null;
}

/** Topo da área de estudo: miniatura da gravura do grau e o objetivo. */
function renderStudyHead(grade) {
  return el("section", { class: "bloco estudo-topo", "aria-label": "Gravura e objetivo do grau" },
    el("figure", { class: "estudo-gravura" }, imagemGravura(me.grade_level, { mini: true }),
      el("figcaption", { class: "sr-only" }, GRAVURAS[me.grade_level].credito)),
    el("div", {},
      el("p", { class: "rotulo" }, "Objetivo do grau"),
      el("p", { class: "estudo-objetivo" }, grade.description || "O estudo do grau aparece aqui.")));
}

/** Embaixo, em abas: o estudo completo do grau e "Como funciona". */
function renderBottomTabs() {
  const paineis = { estudo: renderStudy(), como: renderHowItWorks() };
  const area = el("div", { class: "abas-portal-area" });
  const tabs = el("div", { class: "abas abas-portal", role: "tablist", "aria-label": "Mais do grau" });
  const abrir = (k) => {
    for (const b of tabs.children) {
      const on = b.dataset.k === k;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    area.replaceChildren(paineis[k]);
    area.setAttribute("aria-labelledby", `aba-${k}`);
  };
  for (const [k, label] of [["estudo", "Estudo do grau"], ["como", "Como funciona"]]) {
    tabs.append(el("button", {
      type: "button", role: "tab", id: `aba-${k}`, "data-k": k, "aria-controls": "abas-portal-area",
      onclick: () => abrir(k),
      onkeydown: (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        const outro = e.currentTarget[e.key === "ArrowRight" ? "nextElementSibling" : "previousElementSibling"] ?? e.currentTarget.parentElement[e.key === "ArrowRight" ? "firstElementChild" : "lastElementChild"];
        abrir(outro.dataset.k); outro.focus();
      },
    }, label));
  }
  area.id = "abas-portal-area";
  area.setAttribute("role", "tabpanel");
  abrir("estudo");
  return el("section", { class: "abas-portal-bloco", "aria-label": "Estudo do grau e como funciona" }, filete(), tabs, area);
}

/** Campo de busca no capítulo do estudo: leva a busca.html (leituras, cadernos, aulas, anotações e diário). */
function renderBusca() {
  return el("form", { class: "busca-portal", role: "search", action: "busca.html", method: "get" },
    el("label", { for: "busca-portal-q", class: "sr-only" }, "Buscar nas leituras, cadernos e anotações"),
    el("input", { id: "busca-portal-q", name: "q", type: "search", minlength: "3", maxlength: "80", required: true, autocomplete: "off", enterkeyhint: "search", placeholder: "Buscar nas leituras, cadernos e anotações" }),
    new URLSearchParams(location.search).has("mock") && el("input", { type: "hidden", name: "mock", value: "1" }),
    el("button", { type: "submit", class: "btn btn-linha" }, icon("busca", "16"), "Buscar"));
}

/** Provas atribuídas para ler (avaliadores). */
function renderToReview() {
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

function renderMonth(grade, sub) {
  const inSub = (x) => (sub ? x.subgrade_position === sub.position : true);
  const text = current.texts.find((t) => inSub(t));
  const centrals = current.readings.filter((r) => inSub(r) && r.layer === "central");
  const central = centrals.find((r) => !r.read) ?? centrals[0];
  const anchor = sub ? `#sub-${me.grade_level}-${sub.position}` : "#estudo";

  const ler = [text && textLabel(text),
    central && `Leitura central: ${[central.author, central.title, central.excerpt].filter(Boolean).join(", ")}`].filter(Boolean);
  const practice = sub?.practice_step || grade.practice;
  const debate = current.debates.find((d) => !d.locked);

  const items = [
    ler.length && { icon: "ler", verb: "Ler", text: ler, link: { href: anchor, label: "Ver as leituras", open: anchor } },
    practice && { icon: "praticar", verb: "Praticar", text: practice, link: grade.practice ? { href: "#pratica", label: "Ver a prática do grau" } : null },
    grade.journal_question && { icon: "escrever", verb: "Escrever", text: grade.journal_question, link: { href: "perfil.html#diario", label: "Abrir o diário" } },
    debate
      ? { icon: "conversar", verb: "Conversar", text: `${debate.title}, ${formatDateTime(debate.starts_at)}`, link: debate.link ? { href: debate.link, label: "Entrar na sala", ext: true } : null }
      : { icon: "conversar", verb: "Conversar", text: "A roda do mês acontece na semana seguinte à lua cheia.", link: { href: DISCORD, label: "Combinar no Discord", ext: true } },
  ].filter(Boolean).slice(0, 4);

  return el("section", { class: "bloco", "aria-labelledby": "t-mes" },
    el("h3", { id: "t-mes", class: "subtitulo-cap" }, "Este mês"),
    el("ul", { class: "tarefas" }, items.map((i) => el("li", {},
      icon(i.icon, "24"),
      el("div", {},
        el("p", { class: "tarefa-verbo" }, i.verb),
        [i.text].flat().map((t) => el("p", { class: "tarefa-texto" }, t)),
        i.link && el("a", {
          class: "link link-ouro", href: i.link.href,
          target: i.link.ext ? "_blank" : null, rel: i.link.ext ? "noopener" : null,
          onclick: i.link.open ? () => { const d = document.querySelector(i.link.open); if (d) d.open = true; } : null,
        }, i.link.label, icon(i.link.ext ? "seta-fora" : "seta", "16")))))));
}

// ---------- Sua monografia do grau ----------

const ESTRUTURA = [
  ["A pergunta do grau", "e a sua resposta."],
  ["Diálogo com as leituras", "pelo menos duas leituras do grau, com a referência."],
  ["A prática", "contada a partir do seu diário."],
  ["Fonte e interpretação", "o que é da fonte e o que é seu."],
];

/** Barra de prazo: do começo do grau até o fim do envio (14 dias antes do selo). */
function barraPrazo(prazo, aberta, item) {
  const inicio = new Date(me.grade_since).getTime();
  const total = Math.max(1, prazo - inicio);
  const pct = Math.min(100, Math.max(0, ((Date.now() - inicio) / total) * 100));
  const dias = Math.ceil((prazo - Date.now()) / 86400000);
  const enviada = item && /Enviada|leitura|Passa/.test(item.detail);
  const texto = enviada ? "Monografia entregue."
    : dias < 0 ? "O prazo deste selo passou; o envio reabre depois do selo."
      : `${aberta ? "Envio aberto" : "Envio fecha"} · faltam ${dias} ${dias === 1 ? "dia" : "dias"} até ${formatDate(new Date(prazo).toISOString())}`;
  return el("div", { class: `prazo${dias < 14 && !enviada ? " prazo-perto" : ""}${enviada ? " prazo-feito" : ""}` },
    el("div", { class: "prazo-trilho", role: "progressbar", "aria-label": "Tempo até o prazo da monografia",
      "aria-valuemin": "0", "aria-valuemax": "100", "aria-valuenow": String(Math.round(enviada ? 100 : pct)) },
    el("span", { style: `width:${enviada ? 100 : pct}%` })),
    el("p", { class: "prazo-texto" }, texto));
}

function renderMonograph(grade, subs) {
  if (!grade.requires_monograph || !grade.monograph_theme) return null;
  const item = reqs?.items?.find((i) => i.key === "monografia");
  const visao = subs.find((s) => s.position === 3);
  const selo = reqs?.next_date;
  const prazo = selo ? new Date(`${selo}T12:00:00-03:00`).getTime() - 14 * 86400000 : null;
  const prazoTxt = prazo ? formatDate(new Date(prazo).toISOString()) : null;
  const cur = current.subgrade ?? 4;
  const aberta = cur >= 3;
  const tamanho = `${milhar(grade.monograph_min_words)} a ${milhar(grade.monograph_max_words)} palavras`;
  const fatos = [
    ["Tema", grade.monograph_theme],
    ["Tamanho", tamanho],
    ["Prazo", [
      aberta ? "O envio está aberto" : `Abre no subgrau ${me.grade_level}.3${visao ? ` (${visao.name})` : ""}`,
      prazoTxt ? `e vai até ${prazoTxt}, 14 dias antes do selo de ${formatDate(selo)}, quando os avaliadores são sorteados.` : "e vai até 14 dias antes do selo.",
    ].join(" ")],
  ];
  const detalhes = [
    el("dl", { class: "mono-fatos" }, fatos.map(([k, v]) => el("div", {}, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))),
    el("p", { class: "rotulo mono-estrutura-titulo" }, "Estrutura"),
    el("ol", { class: "mono-estrutura" }, ESTRUTURA.map(([t, x]) => el("li", {}, el("strong", {}, t), `: ${x}`))),
    el("div", { class: "mono-acoes" },
      el("a", { class: "btn btn-pequeno", href: "perfil.html?monografia=abrir#monografias" },
        item?.detail === "Ainda não começada" ? "Começar o rascunho" : "Abrir o rascunho"),
      item && el("span", { class: `tag${item.done ? " tag-ok" : ""}` }, item.detail)),
    el("p", { class: "ajuda" }, "Dois leitores sorteados respondem quatro perguntas: respondeu à pergunta do grau? Usou as leituras, com referência? Contou a prática com honestidade? Separou fonte de opinião? Quatro “sim” passam; qualquer “não” volta como “ainda não”, com um comentário dizendo o que falta."),
  ];
  // Antes de o envio abrir (e sem rascunho), o bloco fica recolhido: o tema e a estrutura estão a um toque.
  const recolher = !aberta && (!item || item.detail === "Ainda não começada");
  return el("section", { class: "bloco monografia-grau", id: "monografia", "aria-labelledby": "t-mono" },
    el("h3", { id: "t-mono", class: "sr-only" }, "Monografia do grau"),
    prazo && barraPrazo(prazo, aberta, item),
    recolher
      ? el("details", { class: "recolhivel" },
        el("summary", {}, `Tema, tamanho e estrutura · abre no subgrau ${me.grade_level}.3`, icon("abrir", "16")),
        ...detalhes)
      : detalhes);
}

// ---------- Sua dupla (irmão de selo) ----------

function renderPair(grade) {
  const section = el("section", { class: "bloco dupla", id: "dupla", "aria-labelledby": "t-dupla" },
    el("div", { class: "bloco-topo" },
      el("h2", { id: "t-dupla" }, "Sua dupla"),
      el("button", { type: "button", class: "link link-ouro", onclick: abrirComoFunciona }, "Como funciona")));
  const d = rel?.dupla;
  const redraw = () => section.replaceWith(renderPair(grade));

  if (!d) {
    section.append(vazio({
      nivel: Math.max(1, me.grade_level),
      texto: me.grade_level === 0
        ? "A dupla começa no Grau I, sorteada entre quem entra com você."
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
    renderCalendar(d) ?? "");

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
function renderNextTalk(d) {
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

function renderCalendar(d) {
  if (!descreveHorario(d)) return null;
  const pergunta = current.grade.journal_question || PERGUNTA_PADRAO;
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

/** Datas sugeridas dos três encontros, a partir do início do vínculo e do calendário. */
function sponsorPlan(since) {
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

function sponsorChecklist(link, redraw) {
  return el("ol", { class: "encontros-padrinho" }, sponsorPlan(link.since).map((s) => {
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

function renderSponsor() {
  const p = rel?.padrinho;
  const afilhados = (rel?.afilhados ?? []).filter((a) => a.grade_level <= 1);
  const showOwn = me.grade_level <= 1;
  if (!showOwn && !afilhados.length) return null;

  const section = el("section", { class: "bloco padrinho-bloco", id: "padrinho", "aria-labelledby": "t-padrinho" });
  const redraw = () => section.replaceWith(renderSponsor());
  section.append(el("div", { class: "bloco-topo" },
    el("h2", { id: "t-padrinho" }, showOwn ? "Seu padrinho" : "Seus afilhados"),
    el("button", { type: "button", class: "link link-ouro", onclick: abrirComoFunciona }, "Como funciona")));

  if (showOwn) {
    if (p) {
      section.append(
        el("div", { class: "vinculo-linha" }, avatar(p, "m"),
          el("div", {}, el("p", { class: "dupla-nome" }, p.nickname || p.name),
            el("p", { class: "ajuda" }, "Acompanha seus primeiros passos no Grau I. Não manda em você nem avalia seu trabalho."))),
        sponsorChecklist(p, redraw));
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
        sponsorChecklist(a, redraw)));
    }
  }
  return section;
}

function renderNextMeeting() {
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
 */
function renderGrupo() {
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
    el("a", { class: "btn btn-linha", href: assinarHref() }, "Assinar e entrar no grupo"));
}

function renderHowItWorks() {
  const qa = [
    ["O que é um grau?", "Um degrau da escada, com cerca de três meses de leituras, uma prática e uma roda por mês. São sete graus, da Lua a Saturno, e a Oitava. Antes deles fica o Grau 0, a porta."],
    ["E uma etapa?", "Um passo da prática do grau. A etapa avança a cada sete dias de prática, sem passar à frente do subgrau."],
    ["O que é um subgrau?", "Cada grau tem quatro subgraus, um por lua cheia. A cada lua cheia abre o subgrau seguinte, com um novo texto e uma nova leitura central."],
    ["O que é um selo?", "O encontro que marca a passagem de um grau para o seguinte, nos solstícios e equinócios. Quem cumpriu os requisitos sobe automaticamente na data do selo."],
    ["O que são os Cadernos?", "Os textos que a Ágora escreve para você ler: o Caderno de Instrução e três Cadernos por grau, um a cada subgrau. “Monografia” é só o que você escreve."],
    ["Como se sobe de grau?", "Do Grau I ao VII você escreve uma monografia por grau, sobre o tema do grau. Ela abre no subgrau 3 e vai até 14 dias antes do selo. Dois membros sorteados respondem quatro perguntas com sim ou não; quatro “sim” passam. Com “ainda não”, você revê e tenta de novo no selo seguinte, sem punição. O diário é privado e não é avaliado."],
    ["Padrinho e dupla", "O padrinho é quem te convidou e acompanha seus primeiros passos no Grau I. A dupla é alguém do seu grau, sorteado a cada novo grau, para uma conversa de 20 minutos por semana. Ninguém avalia ninguém, e a troca de dupla é livre."],
    ["O que significa o sigilo estar ativo?", "Na noite do Primeiro Selo, o sigilo da Ágora foi consagrado e ligado a você. A partir do Grau I ele está ativo: você o recarrega na prática diária e ele acompanha sua subida pelos céus. No nível 0, antes do rito, o sigilo permanece desativado."],
    ["Por que um horário fixo?", "A primeira lição do Grau I é a constância. Escolha um horário fixo e volte a ele todos os dias. A vela mostra os seus últimos 14 dias: derrete quando você se ausenta e se refaz quando você volta."],
    ["O que são as três camadas de leitura?", "A leitura central é para todos e é a base da roda. A complementar amplia o tema; o aprofundamento traz um texto mais difícil ou acadêmico. Essas duas são opcionais."],
  ];
  return el("div", { class: "como-funciona" },
    el("dl", {}, qa.map(([q, a]) => el("div", {}, el("dt", {}, q), el("dd", {}, a)))));
}

// ---------- Estudo do grau ----------

function renderStudy() {
  const section = el("div", { class: "estudo", id: "estudo" });
  const area = el("div", {});
  const ultimo = me.is_staff ? 8 : me.grade_level; // a equipe vê todos os graus
  if (ultimo > 0) {
    const tabs = el("div", { class: "abas", role: "group", "aria-label": "Escolha o grau" });
    for (let l = 0; l <= ultimo; l++) {
      tabs.append(el("button", {
        type: "button", "data-level": l, "aria-pressed": String(l === me.grade_level),
        onclick: () => openGrade(l, tabs, area),
      }, gradeLabel(l)));
    }
    section.append(tabs);
  }
  area.append(renderGrade(current, true));
  section.append(area);
  return section;
}

async function openGrade(level, tabs, area) {
  for (const b of tabs.querySelectorAll("button")) b.setAttribute("aria-pressed", String(Number(b.dataset.level) === level));
  if (level === me.grade_level) return area.replaceChildren(renderGrade(current, true));
  area.replaceChildren(esqueleto("texto"));
  const { data, error } = await sb.rpc("grade_content", { p_level: level });
  area.replaceChildren(error ? el("p", { class: "erro" }, authMessage(error)) : renderGrade(data, false));
}

function renderGrade(data, isCurrent) {
  const box = el("div", {});
  const g = data.grade;
  const sobre = [
    g.word && ["Palavra do selo", `${g.word} (${g.word_meaning})`],
    g.office && ["O grau abre", g.office],
    g.practice && ["Prática do grau", g.practice, "pratica"],
    g.dante && ["Fio fixo · Dante", g.dante],
    g.agrippa && ["Fio fixo · Agrippa, Filosofia Oculta", g.agrippa],
  ].filter(Boolean);
  if (sobre.length) {
    box.append(el("dl", { class: "sobre-grau" }, sobre.map(([k, v, id]) =>
      el("div", { id: isCurrent ? id : null }, el("dt", { class: "rotulo" }, k), el("dd", {}, v)))));
  }

  const groups = new Map(); // subgrau (ou 0 = grau todo) → itens
  const add = (kind, item) => {
    const key = item.subgrade_position ?? 0;
    if (!groups.has(key)) groups.set(key, { texts: [], lessons: [], readings: [] });
    groups.get(key)[kind].push(item);
  };
  for (const t of data.texts) add("texts", t);
  for (const l of data.lessons) add("lessons", l);
  for (const r of data.readings) add("readings", r);

  if (groups.has(0)) box.append(renderGroupBody(groups.get(0)));

  if (data.subgrades.length) {
    const future = futureMeetings();
    const list = el("div", { class: "etapas" });
    for (const s of data.subgrades) {
      const cur = data.subgrade ?? 4;
      const state = !isCurrent || s.position < cur ? "concluido" : s.position === cur ? "atual" : "fechado";
      const opensAt = state === "fechado" ? future[s.position - cur - 1]?.date : null;
      const items = groups.get(s.position);
      list.append(el("details", {
        class: `etapa etapa-${state}`, id: `sub-${g.level}-${s.position}`, open: state === "atual",
      },
      el("summary", {},
        el("span", { class: "etapa-num numero" }, `${g.level}.${s.position}`),
        el("span", { class: "etapa-nome" }, s.name, el("span", { class: "etapa-sentido" }, s.meaning)),
        el("span", { class: "etapa-estado" },
          state === "atual" ? el("span", { class: "tag tag-ouro" }, "atual")
            : state === "concluido" ? "concluído"
              : (opensAt ? `abre em ${dateParts(opensAt).curta}` : "abre numa próxima lua")),
        icon("abrir", "16")),
      el("div", { class: "etapa-corpo" },
        items ? renderGroupBody(items) : el("p", { class: "secundario" }, state === "fechado"
          ? "O conteúdo deste subgrau aparece aqui quando ele abrir."
          : "Conteúdo em preparação."))));
    }
    box.append(list);
  } else if (!data.texts.length && !data.lessons.length && !data.readings.length) {
    box.append(el("p", { class: "secundario" }, "O conteúdo deste grau está em preparação."));
  }
  return box;
}

function renderGroupBody(g) {
  const parts = [];
  const textos = [...g.texts].sort((a, b) => (b.kind === "instrucao") - (a.kind === "instrucao"));
  if (textos.length) parts.push(el("div", {}, el("h3", { class: "rotulo" }, "Cadernos"), el("ul", { class: "itens" }, textos.map(renderText))));
  if (g.lessons.length) parts.push(el("div", {}, el("h3", { class: "rotulo" }, "Aulas"), el("ul", { class: "itens" }, g.lessons.map(renderLesson))));
  if (g.readings.length) {
    const layers = [["central", "Leitura central"], ["complementar", "Complementar, opcional"], ["aprofundamento", "Aprofundamento, opcional"]];
    const wrap = el("div", {});
    for (const [key, label] of layers) {
      const rs = g.readings.filter((r) => r.layer === key);
      if (!rs.length) continue;
      wrap.append(el("h3", { class: "rotulo" }, label), el("ul", { class: "itens" }, rs.map(renderReading)));
    }
    parts.push(wrap);
  }
  return el("div", { class: "grupo" }, parts);
}

function renderText(t) {
  return el("li", { class: `item${t.kind === "instrucao" ? " item-instrucao" : ""}${t.locked ? " bloqueado" : ""}` },
    el("p", { class: "item-titulo" }, textLabel(t)),
    t.summary && el("p", { class: "item-det" }, t.summary),
    !t.locked && (t.has_body || t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
      t.has_body && el("a", { class: "btn btn-pequeno", href: `caderno.html?id=${t.id}` }, icon("ler", "16"), "Ler o caderno"),
      t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); logOpen(t.id, "pdf"); } }, icon("arquivo", "16"), "Ler PDF"),
      t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); logOpen(t.id, "audio"); } }, icon("audio", "16"), "Ouvir áudio")),
    lockNote(t.locked));
}

function renderLesson(l) {
  const li = el("li", { class: `item${l.locked ? " bloqueado" : ""}`, id: `aula-${l.id}` },
    el("p", { class: "item-titulo" }, l.title),
    (l.description || l.duration_min) && el("p", { class: "item-det" },
      [l.description, l.duration_min ? `${l.duration_min} min` : null].filter(Boolean).join(" · ")),
    lockNote(l.locked));
  if (!l.locked && l.youtube_id) {
    const box = el("div", { class: "video" });
    box.append(el("button", {
      type: "button", "aria-label": `Assistir: ${l.title}`,
      onclick: () => box.replaceChildren(el("iframe", {
        src: `https://www.youtube-nocookie.com/embed/${l.youtube_id}?autoplay=1&rel=0&modestbranding=1`,
        title: l.title, allow: "autoplay; encrypted-media; picture-in-picture; fullscreen", allowfullscreen: true,
      })),
    }, el("img", { src: `https://i.ytimg.com/vi/${l.youtube_id}/hqdefault.jpg`, alt: "", loading: "lazy" }), icon("video", "32")));
    li.append(box);
  }
  return li;
}

function readToggle(r) {
  const paint = () => button.replaceChildren(...(r.read ? [icon("check", "16"), "Lida"] : ["Marcar como lida"]));
  const button = el("button", {
    type: "button", class: "btn btn-linha btn-pequeno lida", "aria-pressed": String(Boolean(r.read)),
    onclick: async () => {
      button.disabled = true;
      const { error } = r.read
        ? await sb.from("reading_progress").delete().eq("reading_id", r.id).eq("profile_id", me.id)
        : await sb.from("reading_progress").insert({ reading_id: r.id, profile_id: me.id });
      button.disabled = false;
      if (error) return alert(authMessage(error));
      r.read = !r.read;
      button.setAttribute("aria-pressed", String(r.read));
      paint();
    },
  });
  paint();
  return button;
}

function renderReading(r) {
  return el("li", { class: `item${r.locked ? " bloqueado" : ""}`, id: `leitura-${r.id}` },
    el("p", { class: "item-titulo" }, el("span", { class: "item-autor" }, r.author), " · ", el("cite", {}, r.title)),
    [r.excerpt, r.note].some(Boolean) && el("p", { class: "item-det" }, [r.excerpt, r.note].filter(Boolean).join(" · ")),
    r.locked !== "subgrau" && el("div", { class: "item-acoes" },
      !r.locked && r.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "textos", r.pdf_path) }, icon("arquivo", "16"), "Abrir PDF"),
      !r.locked && r.url && el("a", { class: "btn btn-linha btn-pequeno", href: r.url, target: "_blank", rel: "noopener" }, icon("seta-fora", "16"), r.pdf_path ? "Link" : "Abrir PDF"),
      readToggle(r)),
    !r.locked && r.audio_path && playerLeitura({ bucket: "textos", path: r.audio_path, rotulo: "Leitura em voz alta" }),
    !r.locked && renderNotes(r),
    !r.locked && r.file_locked && lockNote("assinatura"),
    lockNote(r.locked));
}

// ---------- Âncora do endereço ----------

/**
 * Vai até o alvo do endereço (#oficio, #leitura-…, #aula-…, #nota-…, vindos da busca ou de um e-mail):
 * abre os <details> em volta, rola até ele e, numa anotação, já deixa o cursor no campo.
 */
function irParaAncora() {
  if (!location.hash) return;
  let alvo = null;
  try { alvo = document.getElementById(decodeURIComponent(location.hash.slice(1))); } catch { return; }
  if (!alvo) return;
  abrirAte(alvo);
  alvo.scrollIntoView({ block: alvo.matches("li, textarea") ? "center" : "start", behavior: "instant" });
  if (alvo.matches("textarea")) alvo.focus({ preventScroll: true });
}
addEventListener("hashchange", irParaAncora);

// ---------- Conta criada pelo Google ----------

/**
 * Contas criadas pelo Google chegam sem a confirmação de 18 anos e dos termos. Quem marcou a caixa no
 * cadastro passa direto; os outros confirmam aqui antes de ver o portal. O convite digitado no
 * cadastro com Google também é resgatado aqui.
 */
async function confirmarIdade() {
  const ler = (k) => { try { const v = localStorage.getItem(k); localStorage.removeItem(k); return v; } catch { return null; } };
  const convite = ler("agora_convite");
  if (convite) sb.rpc("redeem_invite", { p_code: convite }).then(() => {}, () => {});
  if (!("age_confirmed_at" in me) || me.age_confirmed_at) return;
  if (!ler("agora_idade_ok")) {
    const caixa = el("input", { type: "checkbox" });
    const erro = el("p", { class: "erro", role: "alert" });
    erro.hidden = true;
    const ok = await new Promise((resolve) => {
      const dlg = el("dialog", { class: "dialogo", "aria-labelledby": "t-idade" },
        el("form", { method: "dialog", class: "formulario", onsubmit: (e) => {
          if (!caixa.checked) { e.preventDefault(); erro.textContent = "Marque a confirmação para continuar."; erro.hidden = false; return; }
          resolve(true);
        } },
          el("h2", { id: "t-idade" }, "Antes de entrar"),
          el("p", { class: "secundario" }, "A Ágora é para quem tem 18 anos ou mais."),
          el("label", { class: "check" }, caixa, " Tenho 18 anos ou mais e concordo com os ",
            el("a", { href: "termos.html", target: "_blank" }, "termos de uso"), " e a ",
            el("a", { href: "privacidade.html", target: "_blank" }, "política de privacidade"), "."),
          erro,
          el("div", { class: "dialogo-acoes" },
            el("button", { type: "button", class: "btn btn-linha", onclick: () => resolve(false) }, "Sair"),
            el("button", { type: "submit", class: "btn" }, "Continuar"))));
      dlg.addEventListener("cancel", (e) => e.preventDefault()); // Esc não fecha: é preciso escolher
      document.body.append(dlg);
      dlg.showModal();
    });
    document.querySelector("dialog.dialogo")?.remove();
    if (!ok) {
      await sb.auth.signOut();
      location.replace("index.html");
      return new Promise(() => {});
    }
  }
  const { data, error } = await sb.rpc("confirmar_idade");
  if (error) throw error;
  me.age_confirmed_at = data;
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  const [p, g, m] = await Promise.all([
    sb.rpc("my_profile"),
    sb.rpc("graus_visiveis"), // a doutrina só vem até o grau da pessoa
    sb.from("meetings").select("date, name").gte("date", todayBR()).order("date").limit(8),
  ]);
  for (const r of [p, g, m]) if (r.error) throw r.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data;
  await confirmarIdade();
  setGradeAccent(me.grade_level);
  grades = g.data;
  meetings = m.data;
  const [c, r, q, v] = await Promise.all([
    sb.rpc("grade_content", { p_level: me.grade_level }),
    sb.rpc("my_relationships"),
    sb.rpc("my_requirements"),
    sb.rpc("my_reviews"),
  ]);
  if (c.error) throw c.error;
  current = c.data;
  rel = r.data ?? null;
  reqs = q.data ?? null;
  reviews = v.data ?? [];
  // Anotações nas leituras, presença do dia (automática) e meditação de hoje.
  const nada = Promise.resolve({ data: null });
  const [n, pr, md, of, ps, sk, bd, st] = await Promise.all([
    sb.from("reading_notes").select("reading_id, body, updated_at"),
    praticaLiberada(me) ? sb.rpc("registrar_presenca", { p_vela: false }) : nada,
    praticaLiberada(me) ? sb.from("journal_entries").select("id, duration_min, date").eq("kind", "meditacao").eq("date", todayBR()).limit(1) : Promise.resolve({ data: [] }),
    praticaLiberada(me) ? sb.rpc("today_office") : nada,
    sb.rpc("pergunta_selo"),
    // Etapas da prática do grau, para os selos de etapa em "Caminho até o selo".
    praticaLiberada(me) ? sb.rpc("my_sky") : nada,
    praticaLiberada(me) ? sb.rpc("insignias_de", { p_profile: me.id }) : nada,
    praticaLiberada(me) ? sb.rpc("current_stage") : nada,
  ]);
  pratica = { sky: sk.data ?? null, badges: bd.data ?? [], stage: st.data ?? null };
  oficio = of.data ?? null;
  perguntaSelo = ps.error ? null : ps.data ?? null;
  notas = new Map((n.data ?? []).map((x) => [x.reading_id, x]));
  presenca = pr.data ?? null;
  meditacaoHoje = md.data?.[0] ?? null;
  // Datas sugeridas dos encontros de padrinho: calendário desde o início do vínculo mais antigo.
  const desde = [rel?.padrinho?.since, ...(rel?.afilhados ?? []).map((a) => a.since)].filter(Boolean).sort()[0];
  if (desde) {
    const { data } = await sb.from("meetings").select("date, name").gte("date", desde.slice(0, 10)).order("date").limit(24);
    allMeetings = data ?? [];
  }
  if (me.subscribed || me.is_staff) grupo = (await sb.rpc("grupo_assinantes")).data ?? null;
  ajustarNavegacao(me, { avaliar: reviews.length > 0 });
  render();
  irParaAncora();
  // "Entrar na sala" ganha destaque sozinho perto do horário.
  setInterval(() => {
    const n = document.querySelector(".dupla-proxima");
    if (n && rel?.dupla) n.replaceWith(renderNextTalk(rel.dupla));
  }, 60000);
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
