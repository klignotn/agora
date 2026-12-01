// Perfil do membro: cartão, requisitos do próximo grau, monografias (uma por grau, do I ao VII),
// Cadernos da Ágora, diário, convites, dados pessoais, assinatura, histórico e segurança.
import {
  authMessage, avatar, el, formatDate, gradeLabel, icon, milhar, openFile, ajustarNavegacao, praticaLiberada, requireSession, sb, setGradeAccent, signedUrl, textLabel, toast, todayBR, TZ,
} from "./sb.js";
import { esqueleto, filhos, GRAUS, MOCK, revelar, selo, vazio } from "./ui.js";
import { renderCeuSection, renderFlorilegioSection } from "./perfil-oficio.js";
import { renderDiario } from "./diario.js";
import { PLANETAS } from "./horas.js";
import { botaoIA, renderAnalise } from "./ia.js";
import { desligarPush, ligarPush, precisaTelaInicio, pushBloqueado, pushDisponivel, sincronizarPush } from "./push.js";
import { CONQUISTAS_TARO, pessoaHref } from "./social.js";

// Estrutura fixa da monografia, em espelho com a dos Cadernos.
const MODELO = [
  "## A pergunta do grau, e a minha resposta",
  "## Diálogo com as leituras (pelo menos duas, com a referência)",
  "## A prática, a partir do diário",
  "## O que é fonte e o que é interpretação minha",
].join("\n\n\n") + "\n";

const app = document.getElementById("app");
const session = await requireSession();
const uid = session.user.id;
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, grades, reqs, monos, journal, rel, invites = [], analyses = [], presencas = [], eventos = [];
let offices = [], sky = null, badges = [], flor = null, stage = null; // ofício diário

async function load() {
  const umAno = new Date(Date.now() - 400 * 86400000).toISOString().slice(0, 10);
  const [p, g, r, m, j, rl, iv, an, pr, ev, of, sk, bd, fl, st] = await Promise.all([
    sb.rpc("my_profile"),
    sb.rpc("graus_visiveis"), // a doutrina só vem até o grau da pessoa
    sb.rpc("my_requirements"),
    sb.from("member_monographs").select("*").order("created_at", { ascending: false }),
    sb.from("journal_entries").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }).limit(400),
    sb.rpc("my_relationships"),
    sb.rpc("my_invites"),
    sb.from("journal_analyses").select("id, entry_id, month, kind, body, model, created_at").order("created_at", { ascending: false }).limit(200),
    sb.from("presencas").select("date, at, no_horario").gte("date", umAno).order("date"),
    sb.from("meetings").select("date, name").gte("date", umAno).order("date").limit(60),
    sb.from("daily_offices").select("date, completed_at, on_time, recovered").gte("date", umAno).order("date"),
    sb.rpc("my_sky"),
    sb.rpc("insignias_de", { p_profile: uid }),
    sb.rpc("my_florilegio"),
    sb.rpc("current_stage"),
  ]);
  for (const x of [p, g, r, m, j, rl, iv]) if (x.error) throw x.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data; grades = g.data; reqs = r.data; monos = m.data; journal = j.data; rel = rl.data; invites = iv.data ?? [];
  analyses = an.data ?? []; presencas = pr.data ?? []; eventos = ev.data ?? [];
  offices = of.data ?? []; sky = sk.data ?? null; badges = bd.data ?? []; flor = fl.data ?? null; stage = st.data ?? null;
  ajustarNavegacao(me);
  setGradeAccent(me.grade_level);
}

// ---------- Utilidades ----------

const grade = (level) => grades.find((g) => g.level === level) ?? { level, name: gradeLabel(level) };
const fullGrade = (level) => level === 8 ? grade(8).name : `${gradeLabel(level)} · ${grade(level).name}`;
const dateTimeBR = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
const STATUS = { rascunho: "Rascunho", enviada: "Enviada", em_leitura: "Em leitura", passa: "Passa", ainda_nao: "Ainda não" };
const SUB_STATUS = { ativo: "Ativa", pendente: "Aguardando pagamento", cancelado: "Cancelada", inadimplente: "Suspensa (pagamento atrasado)", pausado: "Em pausa" };
/** Palavras do texto, sem contar as linhas de título da estrutura ("## …"), como no servidor. */
const words = (s) => ((s ?? "").replace(/^[ \t]*#.*$/gm, "").trim().match(/\S+/g) ?? []).length;
const hasMono = (level) => grades.find((g) => g.level === level)?.requires_monograph;

function section(id, title, ...children) {
  return el("section", { class: "bloco", id, "aria-labelledby": `t-${id}` }, el("h2", { id: `t-${id}` }, title), ...children);
}

function assinarHref() {
  return `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;
}

function feedback(box, message, ok = false) {
  box.className = ok ? "ok" : "erro";
  box.textContent = message;
  box.hidden = false;
}

// ---------- Tela ----------

// O perfil em três vistas, uma de cada vez: quem você é e o caminho feito; o arquivo do estudo;
// a conta, por último. O Diário é uma página à parte (perfil.html#diario), sem as abas do perfil:
// a barra de baixo já tem "Diário", e ele não aparece duas vezes.
// O que fazer agora no grau (requisitos do selo, etapas da prática, Caderno do mês) mora no Início;
// os companheiros e os pedidos de companhia, na Conversa.
const VISTAS = [
  { id: "voce", titulo: "Você", desc: "O seu cartão e o caminho feito: o céu que você acende com a prática e as conquistas.",
    secoes: [["cartao", "Cartão"], ["ceu", "Céu, vela e insígnias"], ["conquistas", "Conquistas do tarô"], ["convites", "Convites"]] },
  { id: "estudo", titulo: "Estudo", desc: "O arquivo do seu estudo: os textos que você guardou, as monografias de cada grau e os Cadernos dos graus já abertos.",
    secoes: [["florilegio", "Florilégio"], ["monografias", "Monografias"], ["textos", "Cadernos"]] },
  { id: "conta", titulo: "Conta", desc: "Assinatura, dados pessoais, o que os outros veem, senha e o que a Ágora guarda sobre você.",
    secoes: [["assinatura", "Assinatura"], ["dados", "Dados pessoais"], ["visibilidade", "O que os outros veem"], ["seguranca", "Segurança"], ["historico", "Histórico"], ["meus-dados", "Meus dados"]] },
];
const DIARIO = { titulo: "Diário", desc: "O grau, os sonhos e as meditações, dia a dia." };
/** #diario, #diario-sonhos… abrem a página do Diário; o resto, o perfil. */
const ehDiario = (hash = location.hash) => /^#diario(-|$)/.test(hash);
let modoDiario = ehDiario();
const SECOES = VISTAS.flatMap((v) => v.secoes);
const vistaDe = (id) => VISTAS.find((v) => v.secoes.some(([s]) => s === id)) ?? null;
let vistaAtual = "voce";

/** Céu do grau ao lado da vela (que agora vem do ofício diário), insígnias e selos de etapa. */
function renderVela() {
  return renderCeuSection({ me, sky, badges, offices, eventos, stage });
}

function render() {
  modoDiario = ehDiario();
  document.title = modoDiario ? "Diário · Ágora" : "Meu perfil · Ágora";
  if (modoDiario) return renderPaginaDiario();

  const blocos = {
    cartao: el("section", { id: "cartao", class: "bloco", "aria-label": "Cartão de membro" }, renderCard(), renderProximoGrau()),
    ceu: renderVela(),
    conquistas: renderConquistas(),
    convites: renderInvites(),
    florilegio: renderFlorilegioSection({ flor, refresh: async () => { await refresh(); document.querySelector("#florilegio")?.scrollIntoView(); } }),
    monografias: renderMonographs(),
    textos: renderAgoraTexts(),
    assinatura: renderSubscription(),
    dados: renderPersonal(),
    visibilidade: renderVisibilidade(),
    seguranca: renderSecurity(),
    historico: renderHistory(),
    "meus-dados": renderMyData(),
  };

  // Abas das quatro vistas: na lateral (desktop), com as seções da vista aberta; no topo (celular).
  const nav = el("nav", { class: "perfil-nav", "aria-label": "Seções do perfil" },
    VISTAS.map((v) => el("div", { class: "perfil-nav-grupo", "data-vista": v.id },
      el("button", { type: "button", class: "perfil-nav-titulo", "data-vista": v.id, onclick: () => abrirVista(v.id, { topo: true }) }, v.titulo),
      v.secoes.length > 1 && el("ol", {}, v.secoes.map(([id, label]) => el("li", {},
        el("a", { href: `#${id}`, "data-secao": id, onclick: (e) => { e.preventDefault(); irPara(id); } },
          label)))))));
  const abas = el("div", { class: "perfil-abas", role: "tablist", "aria-label": "Partes do perfil" },
    VISTAS.map((v) => el("button", { type: "button", role: "tab", id: `aba-${v.id}`, "aria-controls": `vista-${v.id}`, "data-vista": v.id,
      onclick: () => abrirVista(v.id, { topo: true }) }, v.titulo)));
  const conteudo = el("div", { class: "perfil-conteudo" },
    VISTAS.map((v) => {
      const vista = el("div", { class: v.secoes.length === 1 ? "perfil-vista vista-unica" : "perfil-vista", id: `vista-${v.id}`, role: "tabpanel", "aria-labelledby": `aba-${v.id}` },
        el("header", { class: "perfil-vista-cabeca" },
          el("h1", {}, v.titulo),
          el("p", { class: "secundario" }, v.desc),
          v.secoes.length > 3 && el("p", { class: "perfil-vista-indice" }, v.secoes.map(([id, label]) =>
            el("a", { href: `#${id}`, onclick: (e) => { e.preventDefault(); irPara(id); } }, label)))),
        v.secoes.map(([id]) => blocos[id]));
      return vista;
    }));
  app.replaceChildren(el("div", { class: "perfil-layout" }, el("aside", { class: "perfil-lado" }, nav), abas, conteudo));
  for (const s of conteudo.querySelectorAll(".perfil-vista > .bloco")) s.classList.add("revela");
  revelar(conteudo);
  abrirVista(vistaAtual);
  acompanharSecoes(nav);
}

