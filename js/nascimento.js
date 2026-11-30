// O dia e a hora planetária do nascimento (Magia na Prática). A data, a hora e a cidade do nascimento
// ficam só no aparelho: o cálculo (nascer e pôr do sol da cidade, as doze horas do dia e as doze da
// noite) roda aqui, e o banco guarda apenas os dois planetas, para o cartão do perfil.
// A imagem para compartilhar é desenhada num canvas, sem nenhum dado pessoal além dos planetas.
import { CIDADES, diaPlanetario, diaValido, PLANETAS } from "./horas.js";
import { authMessage, el, icon, sb, toast } from "./sb.js";

// O céu de cada planeta na escada da Ágora (o Grau 0 é a porta; a Oitava fica acima de Saturno).
const GRAU_DO_PLANETA = { lua: "I", mercurio: "II", venus: "III", sol: "IV", marte: "V", jupiter: "VI", saturno: "VII" };
const REGE = {
  sol: "o centro e a vontade: o que brilha por si",
  lua: "o que cresce e míngua: a memória, os sonhos, as marés da alma",
  marte: "a coragem e o corte: a força que separa e defende",
  mercurio: "a palavra e a passagem: o intérprete entre os mundos",
  jupiter: "a medida generosa: a lei, a fortuna e o dom",
  venus: "a harmonia e o desejo: o que une e embeleza",
  saturno: "o tempo e o limite: a forma que dura",
};

/** O instante (UTC) de uma data e hora locais num fuso, inclusive com o horário de verão de cada época. */
export function instanteLocal(data, hora, tz) {
  const [y, m, d] = data.split("-").map(Number);
  const [h, mi] = hora.split(":").map(Number);
  const alvo = Date.UTC(y, m - 1, d, h, mi);
  const desvio = (t) => {
    const partes = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit",
      day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((p) => [p.type, p.value]));
    return Date.UTC(+partes.year, +partes.month - 1, +partes.day, +partes.hour, +partes.minute) - t;
  };
  let t = alvo - desvio(alvo);
  t = alvo - desvio(t);
  return new Date(t);
}

/** { dia, hora } planetários do instante na cidade, ou null perto dos polos. */
export function planetasDoNascimento(instante, lat, lng) {
  const dia = diaPlanetario(instante, lat, lng);
  if (!diaValido(dia)) return null;
  const h = dia.horas.find((x) => instante >= x.inicio && instante < x.fim);
  return h ? { dia: dia.regente, hora: h.planeta, noite: h.noite } : null;
}

const de = (p) => `${PLANETAS[p].artigo} ${PLANETAS[p].nome}`;

function imagem(r) {
  const c = document.createElement("canvas");
  c.width = 1080; c.height = 1920;
  const g = c.getContext("2d");
  g.fillStyle = "#0D0E18"; g.fillRect(0, 0, c.width, c.height);
  g.strokeStyle = "rgba(201,164,90,.6)"; g.lineWidth = 3; g.strokeRect(60, 60, 960, 1800);
  g.textAlign = "center"; g.fillStyle = "#C9A45A";
  g.font = "500 44px Inter, sans-serif"; g.fillText("O CÉU DO MEU NASCIMENTO", 540, 330);
  g.font = "400 260px 'Cormorant Garamond', serif"; g.fillText(`${PLANETAS[r.dia].simbolo} ${PLANETAS[r.hora].simbolo}`, 540, 760);
  g.fillStyle = "#EDE6D6"; g.font = "400 76px 'Cormorant Garamond', serif";
  g.fillText(`Nasci num dia ${de(r.dia)},`, 540, 1000);
  g.fillText(`na hora ${de(r.hora)}.`, 540, 1100);
  g.fillStyle = "rgba(237,230,214,.7)"; g.font = "400 40px Inter, sans-serif";
  g.fillText("Descubra o seu em novaagora.org", 540, 1700);
  g.fillStyle = "#C9A45A"; g.font = "400 64px 'Cormorant Garamond', serif"; g.fillText("Ágora", 540, 1600);
  return c;
}

