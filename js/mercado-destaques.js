// @ts-check
// O leque de destaques no início do Mercado: a carta da frente troca sozinha. O tempo é o da animação do risco
// (.ponto i, em mercado.css): ele para com o mouse em cima, com o foco do teclado, fora da tela e no botão de pausa.
import { posicaoNoLeque } from "./mercado-vistas.js";

/** @param {HTMLElement | null} mesa */
export function leque(mesa) {
  if (!mesa) return;
  const cartas = /** @type {HTMLElement[]} */ ([...mesa.querySelectorAll(".destaque")]), n = cartas.length;
  if (n < 2) return;
  const pontos = /** @type {HTMLElement[]} */ ([...mesa.querySelectorAll(".ponto")]), lista = /** @type {HTMLElement} */ (cartas[0].parentElement);
  const pausa = /** @type {HTMLButtonElement} */ (mesa.querySelector(".mesa-pausa"));
  let atual = 0, giro = 0;

  /** @param {number} k */
  const ir = (k) => {
    giro += k - atual;
    atual = (k % n + n) % n;
    cartas.forEach((c, j) => {
      const p = posicaoNoLeque(j, atual, n), frente = p === 0;
      c.style.setProperty("--p", String(p));
      c.style.setProperty("--z", String(20 - Math.abs(p)));
      c.classList.toggle("longe", Math.abs(p) > 2);
      c.classList.toggle("frente", frente);
      if (frente) c.removeAttribute("aria-hidden"); else c.setAttribute("aria-hidden", "true");
      for (const a of c.querySelectorAll("a")) a.tabIndex = frente && !a.classList.contains("carta") ? 0 : -1;
    });
    mesa.style.setProperty("--c", cartas[atual].dataset.cor ?? "");
    mesa.style.setProperty("--giro", String(giro));
    pontos.forEach((b, j) => { if (j === atual) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  };
  ir(0);

  mesa.addEventListener("animationend", (ev) => { if (ev.animationName === "ponto-enche") ir(atual + 1); });

  // Um dedo que arrasta de lado passa a carta; um toque numa carta de trás traz ela para a frente.
  let x = 0, y = 0, arrastou = false;
  lista.addEventListener("dragstart", (ev) => ev.preventDefault());
  lista.addEventListener("pointerdown", (ev) => { x = ev.clientX; y = ev.clientY; arrastou = false; });
  lista.addEventListener("pointerup", (ev) => {
    const dx = ev.clientX - x;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(ev.clientY - y)) return;
    arrastou = true;
    ir(atual + (dx < 0 ? 1 : -1));
  });
  mesa.addEventListener("click", (ev) => {
    const alvo = /** @type {HTMLElement} */ (ev.target), carta = /** @type {HTMLElement | null} */ (alvo.closest(".destaque"));
    if (carta) {
      if (arrastou || !carta.classList.contains("frente")) ev.preventDefault();
      if (!arrastou && !carta.classList.contains("frente")) ir(atual + posicaoNoLeque(cartas.indexOf(carta), atual, n));
      arrastou = false;
      return;
    }
    const b = alvo.closest("button");
    if (!b) return;
    if (b === pausa) {
      const parado = mesa.classList.toggle("parada");
      pausa.setAttribute("aria-label", parado ? "Voltar a passar os destaques" : "Parar de passar os destaques");
      lista.setAttribute("aria-live", parado ? "polite" : "off");
    } else ir(b.dataset.passo ? atual + Number(b.dataset.passo) : pontos.indexOf(b));
  });

  // Abaixo da dobra, o leque chega fechado e abre quando aparece.
  const olho = new IntersectionObserver(([e]) => {
    mesa.classList.toggle("fora", !e.isIntersecting);
    if (e.isIntersecting) mesa.classList.remove("fechada");
  }, { threshold: .3 });
  if (mesa.getBoundingClientRect().top > innerHeight * .8) mesa.classList.add("fechada");
  olho.observe(mesa);
}
