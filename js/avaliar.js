// Avaliação das monografias: leitura anônima, quatro perguntas de sim ou não, comentário e prazo.
import { authMessage, el, formatDate, gradeLabel, icon, openFile, requireSession, sb, toast } from "./sb.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let reviews = [];

const words = (s) => ((s ?? "").trim().match(/\S+/g) ?? []).length;
const daysLeft = (iso) => Math.ceil((new Date(iso) - Date.now()) / 86400000);

async function load() {
  const { data, error } = await sb.rpc("my_reviews");
  if (error) throw error;
  reviews = data ?? [];
}

function render(openId = null) {
  const abertas = reviews.filter((r) => !r.verdict);
  const feitas = reviews.filter((r) => r.verdict);

  const blocos = [
    el("section", { class: "bloco" },
      el("p", { class: "rotulo" }, "Avaliação de provas"),
      el("h1", {}, "Monografias para ler"),
      el("p", { class: "secundario prosa intro-avaliar" },
        "Você lê sem saber quem escreveu e responde quatro perguntas com sim ou não. Quatro “sim” passam; qualquer “não” vira “ainda não”, sempre com um comentário dizendo o que falta. Se os dois leitores discordarem, um terceiro é sorteado.")),
  ];

  if (!reviews.length) {
    blocos.push(el("p", { class: "vazio-proximo" },
      "Nenhuma prova atribuída a você por enquanto. Quando alguém de um grau abaixo do seu enviar a prova, o sorteio pode te escolher; você recebe um e-mail e ela aparece aqui."));
  } else {
    blocos.push(el("section", { class: "bloco", "aria-labelledby": "t-abertas" },
      el("h2", { id: "t-abertas" }, `A ler (${abertas.length})`),
      abertas.length
        ? el("div", { class: "avaliacoes" }, abertas.map((r) => renderReview(r, r.id === openId || abertas.length === 1)))
        : el("p", { class: "vazio-proximo" }, "Tudo lido. Obrigado pela leitura.")));
    if (feitas.length) {
      blocos.push(el("section", { class: "bloco", "aria-labelledby": "t-feitas" },
        el("h2", { id: "t-feitas" }, "Já avaliadas"),
        el("ul", { class: "lista" }, feitas.map((r) => el("li", {},
          el("span", {}, `${r.title || "Sem título"} · ${gradeLabel(r.grade_level)}`),
          el("span", { class: `status ${r.verdict}` }, r.verdict === "passa" ? "Passa" : "Ainda não"))))));
    }
  }
  app.replaceChildren(...blocos);
}

const CRITERIOS = [
  ["pergunta", "Respondeu à pergunta do grau?"],
  ["leituras", "Usou as leituras, com referência?"],
  ["pratica", "Contou a prática com honestidade?"],
  ["fonte", "Separou fonte de opinião?"],
];

function renderReview(r, open) {
  const dias = daysLeft(r.due_at);
  const prazo = dias < 0 ? `prazo vencido em ${formatDate(r.due_at)}` : dias === 0 ? "prazo: hoje" : `prazo: ${formatDate(r.due_at)} (${dias} ${dias === 1 ? "dia" : "dias"})`;
  const comment = el("textarea", { id: `c-${r.id}`, maxlength: "5000", placeholder: "Se algum “não”: diga o que falta. Perguntas ao autor ajudam." });
  const msg = el("p", { class: "erro", hidden: true });
  const resultado = el("p", { class: "ajuda veredito", "aria-live": "polite" });
  const respostas = {};

  const atualiza = () => {
    const todas = CRITERIOS.every(([k]) => k in respostas);
    const passa = todas && CRITERIOS.every(([k]) => respostas[k]);
    resultado.replaceChildren(!todas
      ? "Responda às quatro perguntas."
      : passa ? el("span", {}, "Resultado: ", el("strong", {}, "passa"), ". O comentário é opcional.")
        : el("span", {}, "Resultado: ", el("strong", {}, "ainda não"), ". Diga no comentário o que falta."));
  };

  const perguntas = CRITERIOS.map(([k, q]) => el("fieldset", { class: "criterio" },
    el("legend", {}, q),
    ...[[true, "Sim"], [false, "Não"]].map(([v, label]) => el("label", { class: "opcao-curta" },
      el("input", { type: "radio", name: `${r.id}-${k}`, value: String(v), onchange: () => { respostas[k] = v; atualiza(); } }), label))));
  atualiza();

  async function enviar() {
    msg.hidden = true;
    const falta = CRITERIOS.find(([k]) => !(k in respostas));
    if (falta) { msg.textContent = `Responda: ${falta[1]}`; msg.hidden = false; return; }
    const passa = CRITERIOS.every(([k]) => respostas[k]);
    if (!passa && comment.value.trim().length < 20) {
      msg.textContent = "Com algum “não”, diga ao autor o que falta (pelo menos 20 caracteres).";
      msg.hidden = false;
      comment.focus();
      return;
    }
    if (!confirm(`Registrar “${passa ? "passa" : "ainda não"}”? Depois de enviada, a avaliação não pode ser mudada.`)) return;
    const { error } = await sb.rpc("submit_review", { p_review: r.id, p_criteria: respostas, p_comment: comment.value });
    if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
    toast("Avaliação registrada. Obrigado pela leitura.");
    await load();
    render();
  }

  return el("details", { class: "avaliacao", open },
    el("summary", {},
      el("span", { class: "avaliacao-titulo" }, r.title || "Sem título"),
      el("span", { class: "ajuda" }, `${gradeLabel(r.grade_level)} · ${words(r.body)} palavras · `,
        el("span", { class: dias < 3 ? "prazo-curto" : "" }, prazo)),
      icon("abrir", "16")),
    r.theme && el("p", { class: "nota" }, el("strong", {}, "Tema do grau: "), r.theme),
    r.question && el("p", { class: "ajuda" }, `Pergunta do grau: ${r.question}`),
    el("article", { class: "prova-texto" }, r.body || "(A monografia está no arquivo anexado.)"),
    r.file_path && el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "monografias", r.file_path) },
        icon("arquivo", "16"), "Abrir o arquivo anexado")),
    el("div", { class: "avaliacao-form" },
      el("div", { class: "criterios" }, perguntas),
      resultado,
      el("label", { for: `c-${r.id}` }, "Comentário ao autor"), comment, msg,
      el("div", { class: "acoes-form" },
        el("button", { type: "button", class: "btn", onclick: enviar }, "Registrar avaliação"))));
}

try {
  await load();
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
