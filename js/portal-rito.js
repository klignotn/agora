// @ts-check
// Os gestos do Início (aparência em portal-rito.css): a vela que segue o cursor nos painéis, o anel
// onde a pessoa toca um botão e a abertura dos capítulos. Nada aqui muda o que os botões fazem.

const calmo = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const PAINEIS = ".oficio, .instrucao-destaque, .banner-planos, .manual-chamada, .ranking";

/** Liga a vela e o anel. Chame uma vez. @param {HTMLElement} app */
export function iniciarRito(app) {
  app.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    const p = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest(PAINEIS));
    if (!p) return;
    const r = p.getBoundingClientRect();
    p.style.setProperty("--vx", `${Math.round(e.clientX - r.left - 6)}px`);
    p.style.setProperty("--vy", `${Math.round(e.clientY - r.top - 6)}px`);
  }, { passive: true });
  app.addEventListener("click", (e) => {
    const b = /** @type {Element} */ (e.target).closest(".btn, .leitura-play, .faixa-ouvir");
    if (!b) return;
    // Pelo teclado não há ponto de toque: usa o meio do botão.
    const r = b.getBoundingClientRect();
    const x = e.detail ? e.clientX : r.left + r.width / 2, y = e.detail ? e.clientY : r.top + r.height / 2;
    document.documentElement.style.setProperty("--ox", `${x}px`); // de onde a leitura do dia se abre
    document.documentElement.style.setProperty("--oy", `${y}px`);
    if (calmo()) return;
    const onda = document.createElement("span");
    onda.className = "rito-onda";
    onda.setAttribute("aria-hidden", "true");
    onda.style.left = `${x}px`;
    onda.style.top = `${y}px`;
    document.body.append(onda);
    setTimeout(() => onda.remove(), 1000);
  }, true);
}

/** @type {WeakMap<HTMLElement, Animation>} */
const emCurso = new WeakMap();

/**
 * Mostra ou esconde o corpo de um capítulo desenrolando. Sem movimento, só troca.
 * @param {HTMLElement} corpo @param {boolean} abrir @param {boolean} animar
 */
export function desenrolar(corpo, abrir, animar) {
  const altura = corpo.hidden ? 0 : corpo.getBoundingClientRect().height;
  emCurso.get(corpo)?.cancel();
  emCurso.delete(corpo);
  corpo.classList.remove("abrindo");
  if (!animar || calmo() || !corpo.animate) { corpo.hidden = !abrir; return; }
  corpo.hidden = false;
  if (abrir) corpo.classList.add("abrindo");
  const cs = getComputedStyle(corpo);
  const zero = { height: "0px", paddingTop: "0px", paddingBottom: "0px", marginBottom: "0px", opacity: 0, overflow: "clip" };
  const cheio = { height: `${corpo.getBoundingClientRect().height}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginBottom: cs.marginBottom, opacity: 1, overflow: "clip" };
  const de = altura ? { ...cheio, height: `${altura}px` } : zero;
  const a = corpo.animate([de, abrir ? cheio : zero], { duration: abrir ? 700 : 420, easing: "cubic-bezier(.16, 1, .3, 1)" });
  emCurso.set(corpo, a);
  a.onfinish = () => { emCurso.delete(corpo); if (!abrir) corpo.hidden = true; };
  if (abrir) setTimeout(() => corpo.classList.remove("abrindo"), 2200);
}
