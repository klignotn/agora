// @ts-check
// Cliente do Supabase para as páginas do membro, e utilidades de tela.
// Com ?mock=1 o cliente é trocado por dados de exemplo (scripts/mock.js), para testar sem login.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { el, GRAVURAS, gravura, icon, MOCK, toast } from "./ui.js";

export { el, GRAVURAS, gravura, icon, toast };

/** @type {Partial<AgoraConfig>} */
const cfg = window.AGORA_CONFIG ?? {};
/** @type {any} O cliente vem da CDN, sem tipos; com ?mock=1, é o de exemplo. */
export const sb = MOCK
  ? (await import("../scripts/mock.js")).mockClient()
  : createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
/** Traduz as mensagens de erro mais comuns do Supabase Auth. */
export function authMessage(err) {
  const m = String(err?.message ?? err ?? "");
  if (/invalid login credentials/i.test(m)) return "E-mail ou senha incorretos.";
  if (/email not confirmed/i.test(m)) return "Confirme seu e-mail antes de entrar. O link foi enviado na criação da conta.";
  if (/already registered|already been registered/i.test(m)) return "Já existe uma conta com este e-mail. Entre ou recupere a senha.";
  if (/password should be at least|weak password/i.test(m)) return "A senha precisa ter pelo menos 8 caracteres.";
  if (/rate limit|too many/i.test(m)) return "Muitas tentativas seguidas. Espere alguns minutos e tente de novo.";
  if (/same.*password|different from the old/i.test(m)) return "A nova senha precisa ser diferente da anterior.";
  if (/failed to fetch|network/i.test(m)) return "Sem conexão com o servidor. Tente de novo.";
  return m || "Algo deu errado. Tente de novo.";
}

export const TZ = "America/Sao_Paulo";

