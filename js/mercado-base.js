// @ts-check
// O que as páginas do Mercado têm em comum: falar com o banco e com a função do servidor, saber se a
// pessoa tem conta (sem carregar o cliente do Supabase para quem só está olhando), salvos e diálogos.
import { MOCK, toast } from "./ui.js";
import { dom, h, ic, usarFotos } from "./mercado-vistas.js";

const cfg = window.AGORA_CONFIG;
usarFotos(cfg.supabaseUrl, !/^(localhost|127\.|\[)/.test(location.hostname));
document.documentElement.classList.add("js");

const guarda = {
  ler(k) { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } },
  por(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento */ } },
  tirar(k) { try { localStorage.removeItem(k); } catch { /* sem armazenamento */ } },
};
/** O que fica guardado só neste aparelho. */
export const memoria = guarda;
/** O último CEP que a pessoa digitou para calcular o envio: vale na página do anúncio e na compra. */
export const CEP = "agora:mercado:cep";
const parametros = new URLSearchParams(location.search);
// O link de confirmação do e-mail chega com o acesso no endereço, antes de haver sessão guardada.
const chegando = /[#&]access_token=/.test(location.hash) || (parametros.has("code") && !MOCK);
/** Tem sessão guardada neste navegador? (?mock=1&visitante=1 mostra a página de quem não entrou) */
export const temConta = MOCK ? !parametros.has("visitante") : chegando || guarda.ler(`sb-${new URL(cfg.supabaseUrl).hostname.split(".")[0]}-auth-token`) != null;

/** @type {Promise<any> | undefined} */
let cliente;
/** O cliente do Supabase, carregado só quando precisa. */
export const conta = () => cliente ??= import("./sb.js").then((m) => m.sb);
export const sessao = async () => temConta ? (await (await conta()).auth.getSession()).data.session : null;

const NOSSOS = ["P0001", "22023", "23P01", "54000", "28000", "55P03", "42501"];
/** As mensagens escritas nas funções do banco vão para a pessoa; o resto vira um aviso simples. */
export const mensagem = (e) => NOSSOS.includes(e?.code) && !/permission denied|row-level/.test(e.message) ? e.message
  : /fetch|network/i.test(String(e?.message ?? e)) ? "Sem conexão com o servidor. Tente de novo." : "Algo não funcionou aqui. Tente de novo em instantes.";

/** Chama uma função do banco e devolve os dados, ou lança o erro com a mensagem para mostrar. */
export async function rpc(nome, args = {}) {
  if (temConta || MOCK) {
    const { data, error } = await (await conta()).rpc(nome, args);
    if (error) throw new Error(mensagem(error));
    return data;
  }
  let r;
  try {
    r = await fetch(`${cfg.supabaseUrl}/rest/v1/rpc/${nome}`, { method: "POST", headers: { apikey: cfg.supabaseAnonKey, "Content-Type": "application/json" }, body: JSON.stringify(args) });
  } catch (e) { throw new Error(mensagem(e)); }
  const t = await r.text();
  const d = t ? JSON.parse(t) : null;
  if (!r.ok) throw new Error(mensagem(d));
  return d;
}

/** Chama a Edge Function mercado (pagamento, devolução, arquivos, repasse) ou a youdraw (a loja da Ágora). */
export async function funcao(corpo, nome = "mercado") {
  if (MOCK) return (await import("../scripts/mock-mercado.js")).funcao(corpo, nome);
  const s = await sessao().catch(() => null);
  let r;
  try {
    r = await fetch(`${cfg.functionsUrl}/${nome}`, { method: "POST", headers: { "Content-Type": "application/json", ...(s ? { Authorization: `Bearer ${s.access_token}` } : {}) }, body: JSON.stringify(corpo) });
  } catch { throw new Error("Sem conexão com o servidor. Tente de novo."); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || "Algo não funcionou aqui. Tente de novo em alguns minutos."), { status: r.status });
  return d;
}

