// @ts-check
// O Mercado aberto a todos: início, busca e categorias, anúncio, banca e salvos (mercado.html).
// O servidor já entrega a tela montada (netlify/edge-functions/mercado.ts); aqui ela ganha vida.
import { cabecalho, campo, CEP, dialogo, escolhas, funcao, listaDeSalvos, marcarSalvos, mascaraCep, memoria, partilhar, rpc, salvar, seletor, sessao, temConta, toast } from "./mercado-base.js";
import { alturaDaFoto, CAPA_GRANDE, carregar, escolha, existe, fotoGrande, fotoLeve, h, linkAnuncio, montar, rotaDe, SEM_ENTREGA, seo, vBarra, vCompra, vista, vProxima, vVendedor } from "./mercado-vistas.js";
import { leque } from "./mercado-destaques.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
const r = rotaDe(location.pathname, location.search);
/** @type {any} */ let d = null;
/** @type {any} */ const e = { qtd: 1 };
const guardado = document.getElementById("dados");
const TERMO = "agora:mercado:termo";

// A foto cortada vem do Netlify; se ele falhar, vale o arquivo inteiro (o src).
const inteira = (i) => { i.removeAttribute("srcset"); i.removeAttribute("sizes"); };
addEventListener("error", (ev) => { if (ev.target instanceof HTMLImageElement && ev.target.srcset) inteira(ev.target); }, true);
for (const i of document.querySelectorAll("img[srcset]")) if (/** @type {HTMLImageElement} */ (i).complete && !(/** @type {HTMLImageElement} */ (i).naturalWidth)) inteira(i);

function cabeca() {
  const s = seo(r, d);
  document.title = s.titulo;
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", s.url);
  document.querySelector('meta[name="description"]')?.setAttribute("content", s.descricao);
}

function compra() {
  const q = document.getElementById("compra"), b = document.getElementById("barra");
  if (!q || !b) return;
  const foco = /** @type {HTMLElement | null} */ (document.activeElement), a = foco?.dataset?.a, v = foco?.dataset?.v, id = q.contains(foco) ? foco?.id : "";
  const rola = q.querySelector(".dias")?.scrollLeft ?? 0;
  montar(q, vCompra(d, e));
  montar(b, vBarra(d, e));
  const dias = q.querySelector(".dias");
  if (dias) dias.scrollLeft = rola;
  if (id) document.getElementById(id)?.focus({ preventScroll: true });
  else if (a && v) /** @type {HTMLElement | null} */ (q.querySelector(`[data-a="${a}"][data-v="${CSS.escape(v)}"]`))?.focus({ preventScroll: true });
}

/** Quanto custa mandar este anúncio para o CEP digitado. */
async function calcular() {
  const cep = e.cep, qtd = e.qtd, sku = d.encomenda ? escolha(d, e).sku : undefined, atual = () => cep === e.cep && qtd === e.qtd && (!sku || sku === escolha(d, e).sku);
  if (cep.replace(/\D/g, "").length !== 8) { Object.assign(e, { envios: null, freteErro: "Confira o CEP: são 8 números." }); compra(); return; }
  Object.assign(e, { calculando: true, freteErro: "" });
  compra();
  try {
    const { opcoes } = await funcao({ acao: "frete", anuncio: d.slug, cep, quantidade: qtd, sku });
    if (!atual()) return;
    memoria.por(CEP, cep);
    Object.assign(e, { envios: opcoes, freteErro: opcoes.length ? "" : SEM_ENTREGA });
  } catch (x) { if (!atual()) return; Object.assign(e, { envios: null, freteErro: x.message }); }
  e.calculando = false;
  compra();
}

/** Na página da banca: o primeiro horário livre do que ela atende com hora marcada. */
async function proxima() {
  const alvo = document.getElementById("proxima"), a = d.anuncios.find((/** @type {any} */ x) => x.tipo === "hora");
  if (!alvo || !a) return;
  const inicio = (await rpc("mercado_horarios", { p_slug: a.slug }).catch(() => []))[0]?.horas[0]?.inicio;
  if (inicio) { montar(alvo, vProxima(a, inicio)); alvo.hidden = false; }
}

