// Cliente do Supabase para as páginas do membro, e utilidades de tela.
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";

const cfg = window.AGORA_CONFIG ?? {};
export const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** Cria um elemento. Filhos em texto viram nós de texto (nunca HTML). */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v == null || v === false) continue;
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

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

/** Colunas públicas da tabela de graus (a senha do grau nunca é lida). */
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

const NS = "http://www.w3.org/2000/svg";

/** Ícone do sprite icons.svg (traço fino, cor do texto). */
export function icon(name, size = "") {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", `icon${size ? ` icon-${size}` : ""}`);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const use = document.createElementNS(NS, "use");
  use.setAttribute("href", `icons.svg#${name}`);
  svg.append(use);
  return svg;
}

/** Gravura de cada grau (domínio público; créditos em img/gravuras/CREDITOS.md). */
const DE_SPHAERA = "De Sphaera, c. 1470, Biblioteca Estense, Módena · domínio público";
export const GRAVURAS = [
  { src: "img/gravuras/flammarion.jpg", alt: "Gravura em madeira: um viajante atravessa o limite do céu e vê as engrenagens do cosmos.", credito: "Gravura de Flammarion, 1888 · domínio público" },
  { src: "img/gravuras/lua.jpg", alt: "Miniatura colorida: a Lua num carro puxado por duas mulheres, sobre pescadores e barqueiros.", credito: `Luna, ${DE_SPHAERA}` },
  { src: "img/gravuras/mercurio.jpg", alt: "Miniatura colorida: Mercúrio a cavalo, sobre artesãos, escribas e músicos.", credito: `Mercurius, ${DE_SPHAERA}` },
  { src: "img/gravuras/venus.jpg", alt: "Miniatura colorida: Vênus num jardim com amantes e músicos.", credito: `Venus, ${DE_SPHAERA}` },
  { src: "img/gravuras/sol.jpg", alt: "Miniatura colorida: o Sol no alto, sobre um rei e cenas de corte.", credito: `Sol, ${DE_SPHAERA}` },
  { src: "img/gravuras/marte.jpg", alt: "Miniatura colorida: Marte armado a cavalo, sobre cenas de combate.", credito: `Mars, ${DE_SPHAERA}` },
  { src: "img/gravuras/jupiter.jpg", alt: "Miniatura colorida: Júpiter a cavalo, sobre juízes, sábios e caçadores.", credito: `Iupiter, ${DE_SPHAERA}` },
  { src: "img/gravuras/saturno.jpg", alt: "Miniatura colorida: Saturno idoso com a foice, sobre lavradores e prisioneiros.", credito: `Saturnus, ${DE_SPHAERA}` },
  { src: "img/gravuras/cellarius.jpg", alt: "Mapa celeste antigo com as constelações desenhadas como figuras.", credito: "Planisphaerium Arateum, Andreas Cellarius, Harmonia Macrocosmica, 1660 · domínio público" },
];

/** Figura com a gravura de um grau e o crédito. */
export function gravura(level) {
  const g = GRAVURAS[level] ?? GRAVURAS[0];
  return el("figure", { class: "gravura" },
    el("img", { src: g.src, alt: g.alt, loading: "lazy", decoding: "async" }),
    el("figcaption", {}, g.credito));
}

/** Marca o grau atual na página: as cores de acento vêm de [data-grau] no base.css. */
export function setGradeAccent(level) {
  document.body.dataset.grau = String(level);
}

/** Ícone de cada grau no sprite. */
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
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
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

/** Mensagem curta de confirmação no rodapé da tela (some sozinha). */
export function toast(message, kind = "ok") {
  let area = document.getElementById("toasts");
  if (!area) {
    area = el("div", { id: "toasts", class: "toasts", role: "status", "aria-live": "polite" });
    document.body.append(area);
  }
  const item = el("p", { class: `toast toast-${kind}` }, kind === "ok" ? icon("check", "16") : null, message);
  area.append(item);
  setTimeout(() => item.classList.add("saindo"), 3200);
  setTimeout(() => item.remove(), 3600);
}

/** Exige login: devolve a sessão ou manda para a página de entrar. */
export async function requireSession() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) {
    location.replace("entrar.html");
    return new Promise(() => {}); // a página está saindo; nada mais roda
  }
  sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") location.replace("entrar.html"); });
  return session;
}
