// Gerador de sigilo (página aberta): a frase vira um traço sobre o quadrado mágico de um planeta.
// Tudo acontece no aparelho: a frase não vai para servidor nenhum, nem fica guardada.
import "./publico.js";
import { PLANETAS, REGENTE_DO_DIA } from "./horas.js";

// Os quadrados de Agrippa (De occulta philosophia II.22). Conferidos: toda linha, coluna e diagonal
// soma n(n² + 1)/2, e cada número de 1 a n² aparece uma vez.
const QUADRADOS = {
  saturno: [[4, 9, 2], [3, 5, 7], [8, 1, 6]],
  jupiter: [[4, 14, 15, 1], [9, 7, 6, 12], [5, 11, 10, 8], [16, 2, 3, 13]],
  marte: [[11, 24, 7, 20, 3], [4, 12, 25, 8, 16], [17, 5, 13, 21, 9], [10, 18, 1, 14, 22], [23, 6, 19, 2, 15]],
  sol: [[6, 32, 3, 34, 35, 1], [7, 11, 27, 28, 8, 30], [19, 14, 16, 15, 23, 24], [18, 20, 22, 21, 17, 13], [25, 29, 10, 9, 26, 12], [36, 5, 33, 4, 2, 31]],
  venus: [[22, 47, 16, 41, 10, 35, 4], [5, 23, 48, 17, 42, 11, 29], [30, 6, 24, 49, 18, 36, 12], [13, 31, 7, 25, 43, 19, 37], [38, 14, 32, 1, 26, 44, 20], [21, 39, 8, 33, 2, 27, 45], [46, 15, 40, 9, 34, 3, 28]],
  mercurio: [[8, 58, 59, 5, 4, 62, 63, 1], [49, 15, 14, 52, 53, 11, 10, 56], [41, 23, 22, 44, 45, 19, 18, 48], [32, 34, 35, 29, 28, 38, 39, 25], [40, 26, 27, 37, 36, 30, 31, 33], [17, 47, 46, 20, 21, 43, 42, 24], [9, 55, 54, 12, 13, 51, 50, 16], [64, 2, 3, 61, 60, 6, 7, 57]],
  lua: [[37, 78, 29, 70, 21, 62, 13, 54, 5], [6, 38, 79, 30, 71, 22, 63, 14, 46], [47, 7, 39, 80, 31, 72, 23, 55, 15], [16, 48, 8, 40, 81, 32, 64, 24, 56], [57, 17, 49, 9, 41, 73, 33, 65, 25], [26, 58, 18, 50, 1, 42, 74, 34, 66], [67, 27, 59, 10, 51, 2, 43, 75, 35], [36, 68, 19, 60, 11, 52, 3, 44, 76], [77, 28, 69, 20, 61, 12, 53, 4, 45]],
};
const ORDEM = ["saturno", "jupiter", "marte", "sol", "venus", "mercurio", "lua"];

// Cores fixas (e não variáveis do CSS) para o arquivo baixado sair igual ao que se vê.
const COR = { fundo: "#0D0E18", traco: "#C9A45A", grade: "rgba(237,231,217,.16)", numero: "rgba(237,231,217,.45)" };
const LADO = 300, MARGEM = 30;
const NS = "http://www.w3.org/2000/svg";

/** As letras da frase, sem acento, sem repetir e na ordem em que aparecem. */
export function letrasUnicas(frase) {
  const vistas = new Set();
  const saida = [];
  for (const c of frase.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase()) {
    if (c < "A" || c > "Z" || vistas.has(c)) continue;
    vistas.add(c);
    saida.push(c);
  }
  return saida;
}

/** Posição no alfabeto (A = 1, Z = 26); se não cabe no quadrado, soma os algarismos até caber. */
export function valor(letra, maximo) {
  let v = letra.charCodeAt(0) - 64;
  while (v > maximo) v = [...String(v)].reduce((a, d) => a + Number(d), 0);
  return v;
}

/** Os números do traço, sem repetir o mesmo número duas vezes seguidas (não há traço de uma casa a ela mesma). */
export function numerosDoTraco(frase, planeta) {
  const n = QUADRADOS[planeta].length;
  const letras = letrasUnicas(frase);
  const numeros = letras.map((l) => valor(l, n * n)).filter((v, i, a) => i === 0 || v !== a[i - 1]);
  return { letras, numeros };
}

const s = (tag, attrs = {}, ...filhos) => {
  const no = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) no.setAttribute(k, String(v));
  no.append(...filhos);
  return no;
};