/** "2027-01-22" → "22/01/2027" */
export function formatDate(iso) {
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}/${m}/${y}`;
}

/** Data e hora em Brasília, ex.: "sex., 08/01/2027 · 21h" */
export function formatDateTime(iso) {
  const dt = new Date(iso);
  const day = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, weekday: "short", day: "2-digit", month: "2-digit", year: "numeric" }).format(dt);
  const [h, min] = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false })
    .format(dt).split(":");
  return `${day} · ${Number(h)}h${min === "00" ? "" : min}`;
}

export function todayBR() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export const ROMAN = ["0", "I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

/**
 * Formato de cada grau devolvido por graus_visiveis() (a senha do grau nunca sai do banco).
 * A tabela grades só libera a escada pública; palavra, prática, fios, pergunta, prova e tema da
 * monografia vêm nulos nos graus acima do da pessoa.
 */
export const GRADE_COLUMNS = "level, name, meaning, sphere, symbol, description, is_free, metal, color, vice, word, word_meaning, office, magic_square, dante, agrippa, practice, journal_question, seal_proof, min_moons, requires_monograph, min_checkins, monograph_theme, monograph_min_words, monograph_max_words";

/**
 * Os textos que a Ágora escreve se chamam Cadernos: "Instrução I" → "Caderno de Instrução I",
 * "I.1" → "Caderno I.1". "Monografia" fica só para o que o aluno escreve.
 */
export function textLabel(t) {
  const code = t.kind === "instrucao" ? `Caderno de ${t.code || "Instrução"}` : t.code ? `Caderno ${t.code}` : "Caderno";
  return [code, t.title].filter(Boolean).join(" · ");
}

/** "1000" → "1.000" */
export const milhar = (n) => new Intl.NumberFormat("pt-BR").format(n);



/** Marca o grau atual na página: as cores de acento vêm de [data-grau] no base.css. */
export function setGradeAccent(level) {
  document.body.dataset.grau = String(level);
}

/** Ícone de cada grau no sprite. */
const NS = "http://www.w3.org/2000/svg";
export const GRADE_ICON = ["oitava", "lua", "mercurio", "venus", "sol", "marte", "jupiter", "saturno", "oitava"];

/**
 * Cartão de selos: 7 círculos em volta (Lua a Saturno) e a Oitava no centro.
 * Os selos já abertos (graus 1 até o atual) aparecem preenchidos na cor do metal.
 * Tocar (ou focar) um selo mostra o nome dele na legenda.
 */
export function sealCard(grades, level, size = 136) {
  const fig = document.createElement("figure");
  fig.className = "selos";
  const caption = document.createElement("figcaption");
  caption.className = "selos-legenda";
  caption.setAttribute("aria-live", "polite");
  const opened = level >= 1 ? Math.min(level, 7) : 0;
  const resumo = `${opened} de 7 selos abertos${level === 8 ? " e a Oitava" : ""}`;
  caption.textContent = resumo;

  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("role", "group");
  svg.setAttribute("aria-label", `Cartão de selos: ${resumo}`);
  const add = (parent, tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    parent.append(n);
    return n;
  };
  add(svg, "circle", { cx: 60, cy: 60, r: 58, fill: "none", stroke: "rgba(237,231,217,.18)", "stroke-width": 1, "vector-effect": "non-scaling-stroke" });

  const light = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 140;
  };
  const seal = (g, cx, cy, r) => {
    const open = g.level >= 1 && level >= g.level;
    const color = g.color ?? "#EDE7D9";
    const label = `${g.level === 8 ? "Oitava" : `${g.level}º selo · ${g.sphere}`} · ${g.name}${open ? " (aberto)" : ""}`;
    const grp = add(svg, "g", { class: `selo${g.level === level ? " selo-atual" : ""}`, tabindex: "0", role: "button", "aria-label": label });
    add(grp, "circle", {
      cx, cy, r, fill: open ? color : "transparent",
      stroke: open ? (light(color) ? color : "rgba(237,231,217,.55)") : "rgba(237,231,217,.3)",
      "stroke-width": 1, "vector-effect": "non-scaling-stroke",
    });
    const s = r * 1.15;
    add(grp, "use", {
      href: `icons.svg#${GRADE_ICON[g.level]}`, x: cx - s / 2, y: cy - s / 2, width: s, height: s,
      fill: "none", "stroke-width": 1.25, "stroke-linecap": "round", "stroke-linejoin": "round",
      stroke: open ? (light(color) ? "#0D0E18" : "#EDE7D9") : "rgba(237,231,217,.55)",
    });
    const show = () => { caption.textContent = label; };
    grp.addEventListener("click", show);
    grp.addEventListener("focus", show);
    grp.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
  };
  grades.filter((g) => g.level >= 1 && g.level <= 7).forEach((g, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7;
    seal(g, 60 + 40 * Math.cos(a), 60 + 40 * Math.sin(a), 12);
  });
  const oitava = grades.find((g) => g.level === 8);
  if (oitava) seal({ ...oitava, color: "#EDE7D9" }, 60, 60, 14);

  fig.append(svg, caption);
  return fig;
}

/** Nome do grau para mostrar: "Grau I", ..., "Oitava". */
export function gradeLabel(level) {
  return level === 8 ? "Oitava" : `Grau ${ROMAN[level]}`;
}

/** Link temporário (1 hora) para um arquivo privado do Storage. */
export async function signedUrl(bucket, path) {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 60 * 60);
  if (error) throw error;
  return data.signedUrl;
}

/** Abre um arquivo privado numa aba nova (a aba abre já no clique, para não ser bloqueada). */
export async function openFile(event, bucket, path) {
  const button = event.currentTarget;
  const win = window.open("", "_blank");
  button.disabled = true;
  try {
    const url = await signedUrl(bucket, path);
    if (win) win.location.href = url; else location.href = url;
  } catch {
    win?.close();
    alert("Não foi possível abrir o arquivo. Tente de novo em instantes.");
  } finally {
    button.disabled = false;
  }
}

