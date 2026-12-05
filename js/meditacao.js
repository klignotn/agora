// @ts-check
// Meditação com o sigilo: roteiro, duração por subgrau (editável), tela escura com o sigilo,
// sino no início e no fim, e o registro logo depois (vai para o diário, aba Meditação).
// Com ?oficio=1: a sessão guiada da etapa do ofício diário, um passo de cada vez (js/guiada.js).
import { authMessage, el, icon, ajustarNavegacao, praticaLiberada, requireSession, sb, setGradeAccent, todayBR, toast } from "./sb.js";
import { ehGrego, sigilo, sino, transliterar, vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const MINUTOS_SUBGRAU = [5, 5, 10, 15, 20];
// Vibra só depois de algum toque na página: antes disso o navegador bloqueia (e reclama no console).
const vibrar = (padrao) => { if (navigator.userActivation?.hasBeenActive ?? true) navigator.vibrate?.(padrao); };
let me, grade;

const PASSOS = (palavra) => [
  "Acenda a vela. Ponha o sigilo na altura dos olhos, a um braço de distância.",
  "Fixe o olhar no sigilo, sem desviar.",
  "Feche os olhos e sustente a imagem residual.",
  palavra && (ehGrego(palavra)
    ? [el("span", {}, "Entoe a palavra do grau, ", el("span", { lang: "grc" }, palavra), " (lê-se ", el("i", {}, transliterar(palavra)), "), como mantra.")]
    : `Entoe a palavra do grau, ${palavra}, como mantra.`),
  "Ao sino, abra os olhos e registre.",
].filter(Boolean);

function preparo() {
  const sugerido = MINUTOS_SUBGRAU[me.subgrade ?? 1] ?? 10;
  const minutos = el("input", { id: "minutos", type: "number", min: "1", max: "60", step: "1", value: String(sugerido), inputmode: "numeric" });
  app.replaceChildren(el("div", { class: "meditacao" },
    el("p", { class: "rotulo" }, "Prática do dia"),
    el("h1", {}, "Meditação com o sigilo"),
    el("div", { class: "meditacao-sigilo" }, sigilo(220)),
    el("ol", { class: "meditacao-passos" }, PASSOS(grade.word).map((p) => el("li", {}, ...[p].flat()))),
    el("div", { class: "meditacao-duracao" },
      el("label", { for: "minutos" }, me.grade_level >= 1 ? `Duração (no subgrau ${me.grade_level}.${me.subgrade ?? 1}, ${sugerido} minutos)` : `Duração (sugerida: ${sugerido} minutos)`),
      el("div", { class: "linha-campos" }, minutos, el("span", { class: "secundario" }, "minutos"))),
    el("button", { type: "button", class: "btn btn-largo", onclick: () => {
      const m = Math.max(1, Math.min(60, Number(minutos.value) || sugerido));
      sessao(m);
    } }, "Começar"),
    el("p", { class: "ajuda" }, "A tela fica escura e o sino toca no começo e no fim. Deixe o som ligado."),
    el("a", { class: "link link-ouro", href: "portal.html" }, icon("seta", "16"), "Voltar ao portal")));
}

/** Tela escura com o sigilo; sino no começo e no fim. */
async function sessao(minutos) {
  const total = minutos * 60;
  const inicio = Date.now();
  let lock = null;
  try { lock = await navigator.wakeLock?.request("screen"); } catch { /* a tela pode apagar sozinha */ }
  const relogio = el("p", { class: "meditacao-relogio", "aria-live": "off" }, fmt(total));
  const tela = el("div", { class: "meditacao-tela", role: "dialog", "aria-label": "Meditação em andamento" },
    el("div", { class: "meditacao-tela-sigilo" }, sigilo(420)),
    relogio,
    el("button", { type: "button", class: "link", onclick: () => terminar(true) }, "Encerrar antes"));
  document.body.append(tela);
  document.body.classList.add("em-pratica");
  sino();
  vibrar(120); // no celular, um toque curto marca o começo
  const timer = setInterval(() => {
    const resta = Math.max(0, total - Math.round((Date.now() - inicio) / 1000));
    relogio.textContent = fmt(resta);
    if (resta === 0) terminar(false);
  }, 1000);
  let feito = false;
  function terminar(antes) {
    if (feito) return;
    feito = true;
    clearInterval(timer);
    sino();
    lock?.release?.();
    const sustentado = Math.round(((Date.now() - inicio) / 60000) * 10) / 10;
    const fechar = () => {
      tela.remove();
      document.body.classList.remove("em-pratica");
      registro(antes ? sustentado : minutos);
    };
    if (antes) return fechar();
    // Fim do tempo: além do sino, vibração (celular) e um clarão suave, para quem está sem som.
    vibrar([300, 150, 300]);
    tela.classList.add("meditacao-fim");
    relogio.textContent = "Tempo concluído";
    setTimeout(fechar, 1600);
  }
}

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

/** Registro logo após o sino: tempo, o que viu, o que sentiu e intensidade de 1 a 5. */
function registro(minutos) {
  const tempo = el("input", { id: "m-tempo", type: "number", min: "0", max: "600", step: "0.5", value: String(minutos), inputmode: "decimal" });
  const viu = el("textarea", { id: "m-viu", maxlength: "20000", rows: "4", placeholder: "Cores, formas, a imagem residual, o que apareceu." });
  const sentiu = el("textarea", { id: "m-sentiu", maxlength: "5000", rows: "3", placeholder: "No corpo, no ânimo, na atenção." });
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  app.replaceChildren(el("div", { class: "meditacao" },
    el("p", { class: "rotulo" }, "Registro"),
    el("h1", {}, "O que ficou da prática"),
    el("form", { class: "formulario", onsubmit: async (e) => {
      e.preventDefault();
      const int = Number(new FormData(e.currentTarget).get("intensidade")) || null;
      const row = {
        kind: "meditacao", date: todayBR(), grade_level: me.grade_level, profile_id: me.id,
        title: "Meditação com o sigilo", duration_min: Number(tempo.value) || 0,
        body: viu.value.trim(), felt: sentiu.value.trim() || null, intensity: int,
      };
      const { error } = await sb.from("journal_entries").insert(row);
      if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
      toast("Prática registrada no diário.");
      location.href = "perfil.html#diario-meditacao";
    } },
    el("div", {}, el("label", { for: "m-tempo" }, "Tempo sustentado (minutos)"), tempo),
    el("div", {}, el("label", { for: "m-viu" }, "O que você viu"), viu),
    el("div", {}, el("label", { for: "m-sentiu" }, "O que você sentiu"), sentiu),
    el("fieldset", { class: "intensidade" }, el("legend", {}, "Intensidade"),
      el("div", { class: "intensidade-opcoes" }, [1, 2, 3, 4, 5].map((n) => el("label", { class: "opcao-curta" },
        el("input", { type: "radio", name: "intensidade", value: String(n), checked: n === 3 }), String(n)))),
      el("p", { class: "ajuda" }, "1 = quase nada · 5 = muito forte")),
    msg,
    el("button", { type: "submit", class: "btn btn-largo" }, "Guardar no diário"),
    el("a", { class: "link", href: "portal.html" }, "Sair sem registrar"))));
  viu.focus();
}

try {
  const { data, error } = await sb.rpc("my_profile");
  if (error) throw error;
  me = data;
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  if (!praticaLiberada(me)) {
    app.replaceChildren(vazio({ nivel: 1, texto: "A meditação com o sigilo começa no Grau I, depois do rito de entrada.", acao: { href: "portal.html", label: "Voltar ao portal" } }));
  } else {
    const g = await sb.rpc("graus_visiveis");
    grade = g.data?.find((x) => x.level === me.grade_level) ?? {};
    const oficio = new URLSearchParams(location.search).has("oficio") ? (await sb.rpc("today_office")).data : null;
    if (oficio?.stage) (await import("./guiada.js")).iniciarGuiada({ app, me, oficio });
    else preparo();
  }
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
