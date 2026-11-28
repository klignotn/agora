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
export const GRADE_COLUMNS = "level, name, meaning, sphere, symbol, description, is_free, metal, color, vice, word, word_meaning, office, magic_square, dante, agrippa, practice, journal_question, seal_proof, min_moons, requires_monograph";

/**
 * Cartão de selos: 7 círculos em volta (Lua a Saturno) e a Oitava no centro.
 * Os selos já abertos (graus 1 até o atual) aparecem preenchidos na cor do metal.
 */
export function sealCard(grades, level, size = 168) {
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("width", size);
  svg.setAttribute("height", size);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Cartão de selos: ${level >= 1 ? Math.min(level, 7) : 0} de 7 selos abertos${level === 8 ? " e a Oitava" : ""}`);
  const add = (tag, attrs, text) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (text) n.textContent = text;
    svg.append(n);
    return n;
  };
  add("circle", { cx: 60, cy: 60, r: 57, fill: "none", stroke: "rgba(201,164,90,.35)", "stroke-width": 0.6 });
  const dark = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 < 110;
  };
  const circle = (g, cx, cy, r) => {
    const open = level >= g.level && g.level >= 1;
    const color = g.color ?? "#C9A45A";
    const t = add("circle", {
      cx, cy, r,
      fill: open ? color : "transparent",
      stroke: open ? (dark(color) ? "#C9A45A" : color) : "rgba(237,231,217,.22)",
      "stroke-width": open && dark(color) ? 0.9 : 0.7,
    });
    add("title", {}, `${g.level === 8 ? "Oitava" : `${g.level}º selo · ${g.sphere}`}${open ? " (aberto)" : ""}`);
    t.append(svg.lastChild);
    add("text", {
      x: cx, y: cy + r * 0.36, "text-anchor": "middle", "font-size": r * 1.05,
      fill: open ? (dark(color) ? "#EDE7D9" : "#0D0E18") : "rgba(237,231,217,.35)",
      "font-family": "Segoe UI Symbol, Noto Sans Symbols, Apple Symbols, serif",
    }, g.symbol ?? "");
  };
  const ring = grades.filter((g) => g.level >= 1 && g.level <= 7);
  ring.forEach((g, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / 7;
    circle(g, 60 + 40 * Math.cos(a), 60 + 40 * Math.sin(a), 11);
  });
  const oitava = grades.find((g) => g.level === 8);
  if (oitava) circle({ ...oitava, color: "#EDE7D9" }, 60, 60, 14);
  return svg;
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
