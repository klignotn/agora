// @ts-check
/**
 * Primeiro contato: de onde a pessoa chegou (link da bio, stories, YouTube...).
 *
 * Os links curtos (/ig, /stories, /yt; ver _redirects) trazem utm_* na URL. Aqui o
 * navegador guarda o primeiro contato por 90 dias e limpa os utm_* da barra de
 * endereço, para quem copiar o link não herdar a origem. No cadastro a origem vai
 * junto com a conta. Nada sai daqui para serviços de terceiros.
 */
const CHAVE = "agora_origem";
const ENVIADA = "agora_origem_enviada";
const VALIDADE = 90 * 864e5;
const UTM = ["source", "medium", "campaign", "content"];

const guardar = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento */ } };
const lerChave = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

function ler() {
  try {
    const o = JSON.parse(lerChave(CHAVE) || "null");
    return o && Date.now() - o.em < VALIDADE ? o : null;
  } catch {
    return null;
  }
}

function hostDe(url) {
  try { return new URL(url).host; } catch { return ""; }
}

/** Chamar no carregamento das páginas abertas (início, começar, entrar, assinar). */
export function registrarChegada() {
  const url = new URL(location.href);
  const p = url.searchParams;
  const presentes = UTM.filter((k) => p.has(`utm_${k}`));
  const ref = hostDe(document.referrer);
  const externa = ref && ref !== location.host ? ref : "";
  if (!ler() && (presentes.length || externa)) {
    const o = { em: Date.now(), pagina: url.pathname };
    for (const k of presentes) o[k] = p.get(`utm_${k}`).slice(0, 60);
    if (externa) o.referencia = externa.slice(0, 80);
    guardar(CHAVE, JSON.stringify(o));
  }
  if (presentes.length) {
    for (const k of presentes) p.delete(`utm_${k}`);
    const resto = p.toString();
    history.replaceState(history.state, "", url.pathname + (resto ? `?${resto}` : "") + url.hash);
  }
}

/** A origem que vai com o cadastro. Sem registro, "direto". */
export function origemParaCadastro() {
  const o = ler();
  if (!o) return { source: "direto" };
  const { em, ...resto } = o;
  return { ...resto, primeiro_contato: new Date(em).toISOString() };
}

/**
 * No portal, uma vez por navegador: completa a origem de quem entrou com Google
 * (o cadastro por e-mail já leva a origem; o banco ignora contas com origem).
 */
export async function enviarOrigemUmaVez(sb) {
  if (lerChave(ENVIADA)) return;
  const { error } = await sb.rpc("registrar_origem", { p_origem: origemParaCadastro() });
  if (!error) { guardar(ENVIADA, "1"); guardar(CHAVE, null); }
}
