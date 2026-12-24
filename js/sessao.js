// Tela da conversa da dupla: quem é, a sala de vídeo (direto entre os aparelhos, ver video.js),
// a pergunta do mês, um roteiro, cronômetro de 20 minutos (liga sozinho quando a dupla se conecta)
// e o registro "Conversamos" (uma conversa por semana para a dupla toda).
import { authMessage, avatar, el, icon, ajustarNavegacao, requireSession, sb, setGradeAccent, toast } from "./sb.js";
import { salaDeVideo } from "./video.js";
import { horaCurta, nomeSala, PERGUNTA_PADRAO, proximaConversa, quandoCurto, ROTEIRO, salaAberta, TEXTO_DUPLA } from "./dupla.js";
import { filete } from "./ui.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const DURACAO = 20 * 60;
let d, grade, me, pergunta;

function render() {
  const prox = proximaConversa(d);
  const nomes = (d.membros ?? []).map((m) => m.nickname || m.name.split(" ")[0]);
  const min = grade?.min_checkins ?? 0;

  const cronometro = renderTimer();
  // Quanto tempo a dupla ficou ligada nesta visita (para lembrar do registro ao sair).
  let ligadosDesde = null, ligadosSeg = 0;
  const sala = salaDeVideo({
    grupo: d.group_id,
    me: { id: me.id, nome: me.nickname || me.name.split(" ")[0] },
    outros: nomes,
    planoB: d.call_url
      ? { href: d.call_url, label: `Usar o link de vocês (${nomeSala(d.call_url)})` }
      : { href: "https://meet.google.com/new", label: "Abrir uma sala no Google Meet e mandar o link na conversa da dupla" },
    aoMudar: (n) => {
      if (n > 0) {
        ligadosDesde ??= Date.now();
        cronometro.ligar();
      } else {
        if (ligadosDesde) { ligadosSeg += (Date.now() - ligadosDesde) / 1000; ligadosDesde = null; }
        cronometro.pausar();
      }
    },
  });
  // Ao sair depois de uma conversa de verdade (3 minutos ou mais), lembra do registro da semana.
  sala.addEventListener("saiu", () => {
    if (ligadosSeg >= 180 && !d.checked_this_week) {
      const fim = document.querySelector(".sessao-fim");
      fim?.classList.add("chegou");
      fim?.scrollIntoView({ block: "center", behavior: "smooth" });
      toast("Conversaram? Registrem a conversa da semana aqui.");
    }
  });

  app.replaceChildren(el("div", { class: "sessao com-video" },
    el("header", { class: "sessao-cabeca" },
      el("p", { class: "rotulo" }, "Conversa da dupla"),
      el("h1", { class: "sessao-titulo" }, nomes.length ? `Você e ${nomes.join(" e ")}` : "Sua dupla"),
      el("ul", { class: "dupla-membros sessao-membros" }, (d.membros ?? []).map((m) => el("li", {}, avatar(m, "s"), el("span", {}, m.nickname || m.name))))),

    el("div", { class: `sessao-palco${salaAberta(prox) ? " agora" : ""}` },
      sala,
      el("p", { class: "ajuda sessao-sala" },
        prox ? `Horário combinado: ${quandoCurto(prox)}, ${horaCurta(d.time_local)}. ` : "",
        d.call_url ? el("a", { class: "link", href: d.call_url, target: "_blank", rel: "noopener" }, `Preferem o link de vocês? Entrar no ${nomeSala(d.call_url)}`) : "")),

    el("div", { class: "sessao-lado" },
      el("section", { class: "sessao-pergunta", "aria-labelledby": "t-pergunta" },
        el("p", { class: "rotulo", id: "t-pergunta" }, "Pergunta do mês"),
        el("p", { class: "sessao-pergunta-texto" }, pergunta || grade?.journal_question || PERGUNTA_PADRAO)),
      cronometro,
      el("section", { class: "sessao-guia", "aria-labelledby": "t-roteiro" },
        el("p", { class: "rotulo", id: "t-roteiro" }, "Três perguntas para guiar"),
        el("ol", { class: "sessao-roteiro" }, ROTEIRO.map((q, i) => el("li", {}, el("span", { class: "romano", "aria-hidden": "true" }, ["I", "II", "III"][i]), q))))),

    el("section", { class: "sessao-fim", "aria-live": "polite" }, renderCheckin(min)),
    filete(),
    el("p", { class: "ajuda sessao-nota" }, TEXTO_DUPLA),
    el("a", { class: "link link-ouro", href: "portal.html#dupla" }, icon("seta", "16"), "Voltar ao portal")));
}

