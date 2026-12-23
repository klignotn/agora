import { sb, authMessage } from "./sb.js";
import { origemParaCadastro, registrarChegada } from "./origem.js";
import { evento } from "./funil.js";
import { ligarSugestao } from "./email-sugestao.js";
import { guardarVolta, lerVolta } from "./volta.js";

registrarChegada();

// Depois de entrar, volta para a página de origem (só caminhos do próprio site), ou vai ao portal.
const volta = new URLSearchParams(location.search).get("volta") ?? lerVolta();
const destino = volta && /^[a-z0-9_-]+\.html([?#].*)?$/i.test(volta) ? volta : "portal.html";
const portal = new URL(destino, location.href).href;
const telas = [...document.querySelectorAll("[data-tela]")];
let recovering = false;
// A frase de boas-vindas muda com a aba.
const FRASES = {
  entrar: "Que bom te ver de volta. Entre para seguir de onde parou.",
  cadastro: "A porta está aberta. Crie sua conta e comece pelo Grau 0, no seu ritmo.",
  esqueci: "Acontece. Mandamos um link para você criar uma senha nova.",
  "nova-senha": "Escolha a senha nova da sua conta.",
  confira: "Falta só um passo.",
  fila: "Seu lugar está guardado.",
  "criar-senha": "Sua vaga chegou. Escolha a senha da sua conta.",
};

// Quem chega para vender não procura o Grau 0: a página fala da banca.
if (destino.startsWith("minha-banca.html")) {
  let comRascunho = false;
  try { comRascunho = localStorage.getItem("agora:mercado:rascunho:banca") != null; } catch { /* sem armazenamento */ }
  document.querySelector("#conteudo h1").textContent = "A sua banca";
  Object.assign(FRASES, {
    entrar: "Entre para cuidar da sua banca.",
    cadastro: comRascunho ? "Crie a sua conta para continuar. O que você escreveu está guardado." : "Crie a sua conta. Em seguida você monta a banca, no seu ritmo.",
    confira: "Falta só confirmar o e-mail. O link já abre a sua banca.",
  });
}

// ---------- Fila de cadastro ----------
// Quando o envio de e-mails está no teto (ou já há gente esperando), o cadastro entra numa fila no
// banco; a posição é consultada a cada 20 s e o link de acesso chega quando for a vez da pessoa.
const MOCK = new URLSearchParams(location.search).has("mock");
const INTERVALO = MOCK ? 3000 : 20000;
const CHAVE_FILA = "agora:fila";
const filaGuardada = () => { try { return JSON.parse(localStorage.getItem(CHAVE_FILA)); } catch { return null; } };
const guardaFila = (v) => { try { if (v) localStorage.setItem(CHAVE_FILA, JSON.stringify(v)); else localStorage.removeItem(CHAVE_FILA); } catch { /* sem armazenamento: vale só nesta aba */ } };
let fila = filaGuardada();
let filaTimer = null;

function desenhaFila(lugar) {
  const num = document.getElementById("fila-posicao");
  const antes = num.textContent;
  document.getElementById("fila-email").textContent = lugar.email ?? fila.email ?? "";
  if (lugar.enviado) {
    document.getElementById("fila-titulo").textContent = "Chegou a sua vez.";
    num.textContent = "✓";
    document.getElementById("fila-total").textContent = "link enviado";
    document.getElementById("fila-texto").replaceChildren(
      "Enviamos o link de acesso para ", Object.assign(document.createElement("strong"), { textContent: lugar.email ?? fila.email }),
      ". Abra o e-mail e clique no link para entrar e criar sua senha. Se não chegar em alguns minutos, olhe a caixa de spam.");
    document.querySelector(".fila-pular").hidden = true;
    document.getElementById("fila-progresso").style.width = "100%";
    return pararFila();
  }
  num.textContent = String(lugar.posicao);
  if (antes !== num.textContent && antes !== "…") { num.classList.remove("mudou"); void num.offsetWidth; num.classList.add("mudou"); }
  const h = Math.floor(lugar.minutos / 60), m = lugar.minutos % 60;
  const espera = `cerca de ${h ? `${h} h${m ? ` ${m} min` : ""}` : `${Math.max(5, m)} min`}`;
  document.getElementById("fila-total").textContent = `na fila · ${lugar.total} aguardando · espera de ${espera}`;
  // A barra mostra quanto a pessoa já andou desde que entrou.
  fila.inicio = Math.max(fila.inicio ?? lugar.posicao, lugar.posicao);
  guardaFila(fila);
  const andou = fila.inicio > 1 ? (fila.inicio - lugar.posicao) / (fila.inicio - 1) : 0;
  document.getElementById("fila-progresso").style.width = `${Math.round(Math.max(.03, andou) * 100)}%`;
  if (lugar.assinou) {
    document.querySelector(".fila-pular").replaceChildren(Object.assign(document.createElement("p"), {
      textContent: "Pagamento confirmado: você passou para a frente da fila. O link chega em poucos minutos." }));
  }
}

async function consultaFila() {
  if (!fila?.token) return;
  const { data, error } = await sb.rpc("posicao_na_fila", { p_token: fila.token });
  if (error) return;   // sem conexão: tenta na próxima volta
  if (!data) { guardaFila(null); fila = null; pararFila(); return show("cadastro"); }
  desenhaFila(data);
}
function pararFila() { clearInterval(filaTimer); filaTimer = null; }
function acompanhaFila(lugar) {
  show("fila");
  document.getElementById("fila-assinar").href = `assinar.html?${new URLSearchParams({ fila: fila.token })}`;
  if (lugar) desenhaFila(lugar); else consultaFila();
  pararFila();
  filaTimer = setInterval(() => { if (!document.hidden) consultaFila(); }, INTERVALO);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && filaTimer) consultaFila(); });
