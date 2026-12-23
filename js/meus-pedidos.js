// @ts-check
// Meus pedidos: a lista de quem tem conta e, para quem comprou sem conta, o reenvio dos links por e-mail.
import { cabecalho, campo, ligar, MOCK, rpc, sessao } from "./mercado-base.js";
import { capa, CATEGORIAS, dataCurta, h, montar, quando, reais } from "./mercado-vistas.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
const link = (k) => `/pedido.html${MOCK ? "?mock=1" : ""}#t=${k.codigo}`;
const SITUACAO = { aguardando: ["Falta pagar", "pede"], pago: ["Em preparo", ""], enviado: ["A caminho", "pede"], entregue: ["Entregue", "pede"], problema: ["Com a equipe", "ruim"], concluido: ["Concluído", "bom"], cancelado: ["Cancelado", ""], devolvido: ["Devolvido", ""] };
const situacao = (k) => k.status === "pago" && k.tipo === "hora" ? (new Date(k.inicio) > new Date() ? ["Marcado", "bom"] : ["Confirme o encontro", "pede"]) : k.status === "concluido" && !k.avaliado ? ["Falta avaliar", "pede"] : SITUACAO[k.status];

const buscar = () => h("section", { class: "caixa pilha par-largo" }, h("div", null, h("h2", null, "Comprou sem conta?"), h("p", { class: "medio" }, "Escreva o e-mail da compra e mandamos os links dos seus pedidos dos últimos 12 meses.")),
  h("form", { class: "pilha", id: "f-reenviar" }, campo("email", "E-mail da compra", { type: "email", autocomplete: "email", required: true, maxlength: 160 }), h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn", type: "submit" }, "Mandar os links")));

function tela(l) {
  montar(app, h("div", { class: "m-larg m-sec pilha", style: "gap:2rem" }, h("h1", null, l ? "Meus pedidos" : "Encontrar um pedido"),
    l?.length ? h("ul", { class: "linhas" }, l.map((k) => { const [t, c] = situacao(k); return h("li", null, h("a", { class: "item-compra", style: "color:inherit;text-decoration:none", href: link(k) }, h("span", { class: "capa" }, capa({ foto: k.foto, categoria: CATEGORIAS.find((x) => x.arte === k.arte)?.slug })), h("span", null, h("b", null, k.titulo), h("br"), h("span", { class: "medio pq" }, `${k.banca}. ${k.inicio && k.status === "pago" ? quando(k.inicio) : dataCurta(k.criado_em)}`))),
      k.novas ? h("span", { class: "bolha", "aria-label": `${k.novas} mensagens novas` }, String(k.novas)) : null, h("span", { class: `estado ${c}` }, t), h("b", null, reais(k.total)), h("a", { class: "btn btn-linha btn-pequeno", href: link(k) }, "Abrir")); }))
      : l ? h("div", { class: "vazio" }, h("p", null, "Quando você comprar algo no Mercado, o pedido aparece aqui."), h("a", { class: "btn", href: "/mercado" }, "Ver o Mercado")) : h("p", null, h("a", { href: "/entrar.html?volta=meus-pedidos.html" }, "Entre na sua conta"), " para ver tudo o que você comprou com ela."),
    buscar()));
  ligar(document.getElementById("f-reenviar"), async (v, f) => { await rpc("pedidos_reenviar", { p_email: v.email }); montar(f, h("p", { class: "ok", role: "status" }, "Se houver pedidos com este e-mail, os links chegam em alguns minutos. Olhe também a caixa de spam.")); });
}

cabecalho();
try { tela(await sessao() ? await rpc("meus_pedidos") : null); } catch (e) { montar(app, h("div", { class: "m-larg m-sec" }, h("p", { class: "aviso-form" }, e.message))); }