async function anuncio() {
  let termo = "";
  try { const t = JSON.parse(sessionStorage.getItem(TERMO) ?? "null"); if (t?.slug === r.slug) termo = t.q; sessionStorage.removeItem(TERMO); } catch { /* sem armazenamento */ }
  if (!d.minha) rpc("mercado_registrar", { p_evento: "abriu", p_slug: r.slug, p_termo: termo || null }).catch(() => {});
  if (d.por_cep && !d.esgotado) { e.cep = memoria.ler(CEP) ?? ""; if (e.cep) await calcular(); }
  if (d.tipo !== "hora") return;
  e.dias = await rpc("mercado_horarios", { p_slug: r.slug }).catch(() => []);
  e.dia = e.dias[0]?.dia;
  compra();
}

/** Põe outra foto no quadro grande. @param {string} f */
function mostrar(f) {
  const i = document.querySelector("#foto-grande img"), leve = fotoLeve(f, CAPA_GRANDE.larguras, alturaDaFoto(d));
  if (leve) i?.setAttribute("srcset", leve); else i?.removeAttribute("srcset");
  i?.setAttribute("src", fotoGrande(f));
  for (const x of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll(".minis button"))) x.setAttribute("aria-pressed", String(x.dataset.v === f));
}
/** A mesma estampa em outro modelo, sem sair da página: o endereço, as fotos, o preço, as cores e os tamanhos mudam. @param {string} slug */
async function trocarModelo(slug) {
  const novo = await rpc("mercado_anuncio", { p_slug: slug }).catch(() => null);
  if (!novo || novo.encerrado) { location.href = linkAnuncio(slug); return; }
  d = novo;
  r.slug = slug;
  // A cor, o tamanho e a quantidade continuam, se este modelo tiver.
  if (!d.variantes?.some((/** @type {any} */ x) => x.cor === e.cor && x.tem)) delete e.cor;
  Object.assign(e, { envios: null, freteErro: "", falta: false });
  const p = new URLSearchParams(location.search), limpo = location.pathname.startsWith("/mercado/");
  if (!limpo) p.set("v", slug);
  history.replaceState(null, "", `${limpo ? linkAnuncio(slug) : location.pathname}${p.size ? `?${p}` : ""}`);
  montar(app, vista(r, d));
  compra();
  cabeca();
  marcarSalvos();
  const f = e.cor && escolha(d, e).cores.find((/** @type {any} */ c) => c.nome === e.cor)?.foto;
  if (f) mostrar(f);
  /** @type {HTMLElement | null} */ (document.querySelector('.modelo[aria-current="true"]'))?.focus({ preventScroll: true });
  await anuncio();
}
/** Outra cor ou outro tamanho: a quantidade cabe no que há, e o envio já calculado acompanha (na encomenda, ele muda com a peça). */
function escolheu() {
  const antes = e.qtd ?? 1, ha = d.encomenda ? antes : escolha(d, e).v?.qtd ?? antes;
  Object.assign(e, { falta: false, qtd: Math.min(antes, ha) });
  compra();
  if (e.envios && (d.encomenda || e.qtd !== antes)) calcular();
}

