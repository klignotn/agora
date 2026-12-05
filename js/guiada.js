// @ts-check
// Sessão guiada do ofício diário (meditacao.html?oficio=1): a etapa atual, um passo de cada vez.
// Contagem regressiva por passo, sino suave na troca de passo e mais longo no fim, barra de progresso
// da sessão inteira, pausar e pular. Nos passos de Fixação e Imagem a tela escurece com o sigilo.
import { authMessage, el, icon, sb, signedUrl, todayBR, toast } from "./sb.js";
import { sigilo, sino } from "./ui.js";

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const duracao = (s) => (s % 60 ? (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`) : `${s / 60} min`);

export function iniciarGuiada({ app, me, oficio }) {
  const st = oficio.stage;
  const passos = st.steps ?? [];

  // A versão em áudio da etapa (bucket "praticas"): só para quem assina; o link é assinado e curto.
  function audioGuiado() {
    if (!st.audio_path) return null;
    if (!me?.subscribed) {
      return el("p", { class: "magia-trancado" }, icon("cadeado", "16"),
        el("span", {}, "Esta etapa tem uma versão guiada em áudio, para assinantes. "),
        el("a", { class: "link link-ouro", href: "assinar.html" }, "Assinar"));
    }
    const audio = el("audio", { controls: true, preload: "none", class: "magia-audio", "aria-label": `Áudio guiado: ${st.title}` });
    signedUrl("praticas", st.audio_path).then((u) => { audio.src = u; }).catch(() => {});
    return el("div", { class: "guiada-audio" },
      el("p", { class: "rotulo" }, "Versão guiada em áudio"), audio,
      el("p", { class: "ajuda" }, "A mesma etapa, conduzida em voz. Ouça antes de começar ou durante a sessão."));
  }

  function preparo() {
    app.replaceChildren(el("div", { class: "guiada" },
      el("p", { class: "rotulo" }, `Ofício de hoje · Prática · Etapa ${st.position} de 8`),
      el("h1", {}, st.title),
      st.text_base && el("p", { class: "prosa" }, st.text_base),
      el("ol", { class: "guiada-passos" }, passos.map((p, i) => el("li", {}, el("span", {}, `${i + 1}. ${p.titulo}`), el("span", {}, duracao(p.segundos))))),
      el("p", { class: "secundario" }, `${st.duration_min} minutos · sessão ${Math.min(st.sessions + 1, st.min_sessions)} de ${st.min_sessions} desta etapa${oficio.practice_done ? " (a de hoje já está feita)" : ""}.`),
      audioGuiado(),
      el("button", { type: "button", class: "btn btn-largo", onclick: sessao }, "Começar"),
      el("p", { class: "ajuda" }, "Um sino suave marca a troca de passo; um mais longo, o fim. Deixe o som ligado. A respiração é sempre natural: se um passo não couber no tempo, siga com o sino."),
      el("a", { class: "link link-ouro", href: "portal.html#oficio" }, icon("seta", "16"), "Voltar ao ofício")));
  }

  async function sessao() {
    const total = passos.reduce((s, p) => s + p.segundos, 0);
    let i = 0, resta = passos[0].segundos, feitos = 0, pausado = false, fim = false, pulou = false;
    let lock = null;
    try { lock = await navigator.wakeLock?.request("screen"); } catch { /* a tela pode apagar sozinha */ }

    const barra = el("span");
    const conta = el("span");
    const contaTotal = el("span");
    const titulo = el("h2", { class: "guiada-titulo" });
    const texto = el("p", { class: "guiada-texto" });
    const relogio = el("p", { class: "guiada-relogio", "aria-live": "off" });
    const figura = el("div", { class: "guiada-sigilo" });
    const bPausa = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => {
      pausado = !pausado;
      bPausa.textContent = pausado ? "Continuar" : "Pausar";
    } }, "Pausar");
    const bPular = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => { pulou = true; proximo(); } }, "Pular passo");
    const bSair = el("button", { type: "button", class: "link", onclick: () => terminar(true) }, "Encerrar");
    const tela = el("div", { class: "guiada-tela", role: "dialog", "aria-modal": "true", "aria-label": `Prática: ${st.title}` },
      el("div", { class: "guiada-topo" },
        el("div", { class: "guiada-barra", role: "progressbar", "aria-label": "Progresso da sessão" }, barra),
        el("div", { class: "guiada-conta" }, conta, contaTotal)),
      el("div", { class: "guiada-meio", "aria-live": "polite" }, figura, titulo, texto, relogio),
      el("div", { class: "guiada-acoes" }, bPausa, bPular, bSair));
    document.body.append(tela);
    document.body.classList.add("em-pratica");

    const mostra = () => {
      const p = passos[i];
      tela.classList.toggle("escura", Boolean(p.sigilo));
      figura.replaceChildren(p.sigilo ? sigilo(Math.min(320, Math.round(innerHeight * .38))) : "");
      titulo.textContent = p.titulo;
      texto.textContent = p.texto;
      conta.textContent = `Passo ${i + 1} de ${passos.length}`;
    };
    const atualiza = () => {
      relogio.textContent = fmt(resta);
      const pct = Math.min(100, ((feitos + passos[i].segundos - resta) / total) * 100);
      barra.style.width = `${pct}%`;
      barra.parentElement.setAttribute("aria-valuenow", String(Math.round(pct)));
      contaTotal.textContent = `faltam ${fmt(Math.max(0, total - feitos - (passos[i].segundos - resta)))}`;
    };
    function proximo() {
      if (fim) return;
      feitos += passos[i].segundos;
      i += 1;
      if (i >= passos.length) return terminar(false);
      resta = passos[i].segundos;
      sino({ volume: .2, duracao: 3 });
      mostra();
      atualiza();
    }
    const inicio = Date.now();
    let ultimo = Date.now();
    const timer = setInterval(() => {
      const agora = Date.now();
      const passou = Math.round((agora - ultimo) / 1000);
      if (passou < 1) return;
      ultimo += passou * 1000;
      if (pausado) return;
      resta -= passou;
      if (resta <= 0) proximo(); else atualiza();
    }, 250);
    function terminar(antes) {
      if (fim) return;
      fim = true;
      clearInterval(timer);
      sino({ volume: .35, duracao: 8 });
      lock?.release?.();
      tela.remove();
      document.body.classList.remove("em-pratica");
      // Pausas e passos pulados contam pelo tempo de fato sustentado.
      const minutos = antes || pulou ? Math.max(.1, Math.round(((Date.now() - inicio) / 60000) * 10) / 10) : st.duration_min;
      registro(minutos, antes);
    }
    sino({ volume: .3, duracao: 5 });
    mostra();
    atualiza();
  }

  async function registro(minutos, antes) {
    let atual = oficio;
    if (!oficio.practice_done) {
      const { data, error } = await sb.rpc("complete_task", { p_kind: "pratica", p_minutes: minutos });
      if (error) toast(authMessage(error), "erro"); else atual = data;
    }
    const linha = el("input", { type: "text", id: "g-linha", maxlength: "300", autocomplete: "off", placeholder: "Uma frase basta." });
    const viu = el("textarea", { id: "g-viu", maxlength: "20000", rows: "4", placeholder: "Cores, formas, a imagem que ficou; no corpo, no ânimo, na atenção." });
    const msg = el("p", { class: "erro", role: "alert", hidden: true });
    app.replaceChildren(el("div", { class: "guiada" },
      el("p", { class: "rotulo" }, antes ? "Sessão encerrada antes" : "Sessão completa"),
      el("h1", {}, "O que ficou da prática"),
      el("p", { class: "secundario" }, `Etapa ${st.position} · ${st.title} · ${String(minutos).replace(".", ",")} min${atual.practice_done ? " · registrada no ofício de hoje" : ""}.`),
      el("form", { class: "formulario", onsubmit: async (e) => {
        e.preventDefault();
        msg.hidden = true;
        if (!atual.journal_done && linha.value.trim()) {
          const { data, error } = await sb.rpc("complete_task", { p_kind: "diario", p_note: linha.value.trim() });
          if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
          atual = data;
        }
        if (viu.value.trim()) {
          const { error } = await sb.from("journal_entries").insert({
            kind: "meditacao", date: todayBR(), grade_level: me.grade_level, profile_id: me.id,
            title: `Ofício · Etapa ${st.position}: ${st.title}`, duration_min: minutos, body: viu.value.trim(),
          });
          if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
        }
        toast(atual.completed_at ? "Dia completo. A estrela está acesa." : "Registrado.");
        location.href = "portal.html#oficio";
      } },
        !atual.journal_done && el("div", {}, el("label", { for: "g-linha" }, `Pergunta do dia: ${st.question}`), linha),
        el("div", {}, el("label", { for: "g-viu" }, "O que você viu e sentiu (opcional, vai para o diário de meditação)"), viu),
        msg,
        el("button", { type: "submit", class: "btn btn-largo" }, "Guardar"),
        el("a", { class: "link", href: "portal.html#oficio" }, "Voltar ao ofício sem escrever"))));
    (atual.journal_done ? viu : linha).focus();
  }

  preparo();
}
