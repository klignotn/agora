// Avaliação das provas: leitura anônima, comentário e "passa" ou "ainda não", com prazo.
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
      el("h1", {}, "Provas para ler"),
      el("p", { class: "secundario prosa intro-avaliar" },
        "Você lê sem saber quem escreveu. Responda “passa” ou “ainda não” e deixe perguntas ao autor: a devolutiva dos leitores é o que ajuda a pessoa a avançar. Se os dois leitores discordarem, um terceiro é sorteado.")),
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

function renderReview(r, open) {
  const dias = daysLeft(r.due_at);
  const prazo = dias < 0 ? `prazo vencido em ${formatDate(r.due_at)}` : dias === 0 ? "prazo: hoje" : `prazo: ${formatDate(r.due_at)} (${dias} ${dias === 1 ? "dia" : "dias"})`;
  const comment = el("textarea", { id: `c-${r.id}`, maxlength: "5000", placeholder: "O que funcionou, o que ficou vago, que perguntas você faria ao autor?" });
  const msg = el("p", { class: "erro", hidden: true });

  async function decide(verdict) {
    msg.hidden = true;
    if (comment.value.trim().length < 20) {
      msg.textContent = "Escreva um comentário com pelo menos 20 caracteres.";
      msg.hidden = false;
      return;
    }
    const label = verdict === "passa" ? "passa" : "ainda não";
    if (!confirm(`Registrar “${label}”? Depois de enviada, a avaliação não pode ser mudada.`)) return;
    const { error } = await sb.rpc("submit_review", { p_review: r.id, p_verdict: verdict, p_comment: comment.value });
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
    el("article", { class: "prova-texto" }, r.body || "(A prova está no arquivo anexado.)"),
    r.file_path && el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "monografias", r.file_path) },
        icon("arquivo", "16"), "Abrir o arquivo anexado")),
    el("div", { class: "avaliacao-form" },
      el("label", { for: `c-${r.id}` }, "Comentário ao autor"), comment, msg,
      el("div", { class: "acoes-form" },
        el("button", { type: "button", class: "btn btn-linha", onclick: () => decide("ainda_nao") }, "Ainda não"),
        el("button", { type: "button", class: "btn", onclick: () => decide("passa") }, "Passa"))));
}

try {
  await load();
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
