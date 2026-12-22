// @ts-check
// O Mercado aberto a todos: início, busca e categorias, anúncio, banca e salvos (mercado.html).
// O servidor já entrega a tela montada (netlify/edge-functions/mercado.ts); aqui ela ganha vida.
import { cabecalho, campo, dialogo, escolhas, listaDeSalvos, marcarSalvos, partilhar, rpc, salvar, temConta, toast } from "./mercado-base.js";
import { carregar, existe, foto, h, montar, rotaDe, seo, vBarra, vCompra, vista, vVendedor } from "./mercado-vistas.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
const r = rotaDe(location.pathname, location.search);
/** @type {any} */ let d = null;
/** @type {any} */ const e = { qtd: 1 };
const guardado = document.getElementById("dados");
const TERMO = "agora:mercado:termo";

function cabeca() {
  const s = seo(r, d);
  document.title = s.titulo;
  document.querySelector('link[rel="canonical"]')?.setAttribute("href", s.url);
  document.querySelector('meta[name="description"]')?.setAttribute("content", s.descricao);
}

function compra() {
  const q = document.getElementById("compra"), b = document.getElementById("barra");
  if (!q || !b) return;
  const foco = /** @type {HTMLElement | null} */ (document.activeElement), a = foco?.dataset?.a, v = foco?.dataset?.v;
  const rola = q.querySelector(".dias")?.scrollTop ?? 0;
  montar(q, vCompra(d, e));
  montar(b, vBarra(d, e));
  const dias = q.querySelector(".dias");
  if (dias) dias.scrollTop = rola;
  if (a && v) /** @type {HTMLElement | null} */ (q.querySelector(`[data-a="${a}"][data-v="${CSS.escape(v)}"]`))?.focus({ preventScroll: true });
}

async function anuncio() {
  let termo = "";
  try { const t = JSON.parse(sessionStorage.getItem(TERMO) ?? "null"); if (t?.slug === r.slug) termo = t.q; sessionStorage.removeItem(TERMO); } catch { /* sem armazenamento */ }
  if (!d.minha) rpc("mercado_registrar", { p_evento: "abriu", p_slug: r.slug, p_termo: termo || null }).catch(() => {});
  if (d.tipo !== "hora") return;
  e.dias = await rpc("mercado_horarios", { p_slug: r.slug }).catch(() => []);
  e.dia = e.dias[0]?.dia;
  compra();
}

const acoes = {
  salvar(b) {
    const slug = b.dataset.v, l = [d, ...["itens", "recomendados", "com_horario", "novidades", "anuncios", "parecidos"].flatMap((k) => d?.[k] ?? []), ...(Array.isArray(d) ? d : [])];
    toast(salvar(slug, l.find((x) => x?.slug === slug)) ? "Salvo. Fica em Salvos, no alto da página." : "Tirado dos salvos.");
  },
  foto(b) {
    const i = document.querySelector("#foto-grande img");
    i?.setAttribute("src", foto(b.dataset.v));
    for (const x of document.querySelectorAll(".minis button")) x.setAttribute("aria-pressed", String(x === b));
  },
  // No celular os filtros ficam fechados; abertos, valem só no "Ver anúncios", para escolher mais de um de uma vez.
  filtrar(b) { b.setAttribute("aria-expanded", String(b.form.classList.toggle("aberto"))); },
  dia(b) { e.dia = b.dataset.v; e.inicio = null; compra(); },
  hora(b) { e.inicio = b.dataset.v; compra(); },
  descer() { document.getElementById("compra")?.scrollIntoView({ block: "center" }); },
  comprar() {
    const p = new URLSearchParams({ a: d.slug });
    if (e.inicio) p.set("i", e.inicio);
    if (e.qtd > 1) p.set("n", e.qtd);
    location.href = `/comprar.html?${p}${new URLSearchParams(location.search).has("mock") ? "&mock=1" : ""}`;
  },
  partilhar() { partilhar(document.title); },
  perguntar() {
    dialogo(`Perguntar a ${d.quem.nome}`, [h("p", { class: "medio pq" }, "A resposta chega no seu e-mail e aparece neste anúncio, sem o seu nome."),
      campo("texto", "Sua pergunta", { rows: 4, maxlength: 600, minlength: 5, required: true }, { tag: "textarea" }),
      temConta ? null : campo("email", "Seu e-mail", { type: "email", autocomplete: "email", maxlength: 160, required: true })],
    { botao: "Enviar a pergunta", enviar: async (v) => { await rpc("mercado_perguntar", { p_slug: d.slug, p_texto: v.texto, p_email: v.email ?? null }); toast("Pergunta enviada."); } });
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
  // Leva a busca até o anúncio, para quem vende saber o que as pessoas procuravam (sem saber quem).
  const a = /** @type {HTMLElement | null} */ (alvo.closest("a[data-slug]"));
  if (a && r.filtros.q) try { sessionStorage.setItem(TERMO, JSON.stringify({ slug: a.dataset.slug, q: r.filtros.q })); } catch { /* sem armazenamento */ }
});
app.addEventListener("change", (ev) => {
  const c = /** @type {HTMLSelectElement} */ (ev.target);
  if (c.dataset.a === "qtd") e.qtd = Number(c.value);
  if (c.form?.dataset.f === "filtros" && !c.form.classList.contains("aberto")) c.form.requestSubmit();
});
app.addEventListener("submit", (ev) => {
  const f = /** @type {HTMLFormElement} */ (ev.target);
  if (!f.dataset.f) return;
  ev.preventDefault();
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
  if (r.tipo === "anuncio" && existe(r, d)) await anuncio();
}
cabecalho();
iniciar();