/** A página do Diário: título, as abas e o campo de escrever logo no alto. */
function renderPaginaDiario() {
  spy?.disconnect();
  const diario = renderDiario({ me, grade: grade(me.grade_level), journal, analyses, refresh: async (hash) => {
    if (hash) history.replaceState(null, "", hash);
    await refresh();
  } });
  app.replaceChildren(el("div", { class: "diario-pagina" },
    el("header", { class: "perfil-vista-cabeca" }, el("h1", {}, DIARIO.titulo), el("p", { class: "secundario" }, DIARIO.desc)),
    diario));
  revelar(app);
  dispatchEvent(new Event("agora:vista")); // a navegação global marca "Diário"
}

/** Mostra só a vista pedida e marca a aba. topo: volta ao começo da página. */
function abrirVista(id, { topo = false } = {}) {
  vistaAtual = id;
  for (const v of document.querySelectorAll(".perfil-vista")) v.hidden = v.id !== `vista-${id}`;
  for (const b of document.querySelectorAll(".perfil-abas [role=tab]")) b.setAttribute("aria-selected", String(b.dataset.vista === id));
  for (const g of document.querySelectorAll(".perfil-nav-grupo")) g.classList.toggle("aberto", g.dataset.vista === id);
  for (const b of document.querySelectorAll(".perfil-nav-titulo")) b.setAttribute("aria-current", b.dataset.vista === id ? "page" : "false");
  if (topo) {
    history.replaceState(null, "", `#${VISTAS.find((v) => v.id === id).secoes[0][0]}`);
    window.scrollTo({ top: 0 });
  }
  dispatchEvent(new Event("agora:vista")); // a navegação global marca Diário ou Perfil
}

/** Abre a vista da seção (ou da sub-âncora, como #diario-sonhos) e rola até ela. */
function irPara(hash) {
  // Trocar entre o Diário e o perfil (pela barra de baixo, na mesma página) redesenha a tela.
  if (ehDiario(`#${hash}`) !== modoDiario) { render(); window.scrollTo({ top: 0 }); return true; }
  if (modoDiario) { render(); return true; } // #diario-sonhos etc.: abre a aba pedida
  // Endereços antigos (e-mails, favoritos) de seções que mudaram de lugar.
  const LEVADAS = { requisitos: "portal.html#requisitos", "selos-etapa": "portal.html#selos-etapa", companheiros: "#visibilidade" };
  if (LEVADAS[hash]?.startsWith("portal")) { location.replace(LEVADAS[hash].replace("#", `${location.search}#`)); return true; }
  if (LEVADAS[hash]) hash = LEVADAS[hash].slice(1);
  const alvo = document.getElementById(hash);
  if (!alvo) return false;
  const vista = alvo.closest(".perfil-vista");
  if (vista) abrirVista(vista.id.replace(/^vista-/, ""));
  history.replaceState(null, "", `#${hash}`);
  // A primeira seção da vista abre no topo da página, com o cabeçalho da vista à vista.
  if (vista && vista.querySelector(":scope > .bloco") === alvo) window.scrollTo({ top: 0 }); else alvo.scrollIntoView();
  return true;
}
addEventListener("hashchange", () => irPara(location.hash.slice(1)));

/** Marca na navegação a seção que está na tela. */
let spy;
function acompanharSecoes(nav) {
  spy?.disconnect();
  if (!("IntersectionObserver" in window)) return;
  spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      for (const a of nav.querySelectorAll("a")) {
        if (a.dataset.secao === e.target.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
      }
    }
  }, { rootMargin: "-30% 0px -60% 0px" });
  for (const [id] of SECOES) { const s = document.getElementById(id); if (s) spy.observe(s); }
}

// ---------- Cartão de membro ----------

function renderCard() {
  const initials = (me.nickname || me.name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const foto = el("button", { type: "button", class: "foto", "aria-label": "Trocar foto", onclick: () => document.getElementById("arquivo-foto").click() },
    initials, el("span", { class: "trocar" }, "Trocar foto"));
  if (me.avatar_path) {
    signedUrl("avatars", me.avatar_path)
      .then((url) => foto.replaceChildren(el("img", { src: url, alt: "" }), el("span", { class: "trocar" }, "Trocar foto")))
      .catch(() => {});
  }
  const g = grade(me.grade_level);
  const planeta = GRAUS[me.grade_level].planeta;
  const numero = String(me.member_number ?? 0).padStart(4, "0");

  const cartao = el("div", { class: "cartao-desenho", id: "cartao-desenho" },
    el("div", { class: "cartao-cabeca" },
      el("span", { class: "cartao-escola" }, "Ágora · escola livre"),
      el("span", { class: "cartao-numero numero" }, `Nº ${numero}`)),
    el("div", { class: "cartao-miolo" },
      selo(me.grade_level, 112),
      el("div", {},
        el("p", { class: "cartao-nome serif" }, me.name || "Sem nome"),
        el("p", { class: "cartao-grau" }, me.grade_level === 8 ? g.name : `${gradeLabel(me.grade_level)} · ${g.name}${me.grade_level ? ` · ${planeta}` : ""}`),
        me.subgrade && me.grade_level >= 1 && me.grade_level <= 7 && el("p", { class: "cartao-sub" }, `Subgrau ${me.grade_level}.${me.subgrade}`),
        me.nascimento_dia && me.nascimento_hora && el("p", { class: "cartao-sub" }, `Céu de nascimento: dia ${PLANETAS[me.nascimento_dia]?.artigo ?? "de"} ${PLANETAS[me.nascimento_dia]?.nome ?? ""}, hora ${PLANETAS[me.nascimento_hora]?.artigo ?? "de"} ${PLANETAS[me.nascimento_hora]?.nome ?? ""}`))),
    el("dl", { class: "cartao-rodape" },
      el("div", {}, el("dt", {}, "Membro desde"), el("dd", {}, formatDate(me.created_at))),
      el("div", {}, el("dt", {}, "No grau desde"), el("dd", {}, formatDate(me.grade_since))),
      el("div", { class: "cartao-sigilo" }, el("dt", {}, "Sigilo"), el("dd", {}, sigiloDesde()
        ? `Sigilo ativo desde ${formatDate(sigiloDesde())}` : praticaLiberada(me) ? "Sigilo ativo" : "Sigilo desativado")),
      me.founder && el("div", {}, el("dt", {}, "Título"), el("dd", {}, "Fundador do Primeiro Selo")),
      me.subscription?.status === "ativo" && el("div", { class: "cartao-assinante" }, el("dt", {}, "Assinatura"), el("dd", { class: "selo-assinante" }, "✦ Assinante")),
      badges.some((b) => b.code === "tres_luas") && el("div", { class: "cartao-insignia" }, el("dt", {}, "Insígnia"), el("dd", {}, "✶ Três luas"))));

  return el("div", { class: "cartao-area" },
    cartao,
    el("div", { class: "cartao-lado" },
      foto,
      el("div", { class: "cartao-botoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: baixarCartao }, icon("arquivo", "16"), "Baixar cartão (PNG)")),
      me.nickname && el("p", { class: "apelido" }, `Prefere ser chamado(a) de ${me.nickname}`)),
    el("dl", { class: "fatos" },
      fact("Luas no grau", String(me.moons_in_grade ?? 0)),
      fact("Padrinho/madrinha", rel?.padrinho ? (rel.padrinho.nickname || rel.padrinho.name) : "—"),
      fact("Irmão de selo", rel?.dupla?.membros?.length ? rel.dupla.membros.map((x) => x.nickname || x.name).join(" e ") : "—"),
      fact("Núcleo", me.nucleus || "—"),
      g.office && fact("Ofício do grau", g.office),
      me.is_staff && fact("Equipe", me.staff_area || "sim")));
}

/** Data do rito de entrada no Grau I (primeira subida para o grau 1), se houver. */
function sigiloDesde() {
  if (me.grade_level < 1) return null;
  return [...(me.history ?? [])].filter((h) => h.to >= 1).sort((a, b) => a.at.localeCompare(b.at))[0]?.at ?? null;
}

function fact(label, value) {
  return el("div", { class: "fato" }, el("dt", {}, label), el("dd", {}, value));
}

/** Desenha o cartão num canvas (1200 × 720) e baixa como PNG. */
async function baixarCartao(e) {
  const botao = e.currentTarget;
  botao.disabled = true;
  try {
    await document.fonts?.ready;
    const W = 1200, H = 720;
    const c = el("canvas", { width: W, height: H });
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#141626"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#C9A45A"; ctx.lineWidth = 2; ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.lineWidth = 1; ctx.globalAlpha = .5; ctx.strokeRect(40, 40, W - 80, H - 80); ctx.globalAlpha = 1;
    // selo: o SVG do <agora-selo>, com o símbolo do planeta embutido
    const img = await seloImagem(me.grade_level);
    if (img) ctx.drawImage(img, 92, 200, 300, 300);
    const serif = "'Cormorant Garamond', Garamond, serif";
    const sans = "Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(237,231,217,.7)"; ctx.font = `500 22px ${sans}`;
    ctx.fillText("ÁGORA · ESCOLA LIVRE", 92, 120);
    ctx.textAlign = "right"; ctx.fillText(`Nº ${String(me.member_number ?? 0).padStart(4, "0")}`, W - 92, 120); ctx.textAlign = "left";
    ctx.fillStyle = "#EDE7D9"; ctx.font = `500 64px ${serif}`;
    quebrar(ctx, me.name || "Membro da Ágora", 440, 300, W - 440 - 92, 70);
    const g = grade(me.grade_level);
    ctx.fillStyle = "#C9A45A"; ctx.font = `500 34px ${serif}`;
    ctx.fillText(me.grade_level === 8 ? g.name : `${gradeLabel(me.grade_level)} · ${g.name}${me.grade_level ? ` · ${GRAUS[me.grade_level].planeta}` : ""}`, 440, 440);
    ctx.fillStyle = "rgba(237,231,217,.7)"; ctx.font = `500 20px ${sans}`;
    ctx.fillText("MEMBRO DESDE", 92, 600); ctx.fillText("NO GRAU DESDE", 440, 600);
    ctx.fillStyle = "#EDE7D9"; ctx.font = `500 34px ${serif}`;
    ctx.fillText(formatDate(me.created_at), 92, 642); ctx.fillText(formatDate(me.grade_since), 440, 642);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: `cartao-agora-${String(me.member_number ?? "").padStart(4, "0")}.png`, hidden: true });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    toast("Cartão baixado.");
  } catch {
    toast("Não foi possível gerar o cartão agora.", "erro");
  } finally {
    botao.disabled = false;
  }
}

function quebrar(ctx, texto, x, y, largura, linha) {
  const palavras = texto.split(/\s+/);
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width > largura && atual) { ctx.fillText(atual, x, y); y += linha; atual = p; } else atual = teste;
  }
  ctx.fillText(atual, x, y);
}