document.getElementById("fila-sair").addEventListener("click", () => {
  pararFila(); guardaFila(null); fila = null;
  location.hash = "cadastro"; show("cadastro");
});

async function entraNaFila({ name, email, convite }) {
  const { data, error } = await sb.rpc("entrar_na_fila", { p_email: email, p_nome: name, p_convite: convite || null });
  if (error) throw error;
  fila = { token: data.token, email, inicio: data.posicao };
  guardaFila(fila);
  if (location.hash !== "#fila") history.replaceState(null, "", `${location.pathname}${location.search}#fila`);
  acompanhaFila(data);
}

/** O e-mail de confirmação foi recusado por limite de envio. */
const limiteDeEnvio = (err) => err?.status === 429 || /rate.?limit|over_email_send/i.test(`${err?.code} ${err?.message}`);

function show(name) {
  for (const t of telas) t.hidden = t.dataset.tela !== name;
  document.getElementById("abas").hidden = !["entrar", "cadastro"].includes(name);
  for (const a of document.querySelectorAll("[data-aba]")) {
    if (a.dataset.aba === name) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  for (const e of document.querySelectorAll(".erro")) e.hidden = true;
  document.getElementById("boas-vindas-aba").textContent = FRASES[name] ?? FRASES.entrar;
}

function route() {
  if (recovering) return show("nova-senha");
  const name = location.hash.slice(1);
  // Quem está na fila volta a ver a posição (a menos que tenha ido para outra aba de propósito).
  if (fila?.token && (name === "fila" || !name || name === "cadastro")) return acompanhaFila();
  show(["entrar", "cadastro", "esqueci"].includes(name) ? name : "entrar");
}
window.addEventListener("hashchange", route);

// Link de convite: entrar.html?convite=AGORA-XXXXXX#cadastro
const convite = new URLSearchParams(location.search).get("convite");
if (convite) document.getElementById("c-convite").value = convite.toUpperCase().slice(0, 20);

// O link de "esqueci a senha" volta para cá com o token; o Supabase avisa por este evento.
sb.auth.onAuthStateChange((event) => {
  if (event === "PASSWORD_RECOVERY") { recovering = true; show("nova-senha"); }
});

// Quem já está logado vai direto para o portal (exceto no fluxo de senha nova).
const isRecoveryLink = /type=recovery/.test(location.hash);
const { data: { session } } = await sb.auth.getSession();
// Conta criada pela fila: o link de acesso já entrou, falta a pessoa escolher a senha.
const criarSenha = Boolean(session?.user?.user_metadata?.criar_senha);
if (session) { pararFila(); guardaFila(null); fila = null; }
if (criarSenha) {
  recovering = true;
  FRASES["nova-senha"] = FRASES["criar-senha"];
} else if (session && !isRecoveryLink && !recovering) { location.replace(portal); }
route();

function fail(form, err) {
  const box = form.querySelector(".erro");
  box.textContent = typeof err === "string" ? err : authMessage(err);
  box.hidden = false;
}

async function busy(form, label, fn) {
  const button = form.querySelector("button[type=submit]");
  const original = button.textContent;
  button.disabled = true;
  button.textContent = label;
  form.querySelector(".erro").hidden = true;
  try { await fn(); } catch (err) { fail(form, err); } finally {
    button.disabled = false;
    button.textContent = original;
  }
}

const validEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

document.getElementById("f-entrar").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  if (!validEmail(email) || !password) return fail(form, "Preencha e-mail e senha.");
  busy(form, "Entrando…", async () => {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    location.replace(portal);
  });
});