/** Foto de perfil (ou iniciais, enquanto carrega ou se não houver foto). */
export function avatar(person, size = "m") {
  const nome = (person?.nickname || person?.name || "?").trim();
  const initials = nome.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const box = el("span", { class: `avatar avatar-${size}`, "aria-hidden": "true" }, initials);
  if (person?.avatar_path) {
    signedUrl("avatars", person.avatar_path)
      .then((url) => box.replaceChildren(el("img", { src: url, alt: "" })))
      .catch(() => {});
  }
  return box;
}


/** Exige login: devolve a sessão ou manda para a página de entrar. */
export async function requireSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    location.replace("entrar.html");
    return new Promise(() => {}); // a página está saindo; nada mais roda
  }
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") location.replace("entrar.html"); });
  marcarNavegacao();
  registrarAcesso();
  return session;
}

/**
 * Marca que a pessoa abriu esta página hoje (só o nome da página, no máximo a cada 15 minutos).
 * Serve à equipe para ver quem está presente e para formar as duplas entre quem é assíduo.
 */
function registrarAcesso() {
  const pagina = location.pathname.split("/").pop().replace(/\.html$/, "") || "inicio";
  const chave = `agora:acesso:${pagina}`;
  try {
    if (Date.now() - Number(sessionStorage.getItem(chave) || 0) < 15 * 60 * 1000) return;
    sessionStorage.setItem(chave, String(Date.now()));
  } catch { /* sem sessionStorage: registra assim mesmo */ }
  sb.rpc("registrar_acesso", { p_pagina: pagina }).then(() => {}, () => {});
}

/** No perfil, "Diário" e "Perfil" levam à mesma página: marca o que corresponde ao trecho aberto. */
function marcarNavegacao() {
  if (!/perfil\.html$/.test(location.pathname)) return;
  const marcar = () => {
    const atual = /^#diario(-|$)/.test(location.hash) ? "diario" : "perfil";
    for (const a of document.querySelectorAll(".nav-links a[data-nav]")) {
      if (a.getAttribute("data-nav") === atual) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    }
  };
  marcar();
  addEventListener("hashchange", marcar);
  addEventListener("agora:vista", marcar); // a troca de vista usa replaceState, que não dispara hashchange
}

/** Mostra "Avaliar" na navegação para quem lê provas (voluntário ou equipe). */
export function ajustarNavegacao(me, { avaliar = false } = {}) {
  const link = document.getElementById("nav-avaliar");
  if (link && (avaliar || me?.reviewer_volunteer || me?.is_staff)) link.hidden = false;
  const cadeado = document.getElementById("nav-cadeado");
  if (cadeado) cadeado.hidden = Boolean(me?.subscribed || me?.is_staff);
  mostrarNovas();
}

/**
 * Número de novidades ao lado de "Conversa" na navegação: mensagens novas (grau, dupla e particulares),
 * pedidos de companhia e a atividade do mural (curtidas, comentários, pedidos aceitos).
 */
export async function mostrarNovas() {
  const marca = document.getElementById("nav-novas");
  const { data } = await sb.rpc("mensagens_novas");
  if (!marca) return data ?? null;
  const n = ["grau", "dupla", "particular", "pedidos", "avisos"].reduce((s, k) => s + Number(data?.[k] ?? 0), 0);
  const pagina = /conversa\.html$/.test(location.pathname);
  marca.hidden = !n || pagina;
  marca.textContent = n > 99 ? "99+" : String(n);
  marca.setAttribute("aria-label", `${n} ${n === 1 ? "mensagem nova" : "mensagens novas"}`);
  return data;
}

/**
 * Nível usado para a prática diária (ofício, vela, meditação com o sigilo, horário fixo, lembrete, IA).
 * Com a prática liberada para o Grau 0 (my_profile.pratica, interruptor no painel), o Grau 0 pratica como
 * o Grau I; o grau do cartão, o conteúdo e a trilha até a Porta de Prata não mudam.
 */
export const nivelPratica = (me) => (me?.pratica ? Math.max(1, me?.grade_level ?? 0) : (me?.grade_level ?? 0));
export const praticaLiberada = (me) => nivelPratica(me) >= 1;

/** Link para a página de assinatura, já com o nome e o e-mail da pessoa. */
export const assinarHref = (me) => `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;