const acoes = {
  salvar(b) {
    const slug = b.dataset.v, l = [d, ...["itens", "recomendados", "com_horario", "novidades", "anuncios", "parecidos"].flatMap((k) => d?.[k] ?? []), ...(Array.isArray(d) ? d : [])];
    toast(salvar(slug, l.find((x) => x?.slug === slug)) ? "Salvo. Fica em Salvos, no alto da página." : "Tirado dos salvos.");
  },
  foto(b) { mostrar(b.dataset.v); },
  cor(b) {
    e.cor = b.dataset.v;
    const f = escolha(d, e).cores.find((/** @type {any} */ c) => c.nome === e.cor)?.foto;
    if (f) mostrar(f);
    escolheu();
  },
  tamanho(b) { e.tamanho = b.dataset.v; escolheu(); },
  // No celular os filtros ficam fechados; abertos, valem só no "Ver anúncios", para escolher mais de um de uma vez.
  filtrar(b) { b.setAttribute("aria-expanded", String(b.form.classList.toggle("aberto"))); },
  dia(b) { e.dia = b.dataset.v; e.inicio = null; compra(); },
  rolar(b) { const f = b.closest("fieldset")?.querySelector(".dias"); f?.scrollBy({ left: Number(b.dataset.v) * f.clientWidth * .85, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); },
  hora(b) { e.inicio = b.dataset.v; compra(); },
  descer() { document.getElementById("compra")?.scrollIntoView({ block: "center" }); },
  comprar() {
    if (d.minha) { toast("Este anúncio é da sua banca. Para testar a compra, use outra conta."); return; }
    if (d.previa) { toast("Esta é uma prévia. A compra abre quando o anúncio for ao ar."); return; }
    // Falta a hora: diz isso junto dos horários e leva o foco ao primeiro.
    if (d.tipo === "hora" && !e.inicio) { e.falta = true; compra(); /** @type {HTMLElement | null} */ (document.querySelector("#compra .hora"))?.focus(); return; }
    const peca = d.variantes ? escolha(d, e).v : null;
    if (d.variantes && !peca) { e.falta = true; compra(); /** @type {HTMLElement | null} */ (document.querySelector('#compra [data-a="tamanho"]:not(:disabled)'))?.focus(); return; }
    const p = new URLSearchParams({ a: d.slug });
    if (peca) p.set("s", peca.sku);
    if (e.inicio) p.set("i", e.inicio);
    if (e.qtd > 1) p.set("n", e.qtd);
    location.href = `/comprar.html?${p}${new URLSearchParams(location.search).has("mock") ? "&mock=1" : ""}`;
  },
  partilhar() { partilhar(document.title); },
  // Na página da banca, a pergunta é sobre um dos anúncios dela.
  perguntar() {
    const varios = r.tipo === "banca" ? d.anuncios : null;
    dialogo(`Perguntar a ${varios ? d.nome : d.quem.nome}`, [h("p", { class: "medio pq" }, `A resposta chega no seu e-mail e aparece ${varios ? "no" : "neste"} anúncio, sem o seu nome.`),
      varios?.length > 1 ? seletor("anuncio", "Sobre qual anúncio", Object.fromEntries(varios.map((x) => [x.slug, x.titulo])), varios[0].slug) : null,
      campo("texto", "Sua pergunta", { rows: 4, maxlength: 600, minlength: 5, required: true }, { tag: "textarea" }),
      temConta ? null : campo("email", "Seu e-mail", { type: "email", autocomplete: "email", maxlength: 160, required: true })],
    { botao: "Enviar a pergunta", enviar: async (v) => { await rpc("mercado_perguntar", { p_slug: varios ? v.anuncio ?? varios[0].slug : d.slug, p_texto: v.texto, p_email: v.email ?? null }); toast("Pergunta enviada."); } });
  },
  denunciar() {
    dialogo("Denunciar este anúncio", [h("p", { class: "medio pq" }, "A equipe lê todas as denúncias e pode tirar o anúncio do ar. Quem vende não sabe quem avisou."),
      escolhas("motivo", [["promessa", "Promete cura ou resultado", ""], ["golpe", "Parece golpe", ""], ["proibido", "Item proibido", ""], ["copia", "Usa foto ou texto de outra pessoa", ""], ["ofensa", "É ofensivo", ""], ["outro", "Outro motivo", ""]], "promessa"),
      campo("texto", "Conte mais (opcional)", { rows: 3, maxlength: 1500 }, { tag: "textarea" })],
    { botao: "Enviar a denúncia", enviar: async (v) => { await rpc("mercado_denunciar", { p_slug: d.slug, p_motivo: v.motivo, p_texto: v.texto }); toast("Denúncia recebida. Obrigado por avisar."); } });
  },
};

app.addEventListener("click", (ev) => {
  const alvo = /** @type {HTMLElement} */ (ev.target);
  const b = /** @type {HTMLButtonElement | null} */ (alvo.closest("[data-a]"));
  if (b && b.localName === "button" && !b.disabled) return acoes[b.dataset.a ?? ""]?.(b);
  if (b?.dataset.a === "modelo" && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) { ev.preventDefault(); if (b.dataset.v !== d.slug) trocarModelo(b.dataset.v ?? ""); return; }
  // Leva a busca até o anúncio, para quem vende saber o que as pessoas procuravam (sem saber quem).
  const a = /** @type {HTMLElement | null} */ (alvo.closest("a[data-slug]"));
  // Voltar leva à página de onde a pessoa veio; quem chegou por um link de fora vai para o Mercado.
  if (b?.dataset.a === "voltar" && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && history.length > 1 && document.referrer.startsWith(`${location.origin}/`)) { ev.preventDefault(); history.back(); return; }
  if (a && r.filtros.q) try { sessionStorage.setItem(TERMO, JSON.stringify({ slug: a.dataset.slug, q: r.filtros.q })); } catch { /* sem armazenamento */ }
});
app.addEventListener("change", (ev) => {
  const c = /** @type {HTMLSelectElement} */ (ev.target);
  if (c.dataset.a === "qtd") { e.qtd = Number(c.value); if (e.envios) calcular(); }
  if (c.form?.dataset.f === "filtros" && !c.form.classList.contains("aberto")) c.form.requestSubmit();
});
app.addEventListener("input", (ev) => {
  const c = /** @type {HTMLInputElement} */ (ev.target);
  if (c.id === "frete-cep") e.cep = c.value = mascaraCep(c.value);
});
/** "Avise-me quando abrir": guarda o pedido e troca o formulário pela confirmação. @param {HTMLFormElement} f */
async function avisar(f) {
  const c = /** @type {HTMLInputElement} */ (f.querySelector("input")), b = /** @type {HTMLButtonElement} */ (f.querySelector("button")), email = c.value.trim();
  b.disabled = true;
  try {
    await rpc("mercado_esperar", { p_email: email, p_categoria: f.dataset.v || null });
    const ok = document.createElement("p");
    Object.assign(ok, { className: "avisado", tabIndex: -1, textContent: `Pronto. O aviso vai para ${email}.` });
    f.replaceWith(ok);
    ok.focus({ preventScroll: true });
  } catch (x) { f.querySelector(".aviso-form")?.replaceChildren(x.message); b.disabled = false; }
}
app.addEventListener("submit", (ev) => {
  const f = /** @type {HTMLFormElement} */ (ev.target);
  if (!f.dataset.f) return;
  ev.preventDefault();
  if (f.dataset.f === "avise") { avisar(f); return; }
  if (f.dataset.f === "frete") { if (!e.calculando) calcular(); return; }
  // Só o que foi preenchido vai para o endereço.
  const p = new URLSearchParams([...new FormData(f)].map(([k, v]) => [k, String(v).trim()]).filter(([k, v]) => v && !(k === "ordem" && v === "recomendados")));
  if (f.dataset.f === "busca" && !p.size) p.set("ver", "tudo");
  if (new URLSearchParams(location.search).has("mock")) p.set("mock", "1");
  location.href = f.getAttribute("action") + (p.size ? `?${p}` : "");
});
app.addEventListener("toggle", async (ev) => {
  const x = /** @type {HTMLDetailsElement} */ (ev.target);
  if (x.dataset.a !== "vendedor" || !x.open || x.dataset.lido) return;
  x.dataset.lido = "1";
  const alvo = x.querySelector("div");
  if (alvo) montar(alvo, vVendedor(await rpc("mercado_vendedor", { p_slug: x.dataset.v }).catch(() => null)));
}, true);

async function iniciar() {
  try {
    // A lista é sempre buscada de novo (é o que conta quem apareceu na busca); o resto vem pronto do servidor.
    if (guardado && !temConta && r.tipo !== "lista") d = JSON.parse(guardado.textContent ?? "null");
    else d = r.tipo === "salvos" ? await listaDeSalvos() : await carregar(r, rpc);
    montar(app, vista(r, d));
    cabeca();
  } catch (x) {
    if (!app.dataset.pronto) montar(app, h("div", { class: "m-larg m-sec" }, h("div", { class: "vazio" }, h("h1", null, "O Mercado não abriu"), h("p", null, x.message), h("button", { class: "btn", type: "button", onclick: () => location.reload() }, "Tentar de novo"))));
    return;
  }
  marcarSalvos();
  leque(document.querySelector(".mesa"));
  const espera = /** @type {HTMLInputElement | null} */ (document.getElementById("avise-email"));
  if (espera && temConta) sessao().then((s) => { espera.value ||= s?.user.email ?? ""; }).catch(() => {});
  if (r.tipo === "anuncio" && existe(r, d)) await anuncio();
  if (r.tipo === "banca" && existe(r, d)) await proxima();
}
cabecalho();
iniciar();