/** Imagem do selo: o SVG da página com o símbolo do planeta copiado do sprite. */
async function seloImagem(nivel) {
  const vivo = document.querySelector(`agora-selo[nivel="${nivel}"] svg`);
  if (!vivo) return null;
  const svg = vivo.cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", "600"); svg.setAttribute("height", "600");
  const use = svg.querySelector("use");
  if (use) {
    const sprite = new DOMParser().parseFromString(await (await fetch("icons.svg")).text(), "image/svg+xml");
    const sym = sprite.getElementById(use.getAttribute("href").split("#")[1]);
    if (sym) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      for (const k of ["x", "y", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]) g.setAttribute(k, use.getAttribute(k));
      g.setAttribute("viewBox", sym.getAttribute("viewBox") ?? "0 0 24 24");
      g.innerHTML = sym.innerHTML;
      use.replaceWith(g);
    }
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

document.getElementById("arquivo-foto").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return alert("Use uma foto em JPG, PNG ou WebP.");
  try {
    const blob = await squareJpeg(file, 512);
    const path = `${uid}/avatar-${Date.now()}.jpg`;
    const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const old = me.avatar_path;
    const { error } = await sb.from("profiles").update({ avatar_path: path }).eq("id", uid);
    if (error) throw error;
    if (old) sb.storage.from("avatars").remove([old]);
    me.avatar_path = path;
    render();
    toast("Foto atualizada.");
  } catch (err) {
    alert(`Não foi possível trocar a foto: ${authMessage(err)}`);
  }
});

/** Corta a foto no centro em quadrado e reduz para size×size, em JPEG. */
async function squareJpeg(file, size) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Foto inválida.")), "image/jpeg", 0.85));
}

// ---------- Requisitos para o próximo grau ----------

/**
 * Uma linha sobre o próximo grau. A lista dos requisitos mora no Início ("Caminho até o selo"),
 * junto do que fazer para cumpri-los; aqui fica só o resumo e o caminho até lá.
 */
function renderProximoGrau() {
  if (!reqs?.next) return el("p", { class: "secundario proximo-grau" }, "Você chegou à Oitava, o fim da escada.");
  const n = reqs.next;
  const itens = reqs.items ?? []; // mesma conta do Início
  const feitos = itens.filter((i) => i.done).length;
  return el("p", { class: "proximo-grau" },
    el("span", {}, `Rumo ao ${n.level === 8 ? n.name : `${gradeLabel(n.level)} · ${n.name}`}: `,
      el("strong", {}, reqs.ready ? "tudo pronto" : `${feitos} de ${itens.length} requisitos`),
      reqs.next_date ? `, selo em ${formatDate(reqs.next_date)}.` : "."),
    " ", el("a", { class: "link link-ouro", href: "portal.html#requisitos" }, "Ver o que falta", icon("seta", "16")));
}

// ---------- Minhas monografias ----------

function renderMonographs() {
  const list = monos.length
    ? el("ul", { class: "itens" }, monos.map((m) => el("li", { class: "item" },
      el("div", { class: "linha-mono" },
        el("p", { class: "item-titulo" }, m.title || "Sem título"),
        el("span", { class: `status ${m.status}` }, STATUS[m.status])),
      el("p", { class: "item-det" }, [
        gradeLabel(m.grade_level),
        `${words(m.body)} palavras`,
        m.submitted_at ? `enviada em ${dateTimeBR(m.submitted_at)}` : `editada em ${dateTimeBR(m.updated_at)}`,
      ].join(" · ")),
      m.feedback && el("div", { class: "devolutiva" }, m.feedback),
      el("div", { class: "item-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => openEditor(m) },
          ["rascunho", "ainda_nao"].includes(m.status) ? "Continuar" : "Ver"),
        m.file_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "monografias", m.file_path) }, "Arquivo")))))
    : vazio({ nivel: Math.max(1, me.grade_level), texto: me.grade_level === 0
      ? "A monografia começa no Grau I: uma por grau, até o VII."
      : "A monografia do grau ainda não começou. O rascunho fica só com você.",
      acao: me.grade_level > 0 && hasMono(me.grade_level) ? { label: "Começar o rascunho", onclick: () => openEditor(null) } : { href: "portal.html", label: "Voltar ao portal" } });

  const g = grade(me.grade_level);
  const falta = hasMono(me.grade_level) && !monos.some((m) => m.grade_level === me.grade_level);
  return section("monografias", "Minhas monografias",
    el("p", { class: "ajuda" }, "Uma monografia por grau, do I ao VII: é a prova do selo. Ela abre no subgrau 3 e vai até 14 dias antes do selo. Dois leitores sorteados respondem quatro perguntas com sim ou não; quatro “sim” passam, e qualquer “não” volta como “ainda não”, com um comentário dizendo o que falta. O diário é privado e não é avaliado."),
    hasMono(me.grade_level) && g.monograph_theme && el("p", { class: "nota" },
      `Tema do ${gradeLabel(me.grade_level)}: ${g.monograph_theme} ${milhar(g.monograph_min_words)} a ${milhar(g.monograph_max_words)} palavras.`),
    list,
    falta && el("div", { class: "acoes-form acoes-fim" },
      el("button", { type: "button", class: "btn btn-pequeno", onclick: () => openEditor(null) }, `Começar a monografia do ${gradeLabel(me.grade_level)}`)));
}

/** Abre a monografia do grau atual (ou começa uma) — usado pelo botão do portal. */
function openCurrentMonograph() {
  if (!hasMono(me.grade_level)) return;
  openEditor(monos.find((m) => m.grade_level === me.grade_level) ?? null);
}

/** Painel recolhível do editor: as anotações que a pessoa fez nas leituras do grau, por leitura. */
function painelAnotacoes(level) {
  const corpo = el("div", { class: "anotacoes-corpo" }, esqueleto("texto"));
  const leituras = el("div", { class: "analises" });
  Promise.all([sb.rpc("grade_content", { p_level: level }), sb.from("reading_notes").select("reading_id, body, updated_at")])
    .then(([gc, ns]) => {
      const notas = new Map((ns.data ?? []).filter((n) => n.body?.trim()).map((n) => [n.reading_id, n]));
      const rs = (gc.data?.readings ?? []).filter((r) => notas.has(r.id));
      corpo.replaceChildren(rs.length
        ? el("ul", { class: "anotacoes-lista" }, rs.map((r) => el("li", {},
          el("p", { class: "anotacao-leitura" }, el("strong", {}, r.author), ` · ${r.title}${r.excerpt ? ` (${r.excerpt})` : ""}`),
          el("p", { class: "anotacao-texto" }, notas.get(r.id).body))))
        : el("p", { class: "ajuda" }, "Você ainda não anotou nenhuma leitura deste grau. As anotações ficam em “Minhas anotações”, embaixo de cada leitura no portal."));
      for (const a of analyses.filter((x) => x.kind === "anotacoes").slice(0, 1)) leituras.append(renderAnalise(a));
    })
    .catch(() => corpo.replaceChildren(el("p", { class: "erro" }, "Não foi possível carregar as anotações.")));
  return el("details", { class: "anotacoes-grau" },
    el("summary", {}, "Minhas anotações do grau", icon("abrir", "16")),
    corpo,
    el("div", { class: "item-acoes" },
      botaoIA({ label: "Analisar as anotações", me, payload: { kind: "anotacoes" }, onResult: (a) => { leituras.prepend(renderAnalise(a)); analyses.unshift(a); } })),
    leituras);
}

