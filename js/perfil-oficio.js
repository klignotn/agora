// Perfil: céu do grau (ao lado da vela), insígnias, selos de etapa e o Florilégio.
import { authMessage, el, icon, nivelPratica, praticaLiberada, sb, toast } from "./sb.js";
import { GRAVURAS } from "./ui.js";
import { renderConstancia, renderVelaApagada } from "./constancia.js";
import { abrirLeitura, ceuSvg, dataCurta, dataLonga, diaDoPlaneta, estrelaSvg, INSIGNIAS, PLANETAS } from "./oficio.js";

/** A vela passa a vir do ofício: completo no horário = 1, fora do horário = 0,5, recuperado = 0,5. */
export const presencasDoOficio = (offices) => (offices ?? [])
  .filter((o) => o.completed_at)
  .map((o) => ({ date: o.date, at: o.completed_at, no_horario: Boolean(o.on_time && !o.recovered) }));

function section(id, title, ...children) {
  return el("section", { class: "bloco", id, "aria-labelledby": `t-${id}` }, el("h2", { id: `t-${id}` }, title), ...children);
}

// ---------- Céu do grau + vela ----------

export function renderCeuSection({ me, sky, badges, offices, eventos, stage }) {
  if (!praticaLiberada(me)) {
    return section("ceu", "Céu e vela", el("div", { id: "constancia" }, renderVelaApagada()));
  }
  const detalhe = el("p", { class: "ceu-detalhe", "aria-live": "polite" }, "Toque numa estrela para ver o dia e a mansão.");
  const ceu = sky
    ? el("figure", { class: "ceu" },
        ceuSvg(sky, (m, estado) => {
          detalhe.replaceChildren(el("strong", {}, `Mansão ${m.n} · ${m.name}`), el("br"),
            `${dataLonga(m.date)} · ${diaDoPlaneta(m.planet)} · ${estado}`);
        }),
        el("figcaption", {},
          detalhe,
          el("div", { class: "ceu-legenda" },
            el("span", {}, estrelaSvg("ouro", 14), "dia completo"),
            el("span", {}, estrelaSvg("prata", 14), "recuperado na Vigília"),
            el("span", {}, el("span", { class: "ceu-ponto", "aria-hidden": "true" }, "·"), "apagado")),
          el("p", { class: "ajuda" }, `Lunação aberta na lua cheia de ${dataCurta(sky.lunation_start)}. ${sky.crowns ? `Coroas da Lua neste grau: ${sky.crowns}.` : "Acenda as 28 mansões numa lunação para ganhar a Coroa da Lua."}`)))
    : el("p", { class: "secundario" }, "O céu aparece quando o ofício diário começar.");

  return section("ceu", "Céu e vela",
    el("p", { class: "secundario prosa intro-secao" }, "Cada dia de ofício completo acende uma estrela. No Grau I, as estrelas são as 28 mansões da Lua, uma por dia da lunação."),
    el("div", { class: "ceu-e-vela" }, ceu,
      el("div", { id: "constancia" }, renderConstancia({ presencas: presencasDoOficio(offices), meetings: eventos, me }))),
    renderInsignias({ me, badges }),
    renderSelosEtapa({ sky, badges, stage }));
}

function renderInsignias({ me, badges }) {
  const tem = (code) => badges.filter((b) => b.code === code && b.grade_level === nivelPratica(me));
  const gravura = GRAVURAS[nivelPratica(me)];
  const lista = Object.entries(INSIGNIAS).map(([code, info]) => {
    const n = tem(code).length;
    return el("li", { class: `insignia${n ? "" : " bloqueada"}${code === "tres_luas" && n ? " insignia-dourada" : ""}`, title: info.desc },
      estrelaSvg(n ? "ouro" : "prata", 18),
      el("span", {}, info.nome, code === "coroa_lua" && n > 1 ? ` ×${n}` : ""),
      el("span", { class: "sr-only" }, n ? " (conquistada)" : ` (ainda não: ${info.desc})`),
      n > 0 && el("a", { class: "link insignia-compartilhar", href: `conversa.html?anexo=insignia:${code}` }, "Compartilhar"));
  });
  const coroa = tem("coroa_lua").length > 0;
  const toggle = el("label", { class: "check" },
    el("input", { type: "checkbox", checked: me.show_badges !== false, onchange: async (e) => {
      const alvo = e.currentTarget;
      const { error } = await sb.from("profiles").update({ show_badges: alvo.checked }).eq("id", me.id);
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me.show_badges = alvo.checked;
      toast(alvo.checked ? "Os outros membros veem as suas insígnias." : "As suas insígnias ficam só para você.");
    } }),
    "Mostrar minhas insígnias aos outros membros");
  return el("div", { class: "insignias-area" },
    el("p", { class: "rotulo" }, "Insígnias"),
    el("ul", { class: "insignias" }, lista),
    coroa && gravura && el("p", { class: "ajuda" }, "A Coroa da Lua liberou a gravura do planeta em alta resolução: ",
      el("a", { class: "link link-ouro", href: `img/gravuras/${gravura.arq}.jpg`, download: "" }, "baixar a gravura"), "."),
    toggle,
    el("p", { class: "ajuda" }, "Nenhuma insígnia é requisito de grau: elas mostram o caminho feito, não liberam a subida."));
}