/** Cronômetro de 20 minutos dentro de um círculo que se esvazia. */
function renderTimer() {
  let restante = DURACAO;
  let timer = null;
  const R = 92, C = 2 * Math.PI * R;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 200 200");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="rgba(237,231,217,.12)" stroke-width="2"/>`
    + `<circle class="anel" cx="100" cy="100" r="${R}" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="0" transform="rotate(-90 100 100)"/>`;
  const anel = svg.querySelector(".anel");
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const mostrador = el("p", { class: "cronometro", role: "timer", "aria-live": "off", "aria-label": "Tempo restante" }, "20:00");
  const legenda = el("p", { class: "cronometro-legenda" }, "vinte minutos");
  const pinta = () => {
    mostrador.textContent = fmt(restante);
    anel.setAttribute("stroke-dashoffset", String(C * (1 - restante / DURACAO)));
  };
  const iniciar = el("button", { type: "button", class: "btn", onclick: () => alternar() }, "Começar");
  const alternar = () => {
    if (timer) {
      clearInterval(timer); timer = null;
      iniciar.textContent = "Continuar"; legenda.textContent = "pausado";
      return;
    }
    if (restante === 0) restante = DURACAO;
    iniciar.textContent = "Pausar"; legenda.textContent = "conversando";
    roda.classList.remove("fim");
    timer = setInterval(() => {
      restante = Math.max(0, restante - 1);
      pinta();
      if (restante === 0) {
        clearInterval(timer); timer = null;
        iniciar.textContent = "Recomeçar"; legenda.textContent = "tempo encerrado";
        roda.classList.add("fim");
        document.querySelector(".sessao-fim")?.classList.add("chegou");
        toast("Vinte minutos. Antes de sair, registrem a conversa.");
        // Em chamada, não rola a página (o vídeo fica onde está).
        document.querySelector(".sessao-fim button")?.focus({ preventScroll: Boolean(document.querySelector(".video-sala.dentro")) });
      }
    }, 1000);
  };
  const zerar = el("button", { type: "button", class: "btn btn-linha", onclick: () => {
    clearInterval(timer); timer = null; restante = DURACAO; pinta();
    roda.classList.remove("fim");
    iniciar.textContent = "Começar"; legenda.textContent = "vinte minutos";
  } }, "Zerar");
  const roda = el("div", { class: "cronometro-roda" }, svg, el("div", { class: "cronometro-centro" }, mostrador, legenda));
  const secao = el("section", { class: "sessao-cronometro", "aria-label": "Cronômetro de 20 minutos" }, roda, el("div", { class: "item-acoes" }, iniciar, zerar));
  // A sala de vídeo liga o cronômetro quando a dupla se conecta e pausa quando a ligação cai.
  secao.ligar = () => { if (!timer && restante > 0) alternar(); };
  secao.pausar = () => { if (timer) alternar(); };
  return secao;
}

function renderCheckin(min) {
  const progresso = () => min > 0
    ? `${Math.min(d.my_checkins, min)} de ${min} conversas para o próximo selo`
    : `${d.my_checkins} ${d.my_checkins === 1 ? "conversa registrada" : "conversas registradas"} neste grau`;
  if (d.checked_this_week) {
    return [el("p", { class: "tag tag-ok" }, icon("check", "16"), `Conversa desta semana registrada${d.checked_by_name ? ` por ${d.checked_by_name}` : ""}`),
      el("p", { class: "ajuda" }, `${progresso()}. Vale uma por semana para a dupla.`)];
  }
  return [
    el("button", { type: "button", class: "btn btn-largo", onclick: async (e) => {
      const botao = e.currentTarget;
      botao.disabled = true;
      const { error } = await sb.rpc("seal_checkin", { p_group: d.group_id });
      if (error) { botao.disabled = false; return toast(authMessage(error), "erro"); }
      d.checked_this_week = true;
      d.checked_by_name = me.nickname || me.name;
      d.my_checkins += 1;
      toast("Conversa registrada.");
      botao.closest(".sessao-fim").replaceChildren(...renderCheckin(min));
    } }, "Conversamos"),
    el("p", { class: "ajuda" }, `${progresso()}. Um de vocês registra; vale para os dois, uma vez por semana.`),
  ];
}

try {
  const id = new URLSearchParams(location.search).get("dupla");
  const [r, p] = await Promise.all([sb.rpc("my_relationships"), sb.rpc("my_profile")]);
  if (r.error) throw r.error;
  if (p.error) throw p.error;
  me = p.data;
  d = r.data?.dupla;
  if (!d || (id && id !== d.group_id)) throw new Error("Esta dupla não é a sua atual. Volte ao portal para ver a sua dupla.");
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  const [g, s] = await Promise.all([sb.rpc("graus_visiveis"),
    sb.from("subgrades").select("grade_level, position, journal_question")]);
  pergunta = s.data?.find((x) => x.grade_level === me.grade_level && x.position === me.subgrade)?.journal_question; // a da lua atual
  grade = g.data?.find((x) => x.level === (d.grade_level ?? me.grade_level)) ?? {};
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)),
    el("a", { class: "link link-ouro", href: "portal.html#dupla" }, "Voltar ao portal"));
} finally {
  app.removeAttribute("aria-busy");
}
