// @ts-check
// A parte "Tamanhos e cores" do formulário de anúncio: quem vende toca no que tem e diz quantas peças há de cada um.
// O banco confere tudo de novo (anuncio_opcoes e anuncio_medidas, migration 20270106000000).
import { foto, h, montar, plural } from "./mercado-vistas.js";

const LETRAS = ["PP", "P", "M", "G", "GG", "XGG", "Único"];
const numeros = (/** @type {number} */ de, /** @type {number} */ ate) => Array.from({ length: (ate - de) / 2 + 1 }, (_, i) => String(de + i * 2));
/** Roupa vai por letra ou número; nas outras categorias (um anel, por exemplo), pelo número do aro. */
const sugestoes = (/** @type {string} */ c) => c === "roupas" ? [...LETRAS, ...numeros(36, 50)] : c === "arte-e-joias" ? [...numeros(12, 28), "Único"] : ["P", "M", "G", "Único"];
const CORES = { Preto: "#17171B", Branco: "#F7F5F0", Cru: "#E4D8BF", Cinza: "#8B8D93", Marrom: "#6A4530", Vinho: "#5E1628", Vermelho: "#B3222B", Rosa: "#DB93AC", Roxo: "#573579", Azul: "#22407C", Verde: "#2F5B3B", Dourado: "#C39A3D" };
/** O que medir em cada tipo de peça. */
const MEDIR = { cima: ["Blusa, camiseta ou manto", ["largura", "comprimento"]], vestido: ["Vestido", ["largura", "cintura", "comprimento"]], baixo: ["Calça ou saia", ["cintura", "quadril", "comprimento"]] };
export const MEDIDAS = { largura: "Largura", cintura: "Cintura", quadril: "Quadril", comprimento: "Comprimento" };

const par = (/** @type {string | null} */ cor, /** @type {string | null} */ tam) => `${cor ?? ""}|${tam ?? ""}`;
const limpo = (/** @type {string} */ t) => t.replace(/[|\s]+/g, " ").trim();
const igual = (/** @type {string} */ a, /** @type {string} */ b) => a.toLowerCase() === b.toLowerCase();
/** Do menor para o maior: letras, números e, no fim, os que a pessoa escreveu. @param {string[]} l */
const emOrdem = (l) => { const peso = (/** @type {string} */ t) => LETRAS.includes(t) ? LETRAS.indexOf(t) : /^\d+$/.test(t) ? 100 + Number(t) : 1e6; return [...l].sort((a, b) => peso(a) - peso(b)); };

/** Põe em x o que o anúncio já tem, no formato da tela. @param {any} x */
export function abrirOpcoes(x) {
  if (x.op) return;
  const l = x.variantes ?? [], unicos = (/** @type {string} */ k) => [...new Set(l.map((/** @type {any} */ v) => v[k]).filter(Boolean))];
  x.op = {
    tams: unicos("tamanho"), cores: unicos("cor").map((nome) => { const v = l.find((/** @type {any} */ y) => y.cor === nome); return { nome, hex: v.hex ?? null, foto: v.foto ?? null }; }),
    qtd: Object.fromEntries(l.map((/** @type {any} */ v) => [par(v.cor, v.tamanho), String(v.qtd ?? "")])),
    med: Object.fromEntries((x.medidas ?? []).map((/** @type {any} */ m) => [m.tamanho, Object.fromEntries(Object.entries(m).filter(([k]) => k !== "tamanho").map(([k, n]) => [k, String(n).replace(".", ",")]))])),
    peca: x.medidas?.some((/** @type {any} */ m) => m.quadril) ? "baixo" : x.medidas?.some((/** @type {any} */ m) => m.cintura) ? "vestido" : "cima",
  };
  x.dividir = l.length > 0;
}
/** Roupa sempre tem tamanho; nas outras categorias, só se a pessoa quiser. @param {any} x */
export const temOpcoes = (x) => x.tipo === "produto" && (x.categoria === "roupas" || Boolean(x.dividir));
const pares = (/** @type {any} */ op) => (op.cores.length ? op.cores : [null]).flatMap((/** @type {any} */ c) => (op.tams.length ? emOrdem(op.tams) : [null]).map((t) => ({ c, t }))).filter((/** @type {any} */ y) => y.c || y.t);
/** O que vai para o banco. A foto só vale se ainda estiver no anúncio. @param {any} x @param {string[]} imagens */
export const opcoesDe = (x, imagens) => { const l = pares(x.op).map((/** @type {any} */ { c, t }) => ({ cor: c?.nome ?? null, hex: c?.hex ?? null, tamanho: t, qtd: x.op.qtd[par(c?.nome, t)] || "0", foto: imagens.includes(c?.foto) ? c.foto : null })); return l.length ? l : null; };
export const totalDe = (/** @type {any} */ x) => pares(x.op).reduce((/** @type {number} */ s, /** @type {any} */ { c, t }) => s + (Number(x.op.qtd[par(c?.nome, t)]) || 0), 0);
/** @param {any} x */
export const medidasDe = (x) => { const quais = MEDIR[/** @type {keyof typeof MEDIR} */ (x.op.peca)][1]; const l = emOrdem(x.op.tams).map((t) => ({ tamanho: t, ...Object.fromEntries(/** @type {string[]} */ (quais).map((k) => [k, String(x.op.med[t]?.[k] ?? "").replace(",", ".")]).filter(([, n]) => n)) })).filter((m) => Object.keys(m).length > 1); return l.length ? l : null; };