function desenhar(planeta, numeros, mostrarQuadrado) {
  const q = QUADRADOS[planeta];
  const n = q.length;
  const casa = (LADO - 2 * MARGEM) / n;
  const onde = {};
  q.forEach((linha, r) => linha.forEach((v, c) => { onde[v] = [MARGEM + (c + .5) * casa, MARGEM + (r + .5) * casa]; }));
  const svg = s("svg", { xmlns: NS, viewBox: `0 0 ${LADO} ${LADO}`, width: LADO, height: LADO });
  svg.append(s("rect", { width: LADO, height: LADO, fill: COR.fundo }));
  if (mostrarQuadrado) {
    const g = s("g", { stroke: COR.grade, "stroke-width": 1, fill: "none" });
    for (let i = 0; i <= n; i += 1) {
      const p = MARGEM + i * casa;
      g.append(s("line", { x1: MARGEM, y1: p, x2: LADO - MARGEM, y2: p }), s("line", { x1: p, y1: MARGEM, x2: p, y2: LADO - MARGEM }));
    }
    const t = s("g", { fill: COR.numero, "font-family": "Inter, sans-serif", "font-size": Math.max(8, Math.min(16, casa * .34)), "text-anchor": "middle", "dominant-baseline": "central" });
    for (const [v, [x, y]] of Object.entries(onde)) t.append(s("text", { x, y }, v));
    svg.append(g, t);
  }
  const pontos = numeros.map((v) => onde[v]);
  const traco = s("g", { stroke: COR.traco, "stroke-width": 3, fill: "none", "stroke-linecap": "round", "stroke-linejoin": "round" });
  traco.append(s("polyline", { points: pontos.map((p) => p.map((x) => x.toFixed(1)).join(",")).join(" ") }));
  // Um círculo marca o começo; uma barra atravessada, o fim.
  const [x0, y0] = pontos[0];
  traco.append(s("circle", { cx: x0, cy: y0, r: 6, fill: COR.fundo }));
  const [xa, ya] = pontos.at(-2);
  const [xb, yb] = pontos.at(-1);
  const comp = Math.hypot(xb - xa, yb - ya) || 1;
  const [nx, ny] = [-(yb - ya) / comp * 9, (xb - xa) / comp * 9];
  traco.append(s("line", { x1: (xb + nx).toFixed(1), y1: (yb + ny).toFixed(1), x2: (xb - nx).toFixed(1), y2: (yb - ny).toFixed(1) }));
  svg.append(traco);
  return svg;
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------- Página ----------

const form = document.getElementById("sigilo-form");
const campo = document.getElementById("sigilo-frase");
const escolha = document.getElementById("sigilo-planeta");
const grade = document.getElementById("sigilo-grade");
const figura = document.getElementById("sigilo-figura");
const legenda = document.getElementById("sigilo-legenda");
const status = document.getElementById("sigilo-status");
const acoes = document.getElementById("sigilo-acoes");
const linkHora = document.getElementById("sigilo-hora");

const hoje = REGENTE_DO_DIA[new Date().getDay()];
escolha.replaceChildren(...ORDEM.map((p) => {
  const q = QUADRADOS[p].length;
  const o = document.createElement("option");
  o.value = p;
  o.textContent = `${PLANETAS[p].simbolo} ${PLANETAS[p].nome}, ${q} × ${q}${p === hoje ? " (planeta de hoje)" : ""}`;
  return o;
}));
escolha.value = hoje;

let atual = null; // { svg, planeta }

function atualizar({ anunciar = false } = {}) {
  const planeta = escolha.value;
  const { letras, numeros } = numerosDoTraco(campo.value, planeta);
  const p = PLANETAS[planeta];
  linkHora.textContent = `Quando é a próxima hora ${p.artigo} ${p.nome}?`;
  if (numeros.length < 2) {
    atual = null;
    figura.replaceChildren();
    acoes.hidden = true;
    legenda.textContent = letras.length ? "Com uma letra só não há traço. Escreva uma palavra ou uma frase curta." : "Escreva a intenção para ver o sigilo.";
    if (anunciar) status.textContent = legenda.textContent;
    return;
  }
  const svg = desenhar(planeta, numeros, grade.checked);
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `Sigilo de ${letras.length} letras no quadrado ${p.artigo} ${p.nome}`);
  figura.replaceChildren(svg);
  acoes.hidden = false;
  atual = { svg, planeta };
  legenda.textContent = `Letras: ${letras.join(" ")}. Casas: ${numeros.join(", ")}.`;
  if (anunciar) status.textContent = `Sigilo pronto, com ${letras.length} letras, no quadrado ${p.artigo} ${p.nome}.`;
}

let espera;
campo.addEventListener("input", () => { clearTimeout(espera); espera = setTimeout(atualizar, 120); });
escolha.addEventListener("change", () => atualizar({ anunciar: true }));
grade.addEventListener("change", () => atualizar());
// No celular o desenho fica abaixo do formulário: ao gerar, rola até ele se estiver fora da tela.
form.addEventListener("submit", (e) => {
  e.preventDefault();
  atualizar({ anunciar: true });
  if (!atual) return;
  const caixa = figura.getBoundingClientRect();
  if (caixa.top < 0 || caixa.bottom > innerHeight) {
    const suave = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    figura.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "center" });
  }
});

const texto = () => {
  const copia = atual.svg.cloneNode(true);
  copia.removeAttribute("role");
  copia.removeAttribute("aria-label");
  return new XMLSerializer().serializeToString(copia);
};
document.getElementById("sigilo-svg").addEventListener("click", () => {
  if (atual) baixar(new Blob([texto()], { type: "image/svg+xml" }), `sigilo-${atual.planeta}.svg`);
});
document.getElementById("sigilo-png").addEventListener("click", () => {
  if (!atual) return;
  const { planeta } = atual;
  const url = URL.createObjectURL(new Blob([texto()], { type: "image/svg+xml" }));
  const img = new Image();
  img.onload = () => {
    const tela = Object.assign(document.createElement("canvas"), { width: 1200, height: 1200 });
    tela.getContext("2d").drawImage(img, 0, 0, 1200, 1200);
    URL.revokeObjectURL(url);
    tela.toBlob((b) => { if (b) baixar(b, `sigilo-${planeta}.png`); }, "image/png");
  };
  img.onerror = () => { URL.revokeObjectURL(url); status.textContent = "Não deu para gerar o PNG. Tente baixar o SVG."; };
  img.src = url;
});

atualizar();
