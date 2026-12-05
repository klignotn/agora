// @ts-check
// Diploma do grau (diploma.html?grau=N): o registro de que a pessoa chegou a um grau da escada, com
// nome, número de membro, a data da passagem e o selo. Imprime (ou salva em PDF pelo navegador) e
// baixa uma imagem para compartilhar. Só graus já alcançados (pelo histórico de my_profile()).
import { authMessage, el, gradeLabel, icon, requireSession, sb } from "./sb.js";
import { GRAUS, vazio } from "./ui.js";

const app = document.getElementById("app");
await requireSession();

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const porExtenso = (ts) => {
  const [a, m, d] = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(ts)).split("-").map(Number);
  return `${d} de ${MESES[m - 1]} de ${a}`;
};

/** Os graus alcançados (1 a 8) e a data da última chegada a cada um. */
export function grausAlcancados(me) {
  const datas = new Map();
  for (const h of [...(me.history ?? [])].sort((a, b) => a.at.localeCompare(b.at))) if (h.to >= 1) datas.set(h.to, h.at);
  if (me.grade_level >= 1 && !datas.has(me.grade_level)) datas.set(me.grade_level, me.grade_since ?? me.created_at);
  return [...datas.entries()].sort((a, b) => a[0] - b[0]);
}

function imagem(me, n, data) {
  const g = GRAUS[n];
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1350;
  const x = c.getContext("2d");
  x.fillStyle = "#0D0E18"; x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = "rgba(201,164,90,.7)"; x.lineWidth = 3; x.strokeRect(50, 50, 980, 1250);
  x.lineWidth = 1; x.strokeRect(66, 66, 948, 1218);
  x.textAlign = "center";
  x.fillStyle = "#C9A45A"; x.font = "500 34px Inter, sans-serif"; x.fillText("ÁGORA", 540, 190);
  x.beginPath(); x.arc(540, 380, 110, 0, Math.PI * 2); x.strokeStyle = "#C9A45A"; x.lineWidth = 2; x.stroke();
  x.font = "400 120px 'Cormorant Garamond', serif"; x.fillText(n === 8 ? "✶" : ["", "☽", "☿", "♀", "☉", "♂", "♃", "♄"][n], 540, 422);
  x.fillStyle = "#EDE6D6"; x.font = "400 54px 'Cormorant Garamond', serif"; x.fillText("Chegou ao", 540, 620);
  x.fillStyle = "#C9A45A"; x.font = "400 96px 'Cormorant Garamond', serif"; x.fillText(n === 8 ? g.nome : `${gradeLabel(n)}`, 540, 730);
  x.fillStyle = "#EDE6D6"; x.font = "400 60px 'Cormorant Garamond', serif"; x.fillText(n === 8 ? g.planeta : `${g.nome} · ${g.planeta}`, 540, 820);
  x.fillStyle = "rgba(237,230,214,.75)"; x.font = "400 36px Inter, sans-serif";
  x.fillText(porExtenso(data), 540, 960);
  x.fillText(`Membro nº ${String(me.member_number ?? 0).padStart(4, "0")}`, 540, 1020);
  x.fillStyle = "rgba(201,164,90,.8)"; x.font = "400 30px Inter, sans-serif"; x.fillText("novaagora.org", 540, 1220);
  return c;
}

function render(me, n, data, alcancados) {
  const g = GRAUS[n];
  document.title = `Diploma do ${gradeLabel(n)} · Ágora`;
  const escolha = alcancados.length > 1 && el("label", { class: "livro-escolha" }, "Grau",
    el("select", { onchange: (e) => { location.search = `?grau=${e.target.value}`; } },
      alcancados.map(([k]) => el("option", { value: String(k), selected: k === n }, gradeLabel(k)))));
  app.replaceChildren(
    el("div", { class: "flor-barra" },
      el("a", { class: "link link-ouro", href: "perfil.html#historico" }, icon("seta", "16"), "Voltar ao perfil"),
      escolha,
      el("button", { type: "button", class: "btn btn-pequeno", onclick: () => print() }, "Imprimir ou salvar em PDF"),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => imagem(me, n, data).toBlob((b) => {
        if (!b) return;
        const a = el("a", { href: URL.createObjectURL(b), download: `diploma-agora-grau-${n}.png`, hidden: true });
        document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }, "image/png") }, icon("arquivo", "16"), "Imagem para compartilhar")),
    el("article", { class: "diploma" },
      el("p", { class: "diploma-casa" }, "Ágora"),
      el("agora-selo", { nivel: String(n), tamanho: "120" }),
      el("p", { class: "diploma-formula" }, "Faz-se saber que"),
      el("p", { class: "diploma-nome" }, me.name || me.nickname || "—"),
      el("p", { class: "diploma-formula" }, "subiu os degraus da escada e chegou ao"),
      el("p", { class: "diploma-grau" }, n === 8 ? g.nome : gradeLabel(n)),
      el("p", { class: "diploma-planeta" }, n === 8 ? g.planeta : `${g.nome} · céu de ${g.planeta} · ${g.metal}`),
      el("p", { class: "diploma-data" }, `Em ${porExtenso(data)}.`),
      el("p", { class: "diploma-numero numero" }, `Membro nº ${String(me.member_number ?? 0).padStart(4, "0")}`),
      el("div", { class: "filete-ouro", role: "presentation" }),
      el("p", { class: "diploma-assinatura" }, "Pela Escada da Ágora")));
}

try {
  const { data: me, error } = await sb.rpc("my_profile");
  if (error) throw error;
  const alcancados = grausAlcancados(me);
  if (!alcancados.length) {
    app.replaceChildren(vazio({ nivel: 0, texto: "O primeiro diploma chega com o Grau I.", acao: { href: "portal.html", label: "Voltar ao portal" } }));
  } else {
    const pedido = Number(new URLSearchParams(location.search).get("grau"));
    const [n, data] = alcancados.find(([k]) => k === pedido) ?? alcancados.at(-1);
    render(me, n, data, alcancados);
  }
} catch (err) {
  app.replaceChildren(vazio({ nivel: 0, texto: authMessage(err), acao: { href: "perfil.html", label: "Voltar ao perfil" } }));
} finally {
  app.removeAttribute("aria-busy");
}