function renderSelosEtapa({ sky, badges, stage }) {
  const etapas = sky?.stages ?? [];
  if (!etapas.length) return null;
  const feitas = new Set(badges.filter((b) => b.code.startsWith("etapa_")).map((b) => Number(b.code.slice(6))));
  return el("div", { class: "selos-area" },
    el("p", { class: "rotulo" }, "Selos de etapa"),
    el("ol", { class: "selos-etapa" }, etapas.map((e) => {
      const estado = feitas.has(e.position) ? "feito" : stage?.position === e.position ? "atual" : "";
      return el("li", { class: `selo-etapa ${estado}`.trim() },
        el("span", { class: "selo-etapa-disco", "aria-hidden": "true" }, String(e.position)),
        el("span", {}, e.title),
        el("span", { class: "sr-only" }, estado === "feito" ? " (concluída)" : estado === "atual" ? ` (em curso: ${stage.sessions} de ${stage.min_sessions} sessões)` : " (por vir)"));
    })),
    stage && el("p", { class: "ajuda" }, `Etapa ${stage.position}: ${stage.sessions} de ${stage.min_sessions} sessões. ${stage.locked_next ? "A próxima abre no próximo subgrau." : "A próxima etapa abre depois de sete sessões feitas."}`));
}

// ---------- Florilégio ----------

export function renderFlorilegioSection({ flor, refresh }) {
  if (!flor) return null;
  const vig = flor.vigil ?? {};
  const podeRecuperar = vig.aberta && !flor.recovered_today;
  const abertos = (flor.open ?? []).map((c) => [c.date, el("button", {
    type: "button", class: `cartao-flor${c.recovered ? " prata" : ""}${c.kind === "raro" ? " raro" : ""}`,
    onclick: () => abrirLeitura(c, { rotulo: `${c.kind === "raro" ? "Fragmento raro · " : ""}${dataLonga(c.date)} · ${diaDoPlaneta(c.planet)} ${PLANETAS[c.planet]?.simbolo ?? ""}` }),
  },
    el("span", { class: "cartao-flor-data" }, el("span", {}, dataCurta(c.date)), el("span", { "aria-hidden": "true" }, PLANETAS[c.planet]?.simbolo)),
    el("span", { class: "cartao-flor-titulo" }, c.title),
    el("span", { class: "cartao-flor-fonte" }, c.kind === "raro" ? "Fragmento raro da Coroa da Lua" : c.recovered ? "Recuperado na Vigília" : (c.source ?? "").split(/[,.]/)[0]))]);
  const selados = (flor.sealed ?? []).map((c) => [c.date, el("div", { class: "cartao-flor selado" },
    el("span", { class: "selo-cera", "aria-hidden": "true" }, PLANETAS[c.planet]?.simbolo ?? "✶"),
    el("span", { class: "cartao-flor-data" }, `${dataCurta(c.date)} · ${diaDoPlaneta(c.planet)}`),
    el("span", { class: "sr-only" }, "Cartão selado"),
    podeRecuperar && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
      e.currentTarget.disabled = true;
      const { data, error } = await sb.rpc("recover_day", { p_date: c.date });
      if (error) { e.currentTarget.disabled = false; return toast(authMessage(error), "erro"); }
      toast("Dia recuperado. A estrela acende em prata.");
      abrirLeitura(data, { rotulo: `Recuperado na Vigília · ${dataLonga(data.date)}` });
      refresh?.();
    } }, "Recuperar"))]);

  return section("florilegio", "Florilégio",
    el("div", { class: "florilegio-topo" },
      el("p", { class: "secundario" }, `${abertos.length} ${abertos.length === 1 ? "leitura guardada" : "leituras guardadas"}${selados.length ? ` · ${selados.length} ${selados.length === 1 ? "dia selado" : "dias selados"}` : ""}`),
      abertos.length > 0 && el("a", { class: "btn btn-linha btn-pequeno", href: "florilegio.html" }, icon("arquivo", "16"), "Baixar meu Florilégio")),
    vig.aberta
      ? el("p", { class: "ajuda" }, flor.recovered_today ? "Vigília aberta. Você já recuperou um dia hoje; amanhã pode recuperar outro."
        : `Vigília aberta até ${dataCurta(vig.selo)}: escolha um dia selado para recuperar (um por dia).`)
      : selados.length > 0 && el("p", { class: "ajuda" }, vig.selo
        ? `Os dias selados reabrem uma única vez, na Vigília, de ${dataCurta(vig.inicio)} a ${dataCurta(vig.selo)}, a semana antes da noite de selo.`
        : "Os dias selados reabrem uma única vez, na Vigília, a semana antes de cada noite de selo."),
    abertos.length || selados.length
      ? el("div", { class: "florilegio-grade" }, [...abertos, ...selados].sort((a, b) => a[0].localeCompare(b[0])).map(([, n]) => n))
      : el("p", { class: "secundario" }, "Cada leitura do dia que você guardar vira um cartão aqui."));
}