// ---------- Envio de arquivos ----------

// O sistema de cada pessoa dá um nome diferente ao mesmo tipo (no Windows, ZIP é x-zip-compressed e EPUB
// vem vazio), e o Storage só aceita os da lista. Quem decide é a extensão.
const TIPOS_DE_ARQUIVO = { pdf: "application/pdf", zip: "application/zip", epub: "application/epub+zip", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
  mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", webm: "audio/webm", wav: "audio/wav" };
/** O que a janela de escolher arquivo mostra. */
export const ACEITA = "image/*,audio/*,.opus,.m4a,.pdf,.zip,.epub";

/** Confere o tamanho e o tipo. A foto HEIC do iPhone vira JPEG, para abrir em qualquer aparelho. */
export async function preparar(arquivo) {
  let nome = arquivo.name || "arquivo", dado = /** @type {Blob} */ (arquivo);
  if (/\.hei[cf]$/i.test(nome) || /hei[cf]/i.test(arquivo.type)) { dado = (await reduzir(arquivo))[0]; nome = `${nome.replace(/\.[^.]+$/, "")}.jpg`; }
  if (!dado.size) throw new Error("Este arquivo está vazio. Escolha de novo.");
  if (dado.size > 50 * 1048576) throw new Error(`O arquivo tem ${Math.ceil(dado.size / 1048576)} MB, e o limite é 50 MB.`);
  let ext = (/\.([a-z0-9]+)$/i.exec(nome)?.[1] ?? "").toLowerCase();
  if (!TIPOS_DE_ARQUIVO[ext]) { // Alguns celulares mandam o nome sem extensão.
    ext = Object.keys(TIPOS_DE_ARQUIVO).find((e) => TIPOS_DE_ARQUIVO[e] === dado.type) ?? "";
    if (!ext) throw new Error("Envie PDF, ZIP, EPUB, imagem ou áudio.");
    nome += `.${ext}`;
  }
  return { dado, nome, ext, tipo: TIPOS_DE_ARQUIVO[ext] };
}

/** Manda os bytes e avisa a porcentagem (o fetch não conta o que já subiu). */
export function subir(metodo, url, dado, cabecalhos, aoAndar) {
  return new Promise((ok, ruim) => {
    const x = new XMLHttpRequest();
    x.open(metodo, url);
    for (const [k, v] of Object.entries(cabecalhos)) x.setRequestHeader(k, v);
    x.upload.addEventListener("progress", (e) => { if (e.lengthComputable) aoAndar?.(Math.min(99, Math.round(e.loaded / e.total * 100))); });
    x.addEventListener("load", () => x.status < 300 ? ok(null) : ruim(new Error(x.status === 413 ? "O arquivo passa do limite de 50 MB." : "O arquivo não foi. Tente de novo.")));
    x.addEventListener("error", () => ruim(new Error("A conexão caiu no meio do envio. Tente de novo.")));
    x.send(dado);
  });
}

/** Envia um arquivo pela conversa do pedido. quem: {codigo} ou {pedido}. */
export async function anexar(quem, arquivo, aoAndar) {
  const { dado, nome, tipo } = await preparar(arquivo);
  const { url, caminho } = await funcao({ acao: "anexar", ...quem, nome });
  if (!MOCK) await subir("PUT", url, dado, { "Content-Type": tipo, "x-upsert": "false" }, aoAndar);
  await funcao({ acao: "anexado", ...quem, caminho });
}

/** O botão "Anexar arquivo" da conversa: o andamento aparece nele mesmo. */
export const botaoAnexo = () => [h("button", { class: "btn btn-linha btn-pequeno", type: "button", id: "anexo" }, "Anexar arquivo"), h("input", { type: "file", id: "arq", hidden: true, accept: ACEITA, "aria-label": "Anexar arquivo" })];
export function ligarAnexo(quem, depois) {
  const b = /** @type {HTMLButtonElement} */ (document.getElementById("anexo")), i = /** @type {HTMLInputElement} */ (document.getElementById("arq"));
  b.addEventListener("click", () => i.click());
  i.addEventListener("change", async () => {
    const a = i.files?.[0];
    if (!a) return;
    b.disabled = true;
    b.textContent = "Enviando…";
    try { await anexar(quem, a, (n) => { b.textContent = `Enviando ${n}%`; }); await depois(); toast("Arquivo enviado."); } catch (x) { toast(x.message, "erro"); }
    i.value = "";
    b.disabled = false;
    b.textContent = "Anexar arquivo";
  });
}
/** Abre um arquivo privado: a aba nasce no clique, para o navegador não bloquear. */
export async function abrirArquivo(corpo) {
  const aba = window.open("", "_blank");
  try {
    const { url } = await funcao({ acao: "baixar", ...corpo });
    if (aba) aba.location.href = url; else location.href = url;
  } catch (e) { aba?.close(); toast(e.message, "erro"); }
}

// ---------- Salvos: neste aparelho e, para quem tem conta, na conta ----------

const CHAVE = "agora:mercado:salvos";
/** @returns {Record<string, any>} */
export const salvos = () => guarda.ler(CHAVE) ?? {};
export function salvar(slug, cartao) {
  const s = salvos(), sim = !(slug in s);
  if (sim) s[slug] = cartao ?? { slug }; else delete s[slug];
  guarda.por(CHAVE, s);
  if (temConta) rpc("mercado_salvar", { p_slug: slug, p_sim: sim }).catch(() => {});
  marcarSalvos();
  return sim;
}
export function marcarSalvos(raiz = document) {
  const s = salvos();
  for (const b of raiz.querySelectorAll('[data-a="salvar"]')) b.setAttribute("aria-pressed", String((b.getAttribute("data-v") ?? "") in s));
}
export async function listaDeSalvos() {
  const s = salvos();
  if (!temConta) return Object.values(s).filter((x) => x.titulo);
  const l = await rpc("mercado_meus_salvos");
  const faltam = Object.keys(s).filter((k) => !l.some((x) => x.slug === k));
  if (faltam.length) { await Promise.all(faltam.map((k) => rpc("mercado_salvar", { p_slug: k, p_sim: true }).catch(() => {}))); l.push(...(await rpc("mercado_meus_salvos")).filter((x) => faltam.includes(x.slug))); }
  guarda.por(CHAVE, Object.fromEntries(l.map((x) => [x.slug, x])));
  return l;
}

// ---------- Telas ----------

/** Este aparelho já abriu o painel de uma banca? O menu do celular mostra "Minha banca" no lugar de "Vender". */
export const TEM_BANCA = "agora:mercado:banca";

/** O cabeçalho muda para quem tem conta: Pedidos e Portal no lugar de Entrar. No celular, o que não cabe mora num menu. */
export function cabecalho() {
  const e = document.getElementById("m-entrar"), nav = document.querySelector(".m-topo .navegacao"), aqui = location.pathname;
  if (e && temConta) e.replaceWith(dom(h("a", { class: "so-largo", href: "/meus-pedidos.html", "aria-current": /meus-pedidos/.test(aqui) ? "page" : null }, "Pedidos")), dom(h("a", { class: "so-largo", href: "/portal.html" }, "Portal")));
  if (!nav) return;
  const vender = guarda.ler(TEM_BANCA) && temConta ? ["Minha banca", "/minha-banca.html"] : ["Vender no Mercado", "/vender"];
  const itens = temConta ? [vender, ["Meus pedidos", "/meus-pedidos.html"], ["Salvos", "/mercado?ver=salvos"], ["Portal", "/portal.html"]] : [["Entrar", "/entrar.html"], vender, ["Encontrar um pedido", "/meus-pedidos.html"]];
  const lista = dom(h("div", { id: "m-menu", hidden: true }, itens.map(([t, u]) => h("a", { href: u, class: u === "/entrar.html" ? "so-mini" : null, "aria-current": aqui === u ? "page" : null }, t))));
  const botao = dom(h("button", { type: "button", "aria-expanded": "false", "aria-controls": "m-menu", "aria-label": temConta ? "Sua conta" : "Menu", onclick: () => abre(lista.hidden) }, ic(temConta ? "pessoa" : "menu")));
  const abre = (/** @type {boolean} */ sim) => { lista.hidden = !sim; botao.setAttribute("aria-expanded", String(sim)); };
  const menu = dom(h("div", { class: "menu-m" }));
  menu.append(botao, lista);
  nav.append(menu);
  document.addEventListener("click", (x) => { if (!menu.contains(/** @type {Node} */ (x.target))) abre(false); });
  menu.addEventListener("focusout", (x) => { if (x.relatedTarget && !menu.contains(/** @type {Node} */ (x.relatedTarget))) abre(false); });
  menu.addEventListener("keydown", (x) => { if (x.key === "Escape" && !lista.hidden) { abre(false); botao.focus(); } });
}

export const campo = (id, rotulo, attrs = {}, { ajuda = "", classe = "", valor = "", tag = "input" } = {}) => h("div", { class: `campo ${classe}` }, h("label", { for: id }, rotulo),
  tag === "textarea" ? h("textarea", { id, name: id, "aria-describedby": ajuda ? `${id}-ajuda` : null, ...attrs }, valor) : h(tag, { id, name: id, type: "text", value: valor || null, "aria-describedby": ajuda ? `${id}-ajuda` : null, ...attrs }), ajuda ? h("p", { class: "ajuda", id: `${id}-ajuda` }, ajuda) : null);
export const seletor = (id, rotulo, opcoes, valor, { classe = "", ajuda = "", ...attrs } = /** @type {Record<string, any>} */ ({})) => h("div", { class: `campo ${classe}` }, h("label", { for: id }, rotulo),
  h("select", { id, name: id, ...attrs }, Object.entries(opcoes).map(([v, t]) => h("option", { value: v, selected: String(valor ?? "") === v }, t))), ajuda ? h("p", { class: "ajuda" }, ajuda) : null);
/** Opções de marcar uma só: [valor, nome, explicação, ícone]. A bolinha à vista mostra que dá para escolher. */
export const escolhas = (nome, opcoes, valor, attrs = {}) => h("div", { class: "escolhas" }, opcoes.map(([v, t, d, i]) => h("label", { class: "escolha" }, h("input", { type: "radio", name: nome, value: v, checked: v === valor, ...attrs }), h("span", null, h("b", null, t), d), i ? ic(i) : null)));

export const mascaraCpf = (v) => v.replace(/\D/g, "").slice(0, 11).replace(/(\d{3})(\d)/, "$1.$2").replace(/(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/(\d{3})(\d{1,2})$/, (m, a, b, o) => o > 7 ? `${a}-${b}` : m);
export const mascaraCep = (v) => v.replace(/\D/g, "").slice(0, 8).replace(/(\d{5})(\d)/, "$1-$2");
export const UFS = Object.fromEntries(["", ..."AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ")].map((u) => [u, u || "UF"]));

/** Acha o primeiro campo com problema dentro de onde, explica no formulário e leva o foco a ele. true quando está tudo certo. */
export function conferir(form, onde = form) {
  const e = form.querySelector(".aviso-form"), diz = (t) => { if (e) e.textContent = t; };
  e?.replaceChildren();
  if (onde.querySelector('[aria-busy="true"]')) { diz("Espere o envio terminar."); return false; }
  for (const c of form.querySelectorAll("[aria-invalid]")) c.removeAttribute("aria-invalid");
  // O navegador só cobra o tamanho mínimo do que foi digitado agora; um rascunho recuperado passaria curto.
  const curto = (c) => c.minLength > 0 && c.value !== "" && c.value.trim().length < c.minLength;
  const ruim = [...form.elements].find((c) => onde.contains(c) && c.willValidate && (curto(c) || !c.checkValidity()));
  if (!ruim) return true;
  ruim.dispatchEvent(new Event("mostrar", { bubbles: true })); // num formulário em partes, abre a parte dele
  ruim.setAttribute("aria-invalid", "true");
  const nome = form.querySelector(`label[for="${ruim.id}"]`)?.textContent ?? "";
  diz(ruim.dataset.erro ?? (ruim.validity.valueMissing ? `Falta preencher: ${nome.replace(/ \(.*$/, "").toLowerCase()}.` : curto(ruim) ? `${nome}: escreva um pouco mais.` : `Confira: ${nome.toLowerCase()}.`));
  ruim.focus();
  return false;
}

/** Liga um formulário: trava o botão, mostra o erro no próprio formulário e devolve o foco. */
export function ligar(form, enviar) {
  form.noValidate = true;
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = /** @type {HTMLButtonElement | null} */ (form.querySelector("button[type=submit]"));
    const e = form.querySelector(".aviso-form");
    if (b?.disabled || !conferir(form)) return;
    if (b) b.disabled = true;
    try { await enviar(Object.fromEntries(new FormData(form)), form); } catch (x) { if (e) { e.textContent = x.message; e.scrollIntoView({ block: "nearest" }); } else toast(x.message, "erro"); } finally { if (b) b.disabled = false; }
  });
}