/**
 * Desenha a parte. exige: anúncio que ainda não foi ao ar precisa de pelo menos uma peça.
 * @param {HTMLElement} alvo @param {any} x @param {string[]} imagens @param {{ mudou: () => void, exige: boolean }} o
 */
export function desenhaOpcoes(alvo, x, imagens, { mudou, exige }) {
  const op = x.op, chip = (/** @type {string} */ texto, /** @type {boolean} */ sim, /** @type {() => void} */ aoTocar, /** @type {string | null} */ hex = null) =>
    h("button", { class: "chip", type: "button", "data-item": texto, "aria-pressed": String(sim), onclick: aoTocar }, hex ? h("i", { class: "bola", style: `--c:${hex}` }) : null, texto);
  /** Redesenha e devolve o foco ao mesmo botão. */
  const refaz = (/** @type {string} */ foco = "") => { desenhaOpcoes(alvo, x, imagens, { mudou, exige }); mudou(); if (foco) /** @type {HTMLElement | null} */ (alvo.querySelector(foco))?.focus({ preventScroll: true }); };
  const item = (/** @type {string} */ t) => `[data-item="${CSS.escape(t)}"]`;
  const trocaTam = (/** @type {string} */ t) => { op.tams = op.tams.includes(t) ? op.tams.filter((/** @type {string} */ y) => y !== t) : [...op.tams, t]; refaz(item(t)); };
  const trocaCor = (/** @type {string} */ nome, /** @type {string | null} */ hex) => { op.cores = op.cores.some((/** @type {any} */ c) => c.nome === nome) ? op.cores.filter((/** @type {any} */ c) => c.nome !== nome) : [...op.cores, { nome, hex, foto: null }]; refaz(item(nome)); };
  const deTam = sugestoes(x.categoria), tams = [...deTam, ...op.tams.filter((/** @type {string} */ t) => !deTam.includes(t))];
  const nomesCor = Object.keys(CORES), deFora = op.cores.filter((/** @type {any} */ c) => !nomesCor.includes(c.nome));
  /** Escrever e sair do campo já põe: ninguém perde o que digitou por não ver o botão. */
  const novoTam = () => { const c = /** @type {HTMLInputElement} */ (alvo.querySelector("#o-tam")), t = limpo(c.value); if (!t) return; const ja = tams.find((y) => igual(y, t)) ?? t; if (!op.tams.includes(ja)) op.tams.push(ja); refaz("#o-tam"); };
  const novaCor = () => { const c = /** @type {HTMLInputElement} */ (alvo.querySelector("#o-cor")), t = limpo(c.value); if (!t) { c.focus(); return; } const ja = nomesCor.find((y) => igual(y, t)) ?? op.cores.find((/** @type {any} */ y) => igual(y.nome, t))?.nome ?? t;
    if (!op.cores.some((/** @type {any} */ y) => y.nome === ja)) op.cores.push({ nome: ja, hex: CORES[/** @type {keyof typeof CORES} */ (ja)] ?? /** @type {HTMLInputElement} */ (alvo.querySelector("#o-hex")).value, foto: null }); refaz("#o-cor"); };
  const enter = (/** @type {() => void} */ faz) => (/** @type {KeyboardEvent} */ e) => { if (e.key === "Enter") { e.preventDefault(); faz(); } };
  const l = pares(op), total = () => { const n = totalDe(x); return n ? `${plural(n, "peça", "peças")} no total.` : "Deixe vazio o que você não tem."; };
  const confere = () => { const c = /** @type {HTMLInputElement | null} */ (alvo.querySelector(".pecas-de input") ?? alvo.querySelector("#o-tam")); if (!c) return; const falta = !l.length || exige && !totalDe(x); c.setCustomValidity(falta ? "falta" : ""); if (falta) c.dataset.erro = l.length ? "Diga quantas peças você tem de cada um." : "Toque nos tamanhos ou nas cores que você tem."; else delete c.dataset.erro; };
  const quantas = (/** @type {any} */ c) => h("div", { class: "pecas-de" }, l.filter((/** @type {any} */ y) => y.c === c).map((/** @type {any} */ { t }) => { const k = par(c?.nome, t); return h("label", null, h("span", null, t ?? "Peças"),
    h("input", { type: "text", inputmode: "numeric", maxlength: 4, pattern: "\\d*", autocomplete: "off", placeholder: "0", value: op.qtd[k] || null, "aria-label": `Peças ${[c?.nome, t].filter(Boolean).join(", ")}`, oninput: (/** @type {any} */ e) => { op.qtd[k] = e.target.value.replace(/\D/g, ""); /** @type {HTMLElement} */ (alvo.querySelector(".conta-pecas")).textContent = total(); confere(); mudou(); } })); }));
  const fotoDa = (/** @type {any} */ c) => imagens.length > 1 && op.cores.length > 1 ? h("div", { class: "foto-cor", role: "group", "aria-label": `Foto da cor ${c.nome}` }, h("span", { class: "medio pq" }, "Foto:"), imagens.map((f, i) => h("button", { type: "button", "aria-pressed": String(c.foto === f), "aria-label": `Foto ${i + 1}`, "data-foto": `${c.nome}|${i}`, onclick: () => { c.foto = c.foto === f ? null : f; refaz(`[data-foto="${CSS.escape(`${c.nome}|${i}`)}"]`); } }, h("img", { src: foto(f, true), alt: "" })))) : null;
  const quais = /** @type {(keyof typeof MEDIDAS)[]} */ (MEDIR[/** @type {keyof typeof MEDIR} */ (op.peca)][1]);
  const aberto = /** @type {HTMLDetailsElement | null} */ (alvo.querySelector("details"))?.open ?? Boolean(x.medidas?.length);
  montar(alvo,
    h("fieldset", null, h("legend", null, "Tamanhos"), h("div", { class: "chips" }, tams.map((t) => chip(t, op.tams.includes(t), () => trocaTam(t)))),
      h("div", { class: "por-outro" }, h("input", { id: "o-tam", type: "text", maxlength: 16, placeholder: "Outro tamanho", "aria-label": "Outro tamanho", autocomplete: "off", onkeydown: enter(novoTam), onchange: novoTam }), h("button", { class: "btn btn-linha", type: "button", onclick: novoTam }, "Pôr"))),
    h("fieldset", null, h("legend", null, "Cores"), h("p", { class: "ajuda" }, "Uma cor só? Pode pular."), h("div", { class: "chips" }, nomesCor.map((n) => chip(n, op.cores.some((/** @type {any} */ c) => c.nome === n), () => trocaCor(n, CORES[/** @type {keyof typeof CORES} */ (n)]), CORES[/** @type {keyof typeof CORES} */ (n)])), deFora.map((/** @type {any} */ c) => chip(c.nome, true, () => trocaCor(c.nome, c.hex), c.hex))),
      h("div", { class: "por-outro cor" }, h("input", { id: "o-hex", type: "color", value: "#7A5C9E", "aria-label": "O tom da outra cor" }), h("input", { id: "o-cor", type: "text", maxlength: 24, placeholder: "Outra cor", "aria-label": "Outra cor ou estampa", autocomplete: "off", onkeydown: enter(novaCor) }), h("button", { class: "btn btn-linha", type: "button", onclick: novaCor }, "Pôr"))),
    l.length ? h("fieldset", { class: "quantas" }, h("legend", null, "Quantas peças de cada"), op.cores.length ? op.cores.map((/** @type {any} */ c) => h("div", { class: "da-cor" }, h("b", null, h("i", { class: "bola", style: `--c:${c.hex ?? "transparent"}` }), c.nome), quantas(c), fotoDa(c))) : quantas(null), h("p", { class: "ajuda conta-pecas", role: "status" }, total())) : null,
    op.tams.length ? h("details", { open: aberto }, h("summary", null, "Tabela de medidas, em centímetros"), h("div", { class: "pilha", style: "gap:.75rem;padding-top:.75rem" }, h("p", { class: "ajuda", style: "margin:0" }, "Opcional. Meça a peça esticada na mesa: evita troca e devolução."),
      h("select", { "aria-label": "Que peça é", onchange: (/** @type {any} */ e) => { op.peca = e.target.value; refaz("details select"); } }, Object.entries(MEDIR).map(([k, [t]]) => h("option", { value: k, selected: k === op.peca }, t))),
      h("div", { class: "medir", style: `--n:${quais.length}` }, h("span"), quais.map((k) => h("span", { class: "medio pq" }, MEDIDAS[k])), emOrdem(op.tams).map((t) => [h("b", null, t), quais.map((k) => h("input", { type: "text", inputmode: "decimal", maxlength: 5, pattern: "\\d{1,3}([.,]\\d)?", autocomplete: "off", value: op.med[t]?.[k] || null, "aria-label": `${MEDIDAS[k]}, ${t}`, "data-erro": "As medidas são em centímetros, como 54 ou 54,5.", oninput: (/** @type {any} */ e) => { (op.med[t] ??= {})[k] = e.target.value.trim(); mudou(); } }))])))) : null);
  confere();
}