export function secaoNascimento({ me, assinante, assinarHref }) {
  const resultado = el("div", { class: "nascimento-resultado", "aria-live": "polite" });
  const data = el("input", { id: "nasc-data", type: "date", required: true, max: new Date().toISOString().slice(0, 10) });
  const hora = el("input", { id: "nasc-hora", type: "time", required: true });
  const cidade = el("select", { id: "nasc-cidade" }, CIDADES.map((c) => el("option", { value: c.id }, c.nome)));
  cidade.value = CIDADES.find((c) => c.nome === me.city)?.id ?? "sao-paulo";

  function mostrar(r, { salvo = false } = {}) {
    const salvar = el("button", { type: "button", class: "btn btn-pequeno", onclick: async () => {
      const { error } = await sb.rpc("salvar_nascimento", { p_dia: r.dia, p_hora: r.hora });
      if (error) return toast(authMessage(error), "erro");
      toast("Guardado no seu cartão de membro.");
    } }, "Guardar no meu cartão");
    const baixar = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => {
      imagem(r).toBlob((b) => {
        if (!b) return;
        const a = el("a", { href: URL.createObjectURL(b), download: "meu-ceu-de-nascimento.png", hidden: true });
        document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
      }, "image/png");
    } }, icon("arquivo", "16"), "Baixar a imagem");
    resultado.replaceChildren(
      el("p", { class: "nascimento-frase" }, `${PLANETAS[r.dia].simbolo} Você nasceu num dia ${de(r.dia)}, na hora ${de(r.hora)} ${PLANETAS[r.hora].simbolo}.`),
      el("dl", { class: "fatos" },
        el("div", {}, el("dt", {}, `Dia ${de(r.dia)}`), el("dd", {}, `Rege ${REGE[r.dia]}. Na escada da Ágora, é o céu do Grau ${GRAU_DO_PLANETA[r.dia]}.`)),
        el("div", {}, el("dt", {}, `Hora ${de(r.hora)}`), el("dd", {}, `Rege ${REGE[r.hora]}. É o céu do Grau ${GRAU_DO_PLANETA[r.hora]}.`))),
      el("p", { class: "ajuda" }, "Na tradição, o regente do dia dá o tom e o da hora, a porta: um bom planeta para as práticas que você marca."),
      el("div", { class: "item-acoes" }, !salvo && salvar, baixar));
  }

  const form = el("form", { class: "nascimento-form", onsubmit: (e) => {
    e.preventDefault();
    const c = CIDADES.find((x) => x.id === cidade.value);
    if (!data.value || !hora.value || !c) return;
    const r = planetasDoNascimento(instanteLocal(data.value, hora.value, c.tz), c.lat, c.lng);
    if (!r) return toast("Não foi possível calcular para esta data.", "erro");
    mostrar(r);
  } },
    el("div", { class: "linha-campos" },
      el("div", {}, el("label", { for: "nasc-data" }, "Data"), data),
      el("div", {}, el("label", { for: "nasc-hora" }, "Hora"), hora),
      el("div", {}, el("label", { for: "nasc-cidade" }, "Cidade (ou a capital mais perto)"), cidade)),
    el("p", { class: "ajuda" }, "A data, a hora e a cidade não saem deste aparelho. Se guardar, ficam só os dois planetas."),
    el("button", { type: "submit", class: "btn btn-pequeno" }, "Calcular"));

  if (me.nascimento_dia && me.nascimento_hora) mostrar({ dia: me.nascimento_dia, hora: me.nascimento_hora }, { salvo: true });

  return el("section", { class: "bloco nascimento", id: "nascimento", "aria-labelledby": "t-nascimento" },
    el("h2", { id: "t-nascimento" }, "O céu do seu nascimento"),
    el("p", { class: "secundario prosa" }, "Cada dia tem um planeta regente, e cada hora também. Com a data, a hora e a cidade em que você nasceu, dá para saber sob qual dia e qual hora planetária você chegou."),
    assinante ? el("div", {}, form, resultado)
      : el("p", { class: "magia-trancado" }, icon("cadeado", "16"), el("span", {}, "O cálculo é para assinantes. "),
        el("a", { class: "link link-ouro", href: assinarHref }, "Assinar")));
}
