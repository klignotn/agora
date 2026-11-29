// Magia na Prática: a vitrine dos assinantes. O ritual do mês, oficinas, o encontro ao vivo e a
// biblioteca, mais as horas planetárias do dia. Quem não assina vê títulos, resumos e prévias, e o
// planeta do dia e da hora; quem assina abre tudo. O conteúdo vem de magia_lista(), que já filtra.
import { authMessage, el, icon, ajustarNavegacao, formatDateTime, gradeLabel, openFile, requireSession, sb, setGradeAccent, signedUrl } from "./sb.js";
import { markdown } from "./markdown.js";
import { PLANETAS } from "./oficio.js";
import { vazio } from "./ui.js";
import { cartaoOniromante } from "./oniromante.js";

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
// Nascer e pôr do sol pelo algoritmo do SunCalc (precisão de um ou dois minutos).
const RAD = Math.PI / 180, DIA_MS = 864e5, J1970 = 2440588, J2000 = 2451545;
function solNasceEPoe(data, lat, lng) {
  const toDays = (d) => d.valueOf() / DIA_MS - 0.5 + J1970 - J2000;
  const fromJulian = (j) => new Date((j + 0.5 - J1970) * DIA_MS);
  const e = RAD * 23.4397, J0 = 0.0009, lw = RAD * -lng, phi = RAD * lat;
  const n = Math.round(toDays(data) - J0 - lw / (2 * Math.PI));
  const ds = J0 + lw / (2 * Math.PI) + n;
  const M = RAD * (357.5291 + 0.98560028 * ds);
  const L = M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
  const dec = Math.asin(Math.sin(L) * Math.sin(e));
  const jNoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const w = Math.acos((Math.sin(RAD * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
  const a = J0 + (w + lw) / (2 * Math.PI) + n;
  const jSet = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  return { nasce: fromJulian(jNoon - (jSet - jNoon)), poe: fromJulian(jSet) };
}

const CALDEIA = ["saturno", "jupiter", "marte", "sol", "venus", "mercurio", "lua"];
const REGENTE_DO_DIA = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"]; // domingo a sábado

/** As 24 horas planetárias do dia que começa no nascer do sol de `data` (dia local). */
function horasDoDia(data, lat, lng) {
  const meioDia = new Date(data.getFullYear(), data.getMonth(), data.getDate(), 12);
  const amanha = new Date(meioDia.getTime() + DIA_MS);
  const hoje = solNasceEPoe(meioDia, lat, lng);
  const depois = solNasceEPoe(amanha, lat, lng);
  const regente = REGENTE_DO_DIA[meioDia.getDay()];
  const ini = CALDEIA.indexOf(regente);
  const horas = [];
  const hDia = (hoje.poe - hoje.nasce) / 12, hNoite = (depois.nasce - hoje.poe) / 12;
  for (let i = 0; i < 24; i += 1) {
    const inicio = i < 12 ? new Date(hoje.nasce.getTime() + i * hDia) : new Date(hoje.poe.getTime() + (i - 12) * hNoite);
    const fim = i < 12 ? new Date(hoje.nasce.getTime() + (i + 1) * hDia) : new Date(hoje.poe.getTime() + (i - 11) * hNoite);
    horas.push({ n: i + 1, noite: i >= 12, planeta: CALDEIA[(ini + i) % 7], inicio, fim });
  }
  return { regente, nasce: hoje.nasce, poe: hoje.poe, horas };
}

const LOCAL_PADRAO = { lat: -23.5505, lng: -46.6333, nome: "São Paulo" };
function lerLocal() {
  try { return JSON.parse(localStorage.getItem("agora-local")) ?? LOCAL_PADRAO; } catch { return LOCAL_PADRAO; }
}
function guardarLocal(l) { try { localStorage.setItem("agora-local", JSON.stringify(l)); } catch { /* sem armazenamento */ } }

const hm = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
const nomePlaneta = (p) => `${PLANETAS[p].simbolo} ${PLANETAS[p].nome}`;

function renderHoras() {
  let local = lerLocal();
  let desloc = 0; // dias a partir de hoje (assinantes navegam pela semana)
  const caixa = el("div", {});
  const sec = el("section", { class: "bloco magia-horas", "aria-labelledby": "t-horas" },
    el("h2", { id: "t-horas" }, "Horas planetárias"),
    el("p", { class: "secundario prosa" }, "Na tradição, cada dia e cada hora têm um planeta regente. As horas planetárias dividem o dia, do nascer ao pôr do sol, e a noite, do pôr ao nascer, em doze partes cada, que mudam de tamanho com as estações. Use para escolher a hora da prática."),
    caixa);

  const desenhar = () => {
    const agora = new Date();
    let base = new Date(agora.getTime() + desloc * DIA_MS);
    let dia = horasDoDia(base, local.lat, local.lng);
    // Antes do nascer do sol, ainda vale o dia planetário de ontem.
    if (desloc === 0 && agora < dia.nasce) { base = new Date(agora.getTime() - DIA_MS); dia = horasDoDia(base, local.lat, local.lng); }
    const atual = dia.horas.find((h) => agora >= h.inicio && agora < h.fim);
    const proxima = atual && dia.horas[atual.n];
    const dataTxt = base.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });

    const local$ = el("p", { class: "ajuda" }, `Calculado para ${local.nome}. `,
      el("button", { type: "button", class: "link", onclick: () => {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition((pos) => {
          local = { lat: pos.coords.latitude, lng: pos.coords.longitude, nome: "a sua localização" };
          guardarLocal(local); desenhar();
        }, () => {}, { maximumAge: 864e5, timeout: 10000 });
      } }, "Usar minha localização"));

    const resumo = el("div", { class: "magia-hoje" },
      el("p", {}, el("span", { class: "rotulo" }, desloc === 0 ? "Hoje" : "Dia"), " ", dataTxt, ": ", el("strong", {}, `dia ${PLANETAS[dia.regente].artigo} ${nomePlaneta(dia.regente)}`)),
      el("p", { class: "secundario" }, `Sol nasce às ${hm(dia.nasce)} e se põe às ${hm(dia.poe)}.`),
      desloc === 0 && atual && el("p", {}, "Agora: ", el("strong", {}, `hora ${PLANETAS[atual.planeta].artigo} ${nomePlaneta(atual.planeta)}`),
        ` até ${hm(atual.fim)}`, proxima ? `; depois, ${PLANETAS[proxima.planeta].nome}.` : "."));

    if (!assinante) {
      caixa.replaceChildren(resumo, local$,
        el("div", { class: "magia-trancado" }, icon("cadeado", "16"),
          el("p", {}, "A tabela completa das 24 horas, para hoje e os próximos sete dias, é para assinantes. ",
            el("a", { class: "link link-ouro", href: assinarHref() }, "Assinar"))));
      return;
    }
    const nav = el("div", { class: "magia-dias" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", disabled: desloc <= 0, onclick: () => { desloc -= 1; desenhar(); } }, "Dia anterior"),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", disabled: desloc >= 7, onclick: () => { desloc += 1; desenhar(); } }, "Próximo dia"));
    const tabela = el("table", { class: "magia-tabela" },
      el("thead", {}, el("tr", {}, el("th", { scope: "col" }, "Hora"), el("th", { scope: "col" }, "Planeta"), el("th", { scope: "col" }, "Das"), el("th", { scope: "col" }, "Às"))),
      el("tbody", {}, dia.horas.map((h) => el("tr", { class: `${h.noite ? "noite" : ""}${h === atual && desloc === 0 ? " atual" : ""}` },
        el("td", {}, `${h.noite ? "Noite" : "Dia"} ${h.noite ? h.n - 12 : h.n}`), el("td", {}, nomePlaneta(h.planeta)),
        el("td", {}, hm(h.inicio)), el("td", {}, hm(h.fim))))));
    caixa.replaceChildren(resumo, local$, nav, el("div", { class: "tabela-rolagem" }, tabela));
  };
  desenhar();
  return sec;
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
        el("li", {}, el("strong", {}, "Horas planetárias"), " completas da semana"),
        el("li", {}, el("strong", {}, "Análise do diário por IA"), " e o ", el("strong", {}, "grupo dos assinantes"), " no WhatsApp")),
      el("a", { class: "btn", href: assinarHref() }, "Assinar por R$ 29,90 por mês")));
  }
  blocos.push(cartaoOniromante(me, { assinarHref: assinarHref() }));
  blocos.push(renderHoras());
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
  app.replaceChildren(el("div", { class: "magia" }, ...blocos));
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
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
