// Tela da conversa da dupla: quem é, a pergunta do mês, um roteiro, cronômetro de 20 minutos
// e o registro "Conversamos" (uma conversa por semana para a dupla toda).
import { authMessage, avatar, el, GRADE_COLUMNS, icon, requireSession, sb, setGradeAccent, toast } from "./sb.js";
import { horaCurta, nomeSala, PERGUNTA_PADRAO, proximaConversa, quandoCurto, ROTEIRO, salaAberta, TEXTO_DUPLA } from "./dupla.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

const DURACAO = 20 * 60;
let d, grade, me;

function render() {
  const prox = proximaConversa(d);
  const nomes = (d.membros ?? []).map((m) => m.nickname || m.name);
  const min = grade?.min_checkins ?? 0;

  app.replaceChildren(
    el("p", { class: "rotulo" }, "Conversa da dupla"),
    el("h1", { class: "sessao-titulo" }, nomes.length ? `Você e ${nomes.join(" e ")}` : "Sua dupla"),
    el("ul", { class: "dupla-membros sessao-membros" }, (d.membros ?? []).map((m) => el("li", {}, avatar(m, "m"), el("p", { class: "dupla-nome" }, m.nickname || m.name)))),
    d.call_url && el("div", { class: `dupla-proxima${salaAberta(prox) ? " agora" : ""}` },
      icon("conversar", "16"),
      el("p", {}, prox ? `${quandoCurto(prox)}, ${horaCurta(d.time_local)}` : "Sala da dupla"),
      el("a", { class: "btn btn-pequeno", href: d.call_url, target: "_blank", rel: "noopener" }, `Entrar no ${nomeSala(d.call_url)}`, icon("seta-fora", "16"))),

    el("section", { class: "sessao-pergunta", "aria-labelledby": "t-pergunta" },
      el("p", { class: "rotulo", id: "t-pergunta" }, "Pergunta do mês"),
      el("p", { class: "sessao-pergunta-texto" }, grade?.journal_question || PERGUNTA_PADRAO)),

    el("section", { "aria-labelledby": "t-roteiro" },
      el("p", { class: "rotulo", id: "t-roteiro" }, "Roteiro"),
      el("ol", { class: "sessao-roteiro" }, ROTEIRO.map((q) => el("li", {}, q)))),

    renderTimer(),

    el("section", { class: "sessao-fim", "aria-live": "polite" }, renderCheckin(min)),
    el("p", { class: "ajuda sessao-nota" }, TEXTO_DUPLA),
    el("a", { class: "link link-ouro", href: "portal.html#dupla" }, icon("seta", "16"), "Voltar ao portal"));
}

function renderTimer() {
  let restante = DURACAO;
  let timer = null;
  const mostrador = el("p", { class: "cronometro numero", role: "timer", "aria-live": "off" }, "20:00");
  const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  const iniciar = el("button", { type: "button", class: "btn", onclick: () => {
    if (timer) {
      clearInterval(timer); timer = null;
      iniciar.textContent = "Continuar";
      return;
    }
    if (restante === 0) restante = DURACAO;
    iniciar.textContent = "Pausar";
    timer = setInterval(() => {
      restante = Math.max(0, restante - 1);
      mostrador.textContent = fmt(restante);
      if (restante === 0) {
        clearInterval(timer); timer = null;
        iniciar.textContent = "Recomeçar";
        mostrador.classList.add("fim");
        toast("Vinte minutos. Antes de sair, registrem a conversa.");
        document.querySelector(".sessao-fim button")?.focus();
      }
    }, 1000);
  } }, "Começar");
  const zerar = el("button", { type: "button", class: "btn btn-linha", onclick: () => {
    clearInterval(timer); timer = null; restante = DURACAO;
    mostrador.textContent = fmt(restante);
    mostrador.classList.remove("fim");
    iniciar.textContent = "Começar";
  } }, "Zerar");
  return el("section", { class: "sessao-cronometro", "aria-label": "Cronômetro de 20 minutos" }, mostrador, el("div", { class: "item-acoes" }, iniciar, zerar));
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
      e.currentTarget.disabled = true;
      const { error } = await sb.rpc("seal_checkin", { p_group: d.group_id });
      if (error) { e.currentTarget.disabled = false; return toast(authMessage(error), "erro"); }
      d.checked_this_week = true;
      d.checked_by_name = me.nickname || me.name;
      d.my_checkins += 1;
      toast("Conversa registrada.");
      e.currentTarget.closest(".sessao-fim").replaceChildren(...renderCheckin(min));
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
  const g = await sb.from("grades").select(GRADE_COLUMNS).eq("level", d.grade_level ?? me.grade_level).maybeSingle();
  grade = g.data;
  render();
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)),
    el("a", { class: "link link-ouro", href: "portal.html#dupla" }, "Voltar ao portal"));
} finally {
  app.removeAttribute("aria-busy");
}