/** Diálogo com formulário. enviar recebe os campos; se não lançar erro, o diálogo fecha. */
export function dialogo(titulo, corpo, { botao = "Enviar", enviar, cancelar = "Voltar", perigo = false } = /** @type {any} */ ({})) {
  const d = /** @type {HTMLDialogElement} */ (dom(h("dialog", { "aria-labelledby": "dlg-t", "data-clarity-mask": "true" }, h("form", null, h("h2", { id: "dlg-t" }, titulo), corpo, h("p", { class: "aviso-form", role: "alert" }),
    h("div", { class: "m-acoes" }, enviar ? h("button", { class: `btn${perigo ? " btn-perigo" : ""}`, type: "submit" }, botao) : null, h("button", { class: "btn btn-linha", type: "button", onclick: () => d.close() }, cancelar))))));
  document.body.append(d);
  d.addEventListener("close", () => d.remove());
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); });
  if (enviar) ligar(d.querySelector("form"), async (v, f) => { await enviar(v, f); d.close(); });
  d.showModal();
  return d;
}

/** Reduz a foto no próprio aparelho: a grande (1600 px) e a do cartão (640 px), em JPEG. */
export async function reduzir(arquivo) {
  if (!/^image\//.test(arquivo.type)) throw new Error("Envie uma foto (JPG, PNG ou WebP).");
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error("Esta foto não abre neste aparelho. Envie em JPG ou PNG."); });
    if (Math.max(img.naturalWidth, img.naturalHeight) < 600) toast("A foto é pequena e pode ficar borrada. Se tiver uma maior, troque.");
    return await Promise.all([1600, 640].map((max) => new Promise((ok, ruim) => {
      const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement("canvas");
      c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
      const x = c.getContext("2d");
      if (!x) return ruim(new Error("Não deu para ler a foto."));
      x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b ? ok(b) : ruim(new Error("Não deu para ler a foto.")), "image/jpeg", .84);
    })));
  } finally { URL.revokeObjectURL(url); }
}

export async function partilhar(titulo) {
  const url = document.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? location.href;
  if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ title: titulo, url }).catch(() => {}); return; }
  await navigator.clipboard.writeText(url).then(() => toast("Link copiado."), () => toast(url));
}
export { MOCK, toast };
