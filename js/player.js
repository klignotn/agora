// Leitura em voz alta: o player usado no topo dos cadernos e nas aulas do tarô.
// O arquivo só é pedido no primeiro clique (link temporário de 1 hora), para não gastar dados de
// quem só quer ler. Botão de tocar/pausar, barra para avançar e o tempo.
import { el, signedUrl } from "./sb.js";

const NS = "http://www.w3.org/2000/svg";
function simbolo(tocando) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  const p = document.createElementNS(NS, "path");
  p.setAttribute("d", tocando ? "M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" : "M8 5.5v13l11-6.5z");
  p.setAttribute("fill", "currentColor");
  svg.append(p);
  return svg;
}
const relogio = (s) => Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "–:––";

/** { bucket, path, rotulo, aoAbrir } — aoAbrir roda uma vez, quando o arquivo é pedido. */
export function playerLeitura({ bucket, path, rotulo = "Leitura em voz alta", aoAbrir }) {
  const audio = new Audio();
  audio.preload = "none";
  const botao = el("button", { type: "button", class: "leitura-play", "aria-label": "Ouvir a leitura" }, simbolo(false));
  const barra = el("input", { type: "range", class: "leitura-barra", min: "0", max: "1000", value: "0", step: "1", "aria-label": "Posição na leitura", disabled: true });
  const tempo = el("span", { class: "leitura-tempo" });
  let pedido = null;

  const carregar = () => pedido ??= signedUrl(bucket, path).then((url) => { audio.src = url; aoAbrir?.(); });
  const mostrarTempo = () => { tempo.textContent = `${relogio(audio.currentTime)} / ${relogio(audio.duration)}`; };

  botao.addEventListener("click", async () => {
    if (!audio.paused) return audio.pause();
    botao.setAttribute("aria-busy", "true");
    try {
      await carregar();
      await audio.play();
    } catch {
      pedido = null;
      audio.removeAttribute("src");
      botao.replaceChildren(simbolo(false));
      botao.setAttribute("aria-label", "Ouvir a leitura");
      tempo.textContent = "Não foi possível abrir o áudio. Tente de novo.";
    } finally {
      botao.removeAttribute("aria-busy");
    }
  });
  audio.addEventListener("play", () => { botao.replaceChildren(simbolo(true)); botao.setAttribute("aria-label", "Pausar a leitura"); });
  audio.addEventListener("pause", () => { botao.replaceChildren(simbolo(false)); botao.setAttribute("aria-label", "Continuar a leitura"); });
  audio.addEventListener("loadedmetadata", () => { barra.disabled = false; mostrarTempo(); });
  audio.addEventListener("timeupdate", () => {
    if (audio.duration) barra.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
    mostrarTempo();
  });
  audio.addEventListener("ended", () => { barra.value = "0"; audio.currentTime = 0; });
  barra.addEventListener("input", () => { if (audio.duration) audio.currentTime = (Number(barra.value) / 1000) * audio.duration; });

  const raiz = el("div", { class: "leitura-voz", role: "group", "aria-label": rotulo },
    botao, el("div", { class: "leitura-meio" }, el("span", { class: "rotulo" }, rotulo), barra), tempo);
  // Ao sair da página (ou trocar de aula), o som para.
  raiz.parar = () => audio.pause();
  return raiz;
}
