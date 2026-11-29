// Avaliação das monografias: lista de cartões anônimos e, ao abrir, a leitura em 66ch com o
// formulário de devolutiva fixo ao lado (quatro perguntas de sim ou não, comentário e prazo).
import { authMessage, el, formatDate, gradeLabel, icon, openFile, requireSession, sb, toast } from "./sb.js";
import { revelar, selo, vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let reviews = [];

const words = (s) => ((s ?? "").replace(/^[ \t]*#.*$/gm, "").trim().match(/\S+/g) ?? []).length;
const daysLeft = (iso) => Math.ceil((new Date(iso) - Date.now()) / 86400000);
const prazoTexto = (iso) => {
  const dias = daysLeft(iso);
  return dias < 0 ? `vencido em ${formatDate(iso)}` : dias === 0 ? "vence hoje" : `até ${formatDate(iso)} · ${dias} ${dias === 1 ? "dia" : "dias"}`;
};

async function load() {
  const { data, error } = await sb.rpc("my_reviews");
  if (error) throw error;
  reviews = data ?? [];
}

// ---------- Lista ----------

function render() {
  const aberta = reviews.find((r) => `#${r.id}` === location.hash && !r.verdict);
  if (aberta) return renderLeitura(aberta);

  const abertas = reviews.filter((r) => !r.verdict).sort((a, b) => a.due_at.localeCompare(b.due_at));
  const feitas = reviews.filter((r) => r.verdict);

  const blocos = [
    el("section", { class: "bloco avaliar-cabeca" },
      el("p", { class: "rotulo" }, "Avaliação"),
      el("h1", {}, "Monografias para ler"),
      el("p", { class: "secundario prosa intro-avaliar" },
        "Você lê sem saber quem escreveu e responde quatro perguntas com sim ou não. Quatro “sim” passam; qualquer “não” vira “ainda não”, sempre com um comentário dizendo o que falta. Se os dois leitores discordarem, um terceiro é sorteado.")),
  ];

  if (!abertas.length) {
    blocos.push(vazio({ nivel: 2, texto: reviews.length ? "Tudo lido. Obrigado pela leitura." : "Nenhuma monografia para ler agora.", acao: { href: "portal.html", label: "Voltar ao portal" } }));
  } else {
    blocos.push(el("section", { class: "bloco", "aria-labelledby": "t-abertas" },
      el("h2", { id: "t-abertas" }, `A ler (${abertas.length})`),
      el("ul", { class: "cartoes-mono" }, abertas.map((r) => {
        const dias = daysLeft(r.due_at);
        return el("li", {},
          el("a", { class: `cartao-mono${dias < 3 ? " urgente" : ""}`, href: `#${r.id}` },
            selo(r.grade_level, 40),
            el("span", { class: "cartao-mono-texto" },
              el("span", { class: "rotulo" }, gradeLabel(r.grade_level)),
              el("span", { class: "cartao-mono-titulo" }, r.title || "Sem título"),
              el("span", { class: "cartao-mono-det" }, `${words(r.body)} palavras`, el("span", { class: dias < 3 ? "prazo-curto" : "" }, ` · ${prazoTexto(r.due_at)}`))),
            icon("seta", "16")));
      }))));
  }
  if (feitas.length) {
    blocos.push(el("section", { class: "bloco", "aria-labelledby": "t-feitas" },
      el("h2", { id: "t-feitas" }, "Já avaliadas"),
      el("ul", { class: "lista" }, feitas.map((r) => el("li", {},
        el("span", {}, `${r.title || "Sem título"} · ${gradeLabel(r.grade_level)}`),
        el("span", { class: `status ${r.verdict}` }, r.verdict === "passa" ? "Passa" : "Ainda não"))))));
  }
  app.replaceChildren(...blocos);
  for (const b of app.querySelectorAll(".bloco")) b.classList.add("revela");
  revelar(app);
}

// ---------- Leitura ----------

/** Texto da monografia: as linhas "## …" da estrutura viram subtítulos; o resto, parágrafos. */
function textoProva(body) {
  if (!body) return [el("p", {}, "(A monografia está no arquivo anexado.)")];
  const out = [];
  for (const bloco of body.split(/\n{2,}/)) {
    const linhas = bloco.split("\n");
    let par = [];
    const fecha = () => { if (par.length) out.push(el("p", {}, par.join("\n"))); par = []; };
    for (const l of linhas) {
      const h = l.match(/^\s*#+\s*(.*)$/);
      if (h) { fecha(); if (h[1].trim()) out.push(el("h3", { class: "prova-sub" }, h[1].trim())); } else if (l.trim()) par.push(l);
    }
    fecha();
  }
  return out;
}

const CRITERIOS = [
  ["pergunta", "Respondeu à pergunta do grau?"],
  ["leituras", "Usou as leituras, com referência?"],
  ["pratica", "Contou a prática com honestidade?"],
  ["fonte", "Separou fonte de opinião?"],
];

function renderLeitura(r) {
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
    el("div", { class: "criterio-opcoes" }, [[true, "Sim"], [false, "Não"]].map(([v, label]) => el("label", { class: "opcao-curta" },
      el("input", { type: "radio", name: `${r.id}-${k}`, value: String(v), onchange: () => { respostas[k] = v; atualiza(); } }), label)))));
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
    history.replaceState(null, "", location.pathname + location.search);
    render();
  }

  const dias = daysLeft(r.due_at);
  app.replaceChildren(el("div", { class: "leitura" },
    el("a", { class: "link link-ouro leitura-voltar", href: "#" }, icon("seta", "16"), "Todas as monografias"),
    el("div", { class: "leitura-grade" },
      el("article", { class: "leitura-texto", "aria-labelledby": "t-leitura" },
        el("p", { class: "rotulo" }, `${gradeLabel(r.grade_level)} · ${words(r.body)} palavras`),
        el("h1", { id: "t-leitura" }, r.title || "Sem título"),
        r.theme && el("p", { class: "leitura-tema" }, el("strong", {}, "Tema do grau: "), r.theme),
        r.question && el("p", { class: "ajuda" }, `Pergunta do grau: ${r.question}`),
        el("div", { class: "prova-texto" }, textoProva(r.body)),
        r.file_path && el("div", { class: "item-acoes" },
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "monografias", r.file_path) },
            icon("arquivo", "16"), "Abrir o arquivo anexado"))),
      el("aside", { class: "leitura-form", "aria-labelledby": "t-devolutiva" },
        el("h2", { id: "t-devolutiva" }, "Devolutiva"),
        el("p", { class: dias < 3 ? "prazo-curto" : "ajuda" }, `Prazo: ${prazoTexto(r.due_at)}`),
        el("div", { class: "criterios" }, perguntas),
        resultado,
        el("label", { for: `c-${r.id}` }, "Comentário ao autor"), comment, msg,
        el("button", { type: "button", class: "btn btn-largo", onclick: enviar }, "Registrar avaliação")))));
  window.scrollTo(0, 0);
}

addEventListener("hashchange", () => render());

try {
  await load();
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