const PARTES = ["A pergunta do grau", "Diálogo com as leituras", "A prática", "Fonte e interpretação"];

/** Palavras de cada uma das 4 partes (pelos títulos "## …" do modelo). */
function palavrasPorParte(texto) {
  const partes = [0, 0, 0, 0];
  let i = -1;
  for (const linha of texto.split("\n")) {
    if (/^\s*#/.test(linha)) { i = Math.min(3, i + 1); continue; }
    if (i >= 0) partes[i] += (linha.trim().match(/\S+/g) ?? []).length;
  }
  return partes;
}

/** "agora", "há 10 s", "há 3 min" */
function haQuanto(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 5) return "agora";
  if (s < 60) return `há ${s} s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const dias = Math.round(s / 86400);
  return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

/**
 * Editor em tela cheia: coluna de 66ch, contador com a faixa do grau, as 4 partes como guia
 * e salvamento automático do rascunho ("salvo há 10 s").
 */
function openEditor(m) {
  const editable = !m || ["rascunho", "ainda_nao"].includes(m.status);
  const dlg = el("dialog", { class: "editor-tela", "aria-labelledby": "editor-titulo" });
  const erro = el("p", { role: "alert", hidden: true });
  let atual = m; // a linha salva (nasce no primeiro salvamento automático)
  let filePath = m?.file_path ?? null;
  let salvoEm = m ? new Date(m.updated_at).getTime() : null;
  let sujo = false;
  let salvando = null;

  // Graus com monografia ainda não começada (o atual primeiro); uma já existente fica no seu grau.
  const livres = Array.from({ length: me.grade_level + 1 }, (_, l) => me.grade_level - l)
    .filter((l) => hasMono(l) && !monos.some((x) => x.grade_level === l));
  const gradeSel = el("select", { id: "m-grau", disabled: !!m || !editable },
    (m ? [m.grade_level] : livres).map((l) => el("option", { value: l, selected: (m?.grade_level ?? me.grade_level) === l }, fullGrade(l))));
  const title = el("input", { id: "m-titulo", type: "text", maxlength: "200", value: m?.title ?? "", disabled: !editable, placeholder: "Título da monografia" });
  const body = el("textarea", { id: "m-texto", maxlength: "100000", disabled: !editable, spellcheck: "true" });
  body.value = m?.body || (editable ? MODELO : "");

  const tema = el("p", { class: "editor-tema" });
  const faixa = el("span", { class: "faixa-trilho" }, el("span", { class: "faixa-zona" }), el("span", { class: "faixa-agulha" }));
  const contador = el("p", { class: "contador", "aria-live": "polite" });
  const guia = el("ol", { class: "editor-guia" }, PARTES.map((p) => el("li", {}, el("span", { class: "guia-marca", "aria-hidden": "true" }), el("span", {}, p), el("span", { class: "guia-n" }))));
  const estado = el("p", { class: "editor-salvo", "aria-live": "polite" }, editable ? (salvoEm ? `Salvo ${haQuanto(salvoEm)}` : "Rascunho ainda não salvo") : STATUS[m.status]);

  const update = () => {
    const g = grade(Number(gradeSel.value));
    const n = words(body.value);
    const [min, max] = [g.monograph_min_words, g.monograph_max_words];
    tema.replaceChildren(g.monograph_theme ? [el("span", { class: "rotulo" }, "Tema"), " ", g.monograph_theme] : "");
    if (min) {
      const topo = max * 1.25;
      faixa.firstChild.style.cssText = `left:${(min / topo) * 100}%;width:${((max - min) / topo) * 100}%`;
      faixa.lastChild.style.left = `${Math.min(100, (n / topo) * 100)}%`;
      faixa.hidden = false;
    } else faixa.hidden = true;
    contador.textContent = `${milhar(n)} palavras${min ? ` · faixa do grau ${milhar(min)}–${milhar(max)}${n < min ? ` · faltam ${milhar(min - n)}` : n > max ? ` · ${milhar(n - max)} além` : ""}` : ""}`;
    contador.className = `contador${min && (n < min || n > max) ? " fora" : ""}`;
    const pp = palavrasPorParte(body.value);
    [...guia.children].forEach((li, i) => {
      li.classList.toggle("feita", pp[i] >= 40);
      li.querySelector(".guia-n").textContent = pp[i] ? `${pp[i]}` : "";
    });
  };

  async function gravar(status) {
    const file = fileInput.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) throw new Error("O arquivo passa de 10 MB.");
      const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      const path = `${uid}/${Date.now()}-${safe}`;
      const up = await sb.storage.from("monografias").upload(path, file, { contentType: file.type || undefined });
      if (up.error) throw up.error;
      filePath = path;
      fileInput.value = "";
    }
    const row = { title: title.value.trim(), body: body.value, file_path: filePath, status };
    if (atual) {
      const res = await sb.from("member_monographs").update(row).eq("id", atual.id);
      if (res.error) throw res.error;
    } else {
      const res = await sb.from("member_monographs").insert({ ...row, profile_id: uid, grade_level: Number(gradeSel.value) }).select().single();
      if (res.error) throw res.error;
      atual = res.data;
    }
    salvoEm = Date.now();
    sujo = false;
  }

  /** Salvamento automático: 2 s depois da última tecla, só do rascunho. */
  let timer;
  const agendar = () => {
    if (!editable) return;
    sujo = true;
    estado.textContent = "Alterações não salvas";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (salvando) await salvando;
      salvando = gravar("rascunho").then(() => { estado.textContent = `Salvo ${haQuanto(salvoEm)}`; },
        (err) => { estado.textContent = `Não salvou: ${authMessage(err)}`; }).finally(() => { salvando = null; });
    }, 2000);
  };
  const relogio = setInterval(() => { if (editable && salvoEm && !sujo && !salvando) estado.textContent = `Salvo ${haQuanto(salvoEm)}`; }, 5000);

  body.addEventListener("input", () => { update(); agendar(); });
  title.addEventListener("input", agendar);
  gradeSel.addEventListener("change", update);
  update();

  const fileInfo = el("span", { class: "ajuda" });
  const showFile = () => fileInfo.replaceChildren(filePath
    ? el("span", {}, "Arquivo anexado. ", editable && el("button", { type: "button", class: "link", onclick: () => { filePath = null; showFile(); agendar(); } }, "remover"))
    : "Nenhum arquivo anexado.");
  showFile();
  const fileInput = el("input", { type: "file", id: "m-arquivo", accept: ".pdf,.docx,.odt,application/pdf", disabled: !editable, onchange: agendar });

  async function fechar() {
    clearTimeout(timer);
    if (editable && sujo) { try { await gravar("rascunho"); } catch { /* fica o último salvo */ } }
    dlg.close();
  }

  async function enviar() {
    erro.hidden = true;
    if (!confirm("Enviar para leitura? Depois de enviada, a monografia não pode mais ser alterada.")) return;
    clearTimeout(timer);
    try {
      if (salvando) await salvando;
      await gravar("enviada");
      dlg.close();
      toast("Monografia enviada. Dois leitores serão sorteados.");
    } catch (err) {
      feedback(erro, authMessage(err));
    }
  }

  const acoes = el("div", { class: "editor-acoes" }, erro,
    atual && m?.status === "rascunho" && el("button", {
      type: "button", class: "link apagar", onclick: async () => {
        if (!confirm("Apagar este rascunho? Não dá para desfazer.")) return;
        clearTimeout(timer);
        const { error } = await sb.from("member_monographs").delete().eq("id", atual.id);
        if (error) return feedback(erro, authMessage(error));
        if (atual.file_path) sb.storage.from("monografias").remove([atual.file_path]);
        sujo = false;
        dlg.close();
      },
    }, "Apagar rascunho"),
    el("button", { type: "button", class: "btn btn-linha", onclick: fechar }, editable ? "Fechar" : "Voltar"),
    editable && el("button", { type: "button", class: "btn", onclick: enviar }, "Enviar para leitura"));

  dlg.append(el("form", { method: "dialog", class: "editor-folha", onsubmit: (e) => e.preventDefault() },
    el("header", { class: "editor-barra" },
      el("div", {}, el("p", { class: "rotulo" }, "Monografia do grau"), el("h2", { id: "editor-titulo" }, m?.title || fullGrade(Number(gradeSel.value)))),
      estado,
      el("button", { type: "button", class: "link", "aria-label": "Fechar o editor", onclick: fechar }, icon("fechar"))),
    el("div", { class: "editor-corpo" },
      el("aside", { class: "editor-lado" },
        el("div", {}, el("label", { for: "m-grau" }, "Grau"), gradeSel),
        tema,
        el("div", {}, el("p", { class: "rotulo" }, "As quatro partes"), guia,
          editable && el("p", { class: "ajuda" }, "Os títulos ficam no texto como guia e não contam como palavras.")),
        el("div", {}, el("p", { class: "rotulo" }, "Tamanho"), faixa, contador),
        el("div", {}, el("label", { for: "m-arquivo" }, "Arquivo (opcional: PDF, DOCX ou ODT, até 10 MB)"), fileInfo, editable && el("div", { class: "campo-arquivo" }, fileInput)),
        painelAnotacoes(Number(gradeSel.value))),
      el("div", { class: "editor-coluna" },
        m && m.status !== "rascunho" && el("p", {}, el("span", { class: `status ${m.status}` }, STATUS[m.status])),
        m?.feedback && el("div", { class: "devolutiva" }, m.feedback),
        el("label", { for: "m-titulo", class: "sr-only" }, "Título"), title,
        el("label", { for: "m-texto", class: "sr-only" }, "Texto"), body)),
    acoes));
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  dlg.addEventListener("close", async () => { clearInterval(relogio); dlg.remove(); await refresh(); });
  document.body.append(dlg);
  dlg.showModal();
  (editable ? (title.value ? body : title) : body).focus();
}

async function refresh() {
  await load();
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}

// ---------- Cadernos da Ágora (os textos que a Ágora escreve) ----------

function renderAgoraTexts() {
  const box = el("div", {}, esqueleto("texto"));
  Promise.all(Array.from({ length: (me.is_staff ? 8 : me.grade_level) + 1 }, (_, l) => sb.rpc("grade_content", { p_level: l })))
    .then((results) => {
      const groups = results.map((r, l) => ({ level: l, texts: r.data?.texts ?? [] })).filter((g) => g.texts.length).reverse();
      if (!groups.length) return box.replaceChildren(el("p", { class: "secundario" }, "Os Cadernos aparecem aqui à medida que forem publicados."));
      box.replaceChildren(...groups.map((g) => el("div", { class: "grupo-grau" },
        el("h3", { class: "rotulo" }, fullGrade(g.level)),
        el("ul", { class: "itens" }, g.texts.map((t) => el("li", { class: `item${t.locked ? " bloqueado" : ""}` },
          el("p", { class: "item-titulo" }, textLabel(t)),
          t.summary && el("p", { class: "item-det" }, t.summary),
          t.locked === "subgrau" && el("p", { class: "cadeado" }, icon("cadeado", "16"), `abre no subgrau ${g.level}.${t.subgrade_position}`),
          t.locked === "assinatura" && el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref() }, "disponível com a assinatura")),
          !t.locked && (t.has_body || t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
            t.has_body && el("a", { class: "btn btn-pequeno", href: `caderno.html?id=${t.id}` }, "Ler o caderno"),
            t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "pdf" }).then(() => {}, () => {}); } }, "Ler PDF"),
            t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "audio" }).then(() => {}, () => {}); } }, "Ouvir áudio"))))))));
    })
    .catch((err) => box.replaceChildren(el("p", { class: "erro" }, authMessage(err))));
  return section("textos", "Cadernos",
    el("p", { class: "ajuda" }, "Os textos que a Ágora escreve para você: o Caderno de Instrução e os três Cadernos de cada grau que você já percorreu."), box);
}

// ---------- Convites: padrinho, afilhados e código ----------

/**
 * Companheiros e conquistas: as conquistas do estudo do tarô, quem caminha com você (com os pedidos
 * recebidos e enviados e os bloqueios) e duas escolhas: abrir o perfil aos membros e receber os avisos
 * sociais no celular. A lista carrega depois do resto da página.
 */
/** Conquistas do estudo do tarô (o caminho feito nas lâminas). Os companheiros moram na Conversa. */
function renderConquistas() {
  const conquistas = el("ul", { class: "taro-conquistas" });
  const tem = new Set(badges.map((b) => b.code));

  const desenharConquistas = (estudadas = 0, notas = 0) => conquistas.replaceChildren(...Object.entries(CONQUISTAS_TARO).map(([code, c]) => {
    const ganha = tem.has(code);
    const feito = Math.min(c.meta, c.conta === "notas" ? notas : estudadas);
    return el("li", { class: `taro-conquista${ganha ? " ganha" : ""}`, title: c.desc },
      el("span", { class: "taro-conquista-marca", "aria-hidden": "true" }, ganha ? "✶" : "✧"),
      el("span", {}, el("strong", {}, c.nome), el("span", { class: "ajuda" }, ganha ? "conquistada" : `${feito} de ${c.meta}`)),
      ganha && el("a", { class: "link", href: `conversa.html?anexo=insignia:${code}` }, "Compartilhar"));
  }));
  desenharConquistas();
  sb.rpc("tarot_lista").then(({ data }) => {
    const aulas = data?.aulas ?? [];
    desenharConquistas(aulas.filter((a) => a.estudada).length, aulas.filter((a) => a.tem_nota).length);
  }, () => {});

  return section("conquistas", "Conquistas do tarô",
    el("p", { class: "secundario prosa" }, "O caminho feito no estudo das lâminas. Compartilhe as conquistas com o grau, se quiser."),
    conquistas,
    el("p", {}, el("a", { class: "link link-ouro", href: "magia.html#taro" }, "Ir às lâminas", icon("seta", "16"))),
    el("p", { class: "ajuda" }, "Seus companheiros e os pedidos de companhia ficam na ",
      el("a", { class: "link", href: "conversa.html" }, "Conversa"), "."));
}

/**
 * Conta → O que os outros veem: perfil aberto, avisos sociais e quem você bloqueou.
 * (Antes ficava no meio de "Companheiros e conquistas", na vista Você.)
 */
function renderVisibilidade() {
  const bloqueadosArea = el("div", { class: "companheiros-area" });
  const linhaPessoa = (p, ...extra) => el("li", { class: "pessoa-linha" },
    el("a", { href: pessoaHref(p.id), class: "pessoa-linha-nome" }, avatar(p, "s"),
      el("span", {}, el("strong", {}, p.nome), el("span", { class: "ajuda" }, ` · ${gradeLabel(p.grau)}`))), ...extra);

  async function carregar() {
    const { data, error } = await sb.rpc("companheiros_lista");
    if (error) return bloqueadosArea.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    const bloqueados = data?.bloqueados ?? [];
    bloqueadosArea.replaceChildren(...filhos(
      bloqueados.length > 0 && el("details", {}, el("summary", { class: "link" }, `Pessoas bloqueadas (${bloqueados.length})`),
        el("ul", { class: "pessoas-lista" }, bloqueados.map((p) => linhaPessoa(p, el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          const { error: e2 } = await sb.rpc("bloquear", { p_outro: p.id, p_bloquear: false });
          if (e2) return toast(authMessage(e2), "erro");
          carregar();
        } }, "Desbloquear")))))));
  }
  carregar();

  const escolha = (campo, rotulo, ajuda, msgs) => el("label", { class: "check" },
    el("input", { type: "checkbox", checked: Boolean(me[campo]), onchange: async (e) => {
      const alvo = e.currentTarget;
      const { error } = await sb.from("profiles").update({ [campo]: alvo.checked }).eq("id", uid);
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me[campo] = alvo.checked;
      toast(alvo.checked ? msgs[0] : msgs[1]);
    } }),
    el("span", {}, rotulo, el("span", { class: "ajuda bloco-ajuda" }, ajuda)));

  return section("visibilidade", "O que os outros veem",
    escolha("perfil_aberto", "Abrir meu perfil aos membros",
      " Foto, bio e cidade aparecem para quem abrir o seu perfil. Fechado, só companheiros veem a foto.",
      ["Perfil aberto aos membros.", "Perfil reservado."]),
    escolha("avisos_sociais", "Avisar no celular sobre curtidas, comentários, pedidos e mensagens",
      " Vale para os aparelhos com notificação ligada (em Meus dados, logo abaixo). A lista de atividade, na Conversa, aparece sempre.",
      ["Os avisos vão chegar no celular.", "Os avisos ficam só na lista de atividade."]),
    bloqueadosArea,
    el("p", {}, el("a", { class: "link", href: pessoaHref(uid) }, "Ver meu perfil como os outros veem", icon("seta", "16"))));
}

function renderInvites() {
  const parts = [];

  // Quem já tem padrinho vê quem é; quem não tem pode usar um código.
  if (rel?.padrinho) {
    parts.push(el("div", { class: "vinculo" }, avatar(rel.padrinho, "m"),
      el("div", {}, el("p", { class: "rotulo" }, "Padrinho ou madrinha"),
        el("p", { class: "vinculo-nome" }, rel.padrinho.nickname || rel.padrinho.name),
        el("p", { class: "ajuda" }, `Desde ${formatDate(rel.padrinho.since)}`))));
  } else {
    const input = el("input", { id: "codigo-convite", type: "text", maxlength: "20", placeholder: "AGORA-XXXXXX", autocapitalize: "characters", autocomplete: "off" });
    const msg = el("p", { hidden: true });
    parts.push(el("form", { class: "form-grade form-convite", onsubmit: async (e) => {
      e.preventDefault();
      if (!input.value.trim()) return feedback(msg, "Digite o código.");
      const { data, error } = await sb.rpc("redeem_invite", { p_code: input.value });
      if (error) return feedback(msg, authMessage(error));
      toast(`Pronto: ${data.name} agora é seu padrinho ou madrinha.`);
      await refresh();
    } },
    el("div", {}, el("label", { for: "codigo-convite" }, "Tenho um código de convite"), input,
      el("p", { class: "ajuda" }, "Sem código, a equipe indica um padrinho ou madrinha entre os voluntários.")),
    el("div", { class: "acoes-form" }, msg, el("button", { type: "submit", class: "btn btn-linha" }, "Usar código"))));
  }

  // Do Grau III em diante (ou equipe): convites, afilhados e a vontade de apadrinhar.
  if (me.grade_level >= 3 || me.is_staff) {
    const abertos = invites.filter((i) => i.status === "aberto").length;
    const msg = el("p", { hidden: true });
    parts.push(el("div", { class: "convites" },
      el("div", { class: "convites-topo" },
        el("p", { class: "rotulo" }, "Seus convites"),
        el("button", {
          type: "button", class: "btn btn-pequeno", disabled: abertos >= 3, onclick: async (e) => {
            const botao = e.currentTarget;
            botao.disabled = true;
            const { error } = await sb.rpc("create_invite");
            if (error) { botao.disabled = false; return feedback(msg, authMessage(error)); }
            toast("Convite gerado. Ele vale por 30 dias.");
            await refresh();
          },
        }, "Gerar convite")),
      el("p", { class: "ajuda" }, abertos >= 3
        ? "Você tem 3 convites abertos, o máximo. Quando um for usado ou vencer, dá para gerar outro."
        : "Cada convite vale para uma pessoa, por 30 dias. Quem assinar com ele vira seu afilhado ou afilhada."),
      msg,
      invites.length ? el("ul", { class: "lista-convites" }, invites.map(renderInvite)) : null));

    const vol = el("input", { type: "checkbox", checked: me.sponsor_volunteer, onchange: async (e) => {
      const { error } = await sb.from("profiles").update({ sponsor_volunteer: e.target.checked }).eq("id", uid);
      if (error) { e.target.checked = !e.target.checked; return toast(authMessage(error), "erro"); }
      me.sponsor_volunteer = e.target.checked;
      toast(e.target.checked ? "Você está na lista de voluntários para apadrinhar." : "Você saiu da lista de voluntários.");
    } });
    parts.push(el("label", { class: "check" }, vol, "Aceito apadrinhar quem entrar sem código (a equipe faz a indicação)."));

    const afilhados = rel?.afilhados ?? [];
    parts.push(el("div", {}, el("p", { class: "rotulo" }, "Seus afilhados"),
      afilhados.length
        ? el("ul", { class: "vinculos" }, afilhados.map((a) => el("li", { class: "vinculo" }, avatar(a, "s"),
          el("span", {}, a.nickname || a.name), el("span", { class: "ajuda" }, gradeLabel(a.grade_level)))))
        : el("p", { class: "ajuda" }, "Ninguém ainda. Compartilhe o link de convite.")));

    // Bolsa solidária: só o número de bolsas abertas (quem dos afilhados assina é dado de cada um).
    const bolsa = el("p", { class: "ajuda" }, "A cada três afilhados com a assinatura em dia, a Ágora abre uma bolsa integral em seu nome, para quem não pode pagar.");
    sb.rpc("minha_bolsa_padrinho").then(({ data }) => {
      const n = Number(data?.bolsas ?? 0);
      if (n) bolsa.append(n === 1 ? " Em seu nome, já abriu 1 bolsa." : ` Em seu nome, já abriram ${n} bolsas.`);
    });
    parts.push(el("div", {}, el("p", { class: "rotulo" }, "Bolsa solidária"), bolsa));
  }

  return section("convites", "Convites",
    el("p", { class: "ajuda intro-secao" }, "O padrinho é quem te convidou. Acompanha seus primeiros passos no Grau I, em três conversas. Não manda em você nem avalia seu trabalho."),
    el("div", { class: "pilha" }, parts));
}

const INVITE_STATUS = { aberto: "aberto", usado: "usado", vencido: "vencido" };

function renderInvite(i) {
  const link = new URL(`assinar.html?convite=${i.code}`, location.href).href;
  const texto = `Quero te convidar para a Ágora, uma escola livre de filosofia, religiões e esoterismo. Ao assinar, use o meu código de convite ${i.code}: ${link}`;
  const status = i.status === "usado"
    ? `usado por ${i.used_by_name ?? "alguém"}${i.used_at ? ` em ${formatDate(i.used_at)}` : ""}`
    : i.status === "vencido" ? `vencido em ${formatDate(i.expires_at)}` : `aberto até ${formatDate(i.expires_at)}`;
  return el("li", { class: `convite-item convite-${i.status}` },
    el("div", {},
      el("p", { class: "convite-codigo numero" }, i.code),
      el("p", { class: "ajuda" }, el("span", { class: `tag${i.status === "aberto" ? " tag-ouro" : ""}` }, INVITE_STATUS[i.status]), " ", status)),
    i.status === "aberto" && el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
        try { await navigator.clipboard.writeText(link); toast("Link do convite copiado."); } catch { prompt("Copie o link:", link); }
      } }, "Copiar link"),
      el("a", { class: "btn btn-linha btn-pequeno", href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" },
        icon("seta-fora", "16"), "Enviar no WhatsApp")));
}

// ---------- Dados pessoais ----------

function renderPersonal() {
  const field = (id, label, attrs = {}, cls = "") => el("div", { class: cls },
    el("label", { for: id }, label), el("input", { id, name: id, ...attrs }));
  const bio = el("textarea", { id: "bio", name: "bio", maxlength: "1000" });
  bio.value = me.bio ?? "";
  const msg = el("p", { hidden: true });

  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k) => (f.get(k) ?? "").toString().trim() || null;
    const name = (v("name") ?? "").replace(/\s+/g, " ");
    const whatsapp = (v("whatsapp") ?? "").replace(/\D/g, "") || null;
    const birth = v("birth_date");
    if (name.length < 2) return feedback(msg, "Informe seu nome.");
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) return feedback(msg, "WhatsApp com DDD, por exemplo (11) 98765-4321.");
    if (birth && (birth < "1900-01-01" || birth > new Date().toISOString().slice(0, 10))) return feedback(msg, "Data de nascimento inválida.");
    const row = {
      name, nickname: v("nickname"), whatsapp, birth_date: birth, city: v("city"), state: v("state"),
      country: v("country") ?? "Brasil", instagram: v("instagram")?.replace(/^@/, "") ?? null,
      discord: v("discord"), bio: v("bio"), nucleus: v("nucleus"),
      reviewer_volunteer: f.get("reviewer_volunteer") === "on",
      horario_fixo: v("horario_fixo") ?? "21:00",
    };
    const { error } = await sb.from("profiles").update(row).eq("id", uid);
    if (error) return feedback(msg, authMessage(error));
    Object.assign(me, row);
    feedback(msg, "Dados salvos.", true);
  } },
  field("name", "Nome completo", { type: "text", autocomplete: "name", maxlength: "120", value: me.name ?? "" }),
  field("nickname", "Como prefere ser chamado(a)", { type: "text", maxlength: "60", value: me.nickname ?? "" }),
  praticaLiberada(me) && el("div", {}, el("label", { for: "horario_fixo" }, "Horário fixo diário (Brasília)"),
    el("input", { id: "horario_fixo", name: "horario_fixo", type: "time", step: "300", value: (me.horario_fixo ?? "21:00").slice(0, 5) }),
    el("p", { class: "ajuda" }, "A sua hora de voltar todo dia. Perto dela, o portal mostra “Acender a vela”.")),
  field("email", "E-mail da conta", { type: "email", value: me.email ?? "", disabled: true }),
  field("whatsapp", "WhatsApp com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", value: me.whatsapp ?? "" }),
  field("birth_date", "Data de nascimento", { type: "date", value: me.birth_date ?? "" }),
  field("city", "Cidade", { type: "text", autocomplete: "address-level2", maxlength: "80", value: me.city ?? "" }),
  field("state", "Estado", { type: "text", autocomplete: "address-level1", maxlength: "40", value: me.state ?? "" }),
  field("country", "País", { type: "text", autocomplete: "country-name", maxlength: "60", value: me.country ?? "Brasil" }),
  field("instagram", "Instagram", { type: "text", maxlength: "60", placeholder: "@", value: me.instagram ?? "" }),
  field("discord", "Discord", { type: "text", maxlength: "60", value: me.discord ?? "" }),
  field("nucleus", "Núcleo local (cidade ou grupo presencial)", { type: "text", maxlength: "80", value: me.nucleus ?? "" }),
  el("div", { class: "toda" }, el("label", { for: "bio" }, "Sobre você (interesses, caminho, o que busca na Ágora)"), bio),
  me.grade_level >= 2 && el("label", { class: "check toda" },
    el("input", { type: "checkbox", name: "reviewer_volunteer", checked: me.reviewer_volunteer }),
    "Aceito ser sorteado(a) para ler provas de graus abaixo do meu (a leitura é anônima)."),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn", type: "submit" }, "Salvar dados")));

  return section("dados", "Dados pessoais",
    el("p", { class: "ajuda" }, "Usados só pela Ágora para organizar os encontros e falar com você. O e-mail da conta não muda por aqui; para trocar, fale com o staff."),
    form);
}

// ---------- Assinatura ----------

function renderSubscription() {
  const s = me.subscription;
  if (!s && me.is_staff) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa" }, "Você faz parte da equipe: tem acesso de assinante e vê o conteúdo de todos os graus, sem precisar assinar."));
  }
  if (!s) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa intro-secao" }, "Você ainda não assina. A assinatura dá acesso ao percurso completo, às aulas e aos PDFs das leituras."),
      el("a", { class: "btn btn-pequeno", href: assinarHref() }, "Assinar"));
  }
  return section("assinatura", "Assinatura",
    el("dl", { class: "fatos intro-secao" },
      fact("Situação", SUB_STATUS[s.status] ?? s.status),
      fact("Plano", { mensal: "Mensal", anual: "Anual", anual_livro: "Anual com o livro impresso", apoiador: "Apoiador" }[s.plan] ?? s.plan),
      fact("Pagamento", s.payment_method === "cartao" ? "Cartão" : s.payment_method === "bolsa" ? "Bolsa" : "Pix"),
      fact("Pago até", s.paid_until ? formatDate(s.paid_until) : "—")),
    s.status !== "ativo" && s.status !== "pausado" && el("a", { class: "btn btn-pequeno", href: assinarHref() }, "Voltar a assinar"),
    renderPausa(s),
    el("p", { class: "ajuda nota-fim" }, "Para trocar de plano, pedir bolsa ou cancelar, fale com o staff. Cancelar não apaga o seu progresso na escada."));
}

// ---------- Pausa da assinatura ----------
// Em vez de cancelar, a pessoa pode pausar a assinatura mensal por um ou dois meses, uma vez a cada
// doze meses. A Edge Function "pausar" adia a cobrança no Asaas e grava a pausa; o tempo pausado não
// conta para o grau. As regras ficam no banco (registrar_pausa); aqui só se mostra e se pede.
async function chamarPausa(acao, meses) {
  if (MOCK) {
    await new Promise((r) => setTimeout(r, 400));
    const s = me.subscription;
    const soma = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
    if (acao === "retomar") { Object.assign(s, { pausa_ate: null, pausa_inicio: null, status: "ativo" }); return { ok: true, volta: todayBR() }; }
    const inicio = s.paid_until && s.paid_until > todayBR() ? s.paid_until : todayBR();
    if (acao === "pausar") Object.assign(s, { pausa_inicio: inicio, pausa_ate: soma(inicio, meses), ultima_pausa: new Date().toISOString() });
    return { ok: true, inicio, ate: soma(inicio, meses) };
  }
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/pausar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ acao, meses }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !(acao === "consultar" && "ok" in data)) throw new Error(data.error || "Não foi possível mudar a assinatura agora.");
  return data;
}

function renderPausa(s) {
  const area = el("div", { class: "pausa", "aria-live": "polite" });
  const recarregar = async () => { await refresh(); document.querySelector("#assinatura")?.scrollIntoView(); };
  const retomar = (rotulo) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await chamarPausa("retomar"); toast("Pausa encerrada. A assinatura volta a valer."); await recarregar(); }
    catch (err) { e.currentTarget.disabled = false; toast(err.message, "erro"); }
  } }, rotulo);

  if (s.status === "pausado" && s.pausa_ate) {
    area.append(el("p", { class: "secundario" }, `Assinatura em pausa até ${formatDate(s.pausa_ate)}. Nesse dia a cobrança volta e o acesso também.`),
      retomar("Voltar agora"));
    return area;
  }
  if (s.status === "ativo" && s.pausa_ate) {
    area.append(el("p", { class: "secundario" }, `Pausa marcada: de ${formatDate(s.pausa_inicio)} a ${formatDate(s.pausa_ate)}. Até lá, tudo segue aberto.`),
      retomar("Desmarcar a pausa"));
    return area;
  }
  const podeTentar = s.status === "ativo" && ["mensal", "apoiador"].includes(s.plan) && s.payment_method !== "bolsa" && !s.pix_automatico;
  if (!podeTentar) return null;
  const meses = el("select", { id: "pausa-meses" }, el("option", { value: "1" }, "1 mês"), el("option", { value: "2" }, "2 meses"));
  const previa = el("p", { class: "ajuda" });
  const confirmar = el("button", { type: "button", class: "btn btn-pequeno", hidden: true, onclick: async () => {
    confirmar.disabled = true;
    try {
      const r = await chamarPausa("pausar", Number(meses.value));
      toast(`Pausa marcada até ${formatDate(r.ate)}.`);
      await recarregar();
    } catch (err) { confirmar.disabled = false; toast(err.message, "erro"); }
  } }, "Confirmar a pausa");
  const ver = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
    ver.disabled = true;
    try {
      const r = await chamarPausa("consultar", Number(meses.value));
      previa.textContent = r.ok
        ? `A pausa começaria em ${formatDate(r.inicio)}, quando acaba o que já está pago, e iria até ${formatDate(r.ate)}. Nesse período não há cobrança, o conteúdo de assinante fica fechado e o tempo não conta para o grau. O diário e o progresso ficam guardados.`
        : r.reason ?? "A pausa não está disponível para esta assinatura.";
      confirmar.hidden = !r.ok;
    } catch (err) { toast(err.message, "erro"); }
    ver.disabled = false;
  } }, "Ver como fica");
  meses.addEventListener("change", () => { confirmar.hidden = true; previa.textContent = ""; });
  area.append(el("details", { class: "pausa-detalhes" },
    el("summary", {}, "Precisa de um tempo? Pause em vez de cancelar"),
    el("p", { class: "secundario" }, "Uma vez a cada doze meses, a assinatura mensal pode parar por um ou dois meses, sem cobrança. Depois volta sozinha."),
    el("div", { class: "linha-campos" }, el("div", {}, el("label", { for: "pausa-meses" }, "Por quanto tempo"), meses)),
    el("div", { class: "item-acoes" }, ver, confirmar), previa));
  return area;
}

// ---------- Histórico ----------

/** Linha do tempo vertical, do mais recente ao mais antigo, com o selo de cada passo. */
function renderHistory() {
  const items = [
    { at: me.created_at, nivel: 0, text: "Entrada na Ágora", det: "Grau 0 · Ágora aberta" },
    ...me.history.map((h) => ({ at: h.at, nivel: h.to, text: `${h.to > (h.from ?? -1) ? "Subiu para o" : "Passou para o"} ${fullGrade(h.to)}`, det: GRAUS[h.to]?.planeta })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const proximo = reqs?.next;
  return section("historico", "Histórico",
    el("ol", { class: "linha-tempo" },
      proximo && el("li", { class: "linha-futuro" },
        selo(proximo.level, 44),
        el("div", {}, el("p", { class: "linha-texto" }, `Próximo: ${fullGrade(proximo.level)}`),
          el("p", { class: "ajuda" }, reqs.next_date ? `selo em ${formatDate(reqs.next_date)}` : "data do selo a definir"))),
      items.map((i) => el("li", {},
        selo(i.nivel, 44),
        el("div", {}, el("p", { class: "linha-texto" }, i.text), el("p", { class: "ajuda" },
          el("time", { datetime: i.at }, formatDate(i.at)), i.det ? ` · ${i.det}` : "",
          i.nivel >= 1 && i.nivel <= me.grade_level && [" · ", el("a", { class: "link link-ouro", href: `diploma.html?grau=${i.nivel}` }, "diploma")]))))));
}

// ---------- Meus dados (LGPD) ----------

function renderMyData() {
  const baixar = async (e) => {
    const botao = e.currentTarget;
    botao.disabled = true;
    try {
      const [notas, pres, enc, assid, ofi, flo, ses, ins, apar, selo, sortes, praticas, livro, circ, assin, social] = await Promise.all([
        sb.from("reading_notes").select("reading_id, body, updated_at"),
        sb.from("presencas").select("date, at, no_horario").order("date"),
        sb.from("meeting_presence").select("event_date, kind, created_at").order("event_date"),
        sb.rpc("my_assiduidade"),
        sb.from("daily_offices").select("*").order("date"),
        sb.from("florilegio").select("*").order("reading_date"),
        sb.from("practice_sessions").select("*").order("date"),
        sb.from("badges").select("*").order("earned_at"),
        sb.rpc("push_meus_aparelhos"),
        sb.rpc("minhas_respostas_selo"),
        sb.from("sortes").select("*").order("created_at"),
        sb.from("praticas_agendadas").select("*").order("quando"),
        sb.rpc("meu_livro_impresso"),
        sb.rpc("circulos_lista"),
        sb.rpc("meus_dados_assinatura"),
        sb.rpc("meus_dados_sociais"),
      ]);
      const dados = {
        exportado_em: new Date().toISOString(),
        perfil: Object.fromEntries(Object.entries(me).filter(([k]) => !["history", "subscription"].includes(k))),
        assinatura: me.subscription ?? null,
        historico_de_graus: me.history,
        monografias: monos.map(({ id, grade_level, title, body, status, feedback, submitted_at, created_at, updated_at }) =>
          ({ id, grade_level, title, body, status, feedback, submitted_at, created_at, updated_at })),
        diario: journal,
        analises_por_ia: analyses,
        anotacoes_nas_leituras: notas.data ?? [],
        presencas_diarias: pres.data ?? [],
        presencas_em_encontros: enc.data ?? [],
        assiduidade: assid.data ?? null,
        oficios_diarios: ofi.data ?? [],
        florilegio: flo.data ?? [],
        sessoes_de_pratica: ses.data ?? [],
        insignias: ins.data ?? [],
        convites: invites,
        aparelhos_com_notificacao: apar.data ?? [],
        notas_da_noite_do_selo: selo.data ?? [],
        sortes: sortes.data ?? [],
        praticas_marcadas: praticas.data ?? [],
        pedidos_do_livro_impresso: livro.data?.pedidos ?? [],
        circulos_de_leitura: (circ.data?.itens ?? []).filter((c) => c.dentro)
          .map(({ nome, leitura, proximo_em }) => ({ nome, leitura, proximo_em })),
        endereco_de_entrega: assin.data?.endereco_de_entrega ?? null,
        pausas_da_assinatura: assin.data?.pausas ?? [],
        ...(social.data ?? {}),
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
      const a = el("a", { href: url, download: `meus-dados-agora-${new Date().toISOString().slice(0, 10)}.json`, hidden: true });
      document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
      toast("Arquivo com os seus dados baixado.");
    } catch (err) {
      toast(authMessage(err), "erro");
    } finally {
      botao.disabled = false;
    }
  };

  const consent = el("label", { class: "check" },
    el("input", { type: "checkbox", checked: Boolean(me.ai_consent_at), onchange: async (e) => {
      const alvo = e.currentTarget;
      const { data, error } = await sb.rpc("set_ai_consent", { p_on: alvo.checked });
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me.ai_consent_at = data;
      toast(alvo.checked ? "Consentimento para a análise por IA registrado." : "Consentimento retirado. Nada mais é enviado para a IA.");
    } }),
    "Aceito que registros que eu escolher sejam lidos pela IA (só o texto, o grau e o subgrau; nunca nome ou contato).");

  const caixaLembrete = el("input", { type: "checkbox", checked: Boolean(me.lembrete_oficio), onchange: async (e) => {
    const alvo = e.currentTarget;
    const { error } = await sb.from("profiles").update({ lembrete_oficio: alvo.checked }).eq("id", uid);
    if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
    me.lembrete_oficio = alvo.checked;
    toast(alvo.checked ? "Lembrete ligado: no seu horário fixo, só nos dias em que o ofício não estiver feito." : "Lembrete desligado.");
  } });
  const lembrete = el("label", { class: "check" }, caixaLembrete,
    `Lembrete do ofício no meu horário fixo (${(me.horario_fixo ?? "21:00").slice(0, 5)}), só se o dia ainda não estiver completo.`);

  // Por onde o lembrete chega: notificação neste aparelho (quando o navegador permite) ou e-mail.
  const canal = el("div", { class: "lembrete-canal" });
  const desenharCanal = (inscrito) => {
    if (inscrito) {
      return canal.replaceChildren(
        el("p", { class: "ajuda" }, "Chega como notificação neste aparelho, e não por e-mail."),
        el("button", { type: "button", class: "link", onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            await desligarPush();
            toast("Notificação desligada neste aparelho. O lembrete volta a chegar por e-mail.");
            desenharCanal(false);
          } catch (err) {
            toast(authMessage(err), "erro");
            desenharCanal(true);
          }
        } }, "Voltar para o e-mail"));
    }
    const nota = pushBloqueado()
      ? "Chega por e-mail. As notificações estão bloqueadas para a Ágora neste navegador; para usar, libere nas configurações do site."
      : !pushDisponivel() && precisaTelaInicio()
        ? "Chega por e-mail. No iPhone, a notificação funciona com a Ágora na tela de início: toque em Compartilhar, depois em Adicionar à Tela de Início, abra a Ágora por lá e volte aqui."
        : "Chega por e-mail.";
    canal.replaceChildren(...[el("p", { class: "ajuda" }, nota),
      pushDisponivel() && !pushBloqueado() && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
        e.currentTarget.disabled = true;
        try {
          await ligarPush();
          if (!me.lembrete_oficio) {
            const { error } = await sb.from("profiles").update({ lembrete_oficio: true }).eq("id", uid);
            if (!error) { me.lembrete_oficio = true; caixaLembrete.checked = true; }
          }
          toast("Pronto: o lembrete chega como notificação neste aparelho, no seu horário fixo.");
          desenharCanal(true);
        } catch (err) {
          toast(authMessage(err), "erro");
          desenharCanal(false);
        }
      } }, "Receber como notificação neste aparelho")].filter(Boolean));
  };
  desenharCanal(false);
  sincronizarPush().then((insc) => { if (insc) desenharCanal(true); });

  const emailsEscola = el("label", { class: "check" },
    el("input", { type: "checkbox", checked: me.emails_escola !== false, onchange: async (e) => {
      const alvo = e.currentTarget;
      const { error } = await sb.from("profiles").update({ emails_escola: alvo.checked }).eq("id", uid);
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me.emails_escola = alvo.checked;
      toast(alvo.checked ? "Você vai receber as boas-vindas e os convites para voltar ao ofício." : "Pronto: só chegam os e-mails da sua assinatura e os lembretes que você ligar.");
    } }),
    "Receber os e-mails de boas-vindas e um convite quando o ofício ficar parado (avisos de pagamento chegam sempre).");

  return section("meus-dados", "Meus dados",
    el("p", { class: "secundario prosa intro-secao" }, "Baixe uma cópia do que a Ágora guarda sobre você: perfil, assinatura, histórico de graus, monografias, diário, leituras da IA, anotações nas leituras, presenças, ofícios diários, Florilégio, sessões de prática, insígnias, os aparelhos com notificação ligada e a sua pontuação de assiduidade com a decomposição, num arquivo JSON."),
    el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: baixar }, icon("arquivo", "16"), "Baixar meus dados"),
    praticaLiberada(me) && el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "Lembrete do ofício diário"), lembrete, canal),
    el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "E-mails da escola"), emailsEscola),
    el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "Análise por IA"), consent,
      el("p", { class: "ajuda" }, me.ai_consent_at ? `Consentimento dado em ${formatDate(me.ai_consent_at)}.` : "Sem consentimento, a IA nunca lê nada seu.")),
    el("div", { class: "excluir-conta" },
      el("p", { class: "rotulo" }, "Excluir a conta"),
      el("p", { class: "secundario" }, "Apaga a conta e tudo o que está ligado a ela: perfil, diário, leituras da IA, anotações, monografias, presenças e vínculos. Não dá para desfazer."),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno apagar", onclick: excluirConta }, "Excluir minha conta")),
    el("p", { class: "ajuda" }, "Leia a ", el("a", { href: "privacidade.html" }, "política de privacidade"), " e os ", el("a", { href: "termos.html" }, "termos de uso"), "."));
}

function excluirConta() {
  const campo = el("input", { id: "confirma-excluir", type: "text", autocomplete: "off", autocapitalize: "characters" });
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  const dlg = el("dialog", { "aria-labelledby": "t-excluir" },
    el("form", { method: "dialog", class: "dialogo", onsubmit: async (e) => {
      e.preventDefault();
      msg.hidden = true;
      if (campo.value.trim().toUpperCase() !== "EXCLUIR") { msg.textContent = "Digite EXCLUIR para confirmar."; msg.hidden = false; return; }
      // Arquivos do Storage (foto e anexos das monografias) saem antes da conta.
      const arquivos = monos.map((m) => m.file_path).filter(Boolean);
      if (me.avatar_path) await sb.storage.from("avatars").remove([me.avatar_path]).catch(() => {});
      if (arquivos.length) await sb.storage.from("monografias").remove(arquivos).catch(() => {});
      try {
        const { data: fotos } = await sb.storage.from("mural").list(uid, { limit: 1000 });
        if (fotos?.length) await sb.storage.from("mural").remove(fotos.map((f) => `${uid}/${f.name}`));
      } catch { /* sem fotos no mural */ }
      const { error } = await sb.rpc("delete_my_account", { p_confirm: campo.value });
      if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
      dlg.close();
      await sb.auth.signOut({ scope: "local" }).catch(() => {});
      location.replace("index.html");
    } },
    el("h2", { id: "t-excluir" }, "Excluir a conta"),
    el("p", {}, "Tudo será apagado de vez: perfil, diário, leituras da IA, anotações, monografias, presenças e vínculos. Se tiver assinatura paga ativa, peça antes o cancelamento à equipe."),
    el("p", { class: "secundario" }, "Se quiser guardar uma cópia, use “Baixar meus dados” antes."),
    el("label", { for: "confirma-excluir" }, "Digite EXCLUIR para confirmar"), campo, msg,
    el("div", { class: "dialogo-acoes" },
      el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
      el("button", { type: "submit", class: "btn apagar-btn" }, "Excluir de vez"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  campo.focus();
}

// ---------- Segurança ----------

function renderSecurity() {
  const msg = el("p", { hidden: true });
  // Conta criada pela equipe com senha provisória: o aviso some quando a senha é trocada.
  const aviso = session.user.user_metadata?.trocar_senha
    ? el("p", { class: "boas-vindas aviso-senha", role: "status" }, "Você ainda está com a senha provisória que a equipe criou. Escolha uma senha só sua.")
    : null;
  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const a = f.get("nova"), b = f.get("confirma");
    if (String(a).length < 8) return feedback(msg, "A senha precisa ter pelo menos 8 caracteres.");
    if (a !== b) return feedback(msg, "As duas senhas não são iguais.");
    const { error } = await sb.auth.updateUser({ password: String(a), data: { trocar_senha: false, primeiro_acesso: false, criar_senha: false } });
    if (error) return feedback(msg, authMessage(error));
    form.reset();
    aviso?.remove();
    feedback(msg, "Senha trocada.", true);
  } },
  el("div", {}, el("label", { for: "nova" }, "Senha nova"), el("input", { id: "nova", name: "nova", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", {}, el("label", { for: "confirma" }, "Repita a senha nova"), el("input", { id: "confirma", name: "confirma", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn btn-linha", type: "submit" }, "Trocar senha")));

  return section("seguranca", "Segurança",
    aviso, form,
    el("div", { class: "acoes-form acoes-inicio" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => sb.auth.signOut({ scope: "global" }) }, "Sair de todos os aparelhos")),
    el("p", { class: "ajuda nota-fim" }, "Seus dados e a exclusão da conta ficam em “Meus dados”, logo abaixo."));
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  await load();
  render();
  if (location.hash && !modoDiario) irPara(decodeURIComponent(location.hash.slice(1)));
  // Botão "Abrir o rascunho" do portal: perfil.html?monografia=abrir#monografias
  if (new URLSearchParams(location.search).get("monografia") === "abrir") {
    history.replaceState(null, "", `perfil.html${location.hash}`);
    openCurrentMonograph();
  }
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