const conferirCadastro = ligarSugestao(document.getElementById("c-email"));
const conferirEsqueci = ligarSugestao(document.getElementById("r-email"));

document.getElementById("f-cadastro").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const name = form.querySelector("[name=name]").value.trim().replace(/\s+/g, " ");
  const email = form.email.value.trim().toLowerCase();
  const password = form.password.value;
  if (name.length < 2) return fail(form, "Informe seu nome.");
  if (!validEmail(email)) return fail(form, "Informe um e-mail válido.");
  if (!conferirCadastro()) return;
  if (password.length < 8) return fail(form, "A senha precisa ter pelo menos 8 caracteres.");
  if (!form.age18.checked) return fail(form, "É preciso ter 18 anos ou mais para entrar.");
  const convite = form.querySelector("[name=convite]").value.trim().toUpperCase();
  busy(form, "Criando…", async () => {
    // Se já há gente esperando ou o teto de e-mails está perto, vai direto para a fila (por ordem de chegada).
    // Se a consulta falhar, tenta o cadastro normal.
    evento("cadastro_inicio");
    guardarVolta(destino);
    const status = await sb.rpc("fila_cadastro_status").then((r) => r.data, () => null);
    if (status && !status.livre) return entraNaFila({ name, email, convite });
    const { data, error } = await sb.auth.signUp({
      email, password,
      options: {
        data: { name, age_confirmed_at: new Date().toISOString(), invite_code: convite || undefined, origem: origemParaCadastro() },
        emailRedirectTo: portal,
      },
    });
    if (error && limiteDeEnvio(error)) return entraNaFila({ name, email, convite });
    if (error) throw error;
    evento("conta_criada");
    // Sem confirmação de e-mail ligada, a sessão já vem pronta.
    if (data.session) return location.replace(portal);
    document.getElementById("confira-email").textContent = email;
    document.getElementById("confira-texto").textContent =
      "Abra o e-mail e clique no link para confirmar a conta. Se não chegar em alguns minutos, olhe a caixa de spam.";
    show("confira");
  });
});

document.getElementById("f-esqueci").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const email = form.email.value.trim().toLowerCase();
  if (!validEmail(email)) return fail(form, "Informe um e-mail válido.");
  if (!conferirEsqueci()) return;
  busy(form, "Enviando…", async () => {
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: new URL("entrar.html", location.href).href });
    if (error) throw error;
    document.getElementById("confira-email").textContent = email;
    document.getElementById("confira-texto").textContent =
      "Se existir uma conta com este e-mail, o link para criar uma senha nova chega em alguns minutos. Olhe também a caixa de spam.";
    show("confira");
  });
});

document.getElementById("f-nova").addEventListener("submit", (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const password = form.password.value;
  if (password.length < 8) return fail(form, "A senha precisa ter pelo menos 8 caracteres.");
  busy(form, "Salvando…", async () => {
    // Limpa também as marcas de conta importada (primeiro acesso / senha provisória).
    const { error } = await sb.auth.updateUser({ password, data: { primeiro_acesso: false, trocar_senha: false, criar_senha: false } });
    if (error) throw error;
    location.replace(portal);
  });
});

// ---------- Entrar com Google (config.js → googleLogin) ----------
// No cadastro, a caixa de 18 anos e termos vale também para o Google: fica marcada no navegador e o
// portal registra na conta. Quem entra pelo Google na aba "Entrar" sem conta confirma no portal.
if (window.AGORA_CONFIG?.googleLogin) {
  for (const caixa of document.querySelectorAll("[data-google]")) caixa.hidden = false;
  for (const botao of document.querySelectorAll("[data-google-botao]")) {
    botao.addEventListener("click", async () => {
      const cadastro = botao.dataset.googleBotao === "cadastro";
      const form = document.getElementById(cadastro ? "f-cadastro" : "f-entrar");
      if (cadastro && !form.elements.age18.checked) {
        return fail(form, "Para criar a conta, confirme que tem 18 anos ou mais e aceita os termos.");
      }
      try {
        if (cadastro) localStorage.setItem("agora_idade_ok", new Date().toISOString());
        if (cadastro) guardarVolta(destino);
        const convite = cadastro ? form.elements.convite.value.trim() : "";
        if (convite) localStorage.setItem("agora_convite", convite);
      } catch { /* sem armazenamento: o portal pede a confirmação */ }
      botao.disabled = true;
      const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: portal } });
      if (error) { botao.disabled = false; fail(form, error); }
    });
  }
}
