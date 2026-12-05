// Perfil, vista "Estudo": as monografias (uma por grau, do I ao VII, com o editor e as anotações) e
// os Cadernos da Ágora que a pessoa já pode ler.
import { assinarHref, authMessage, el, gradeLabel, icon, milhar, openFile, sb, textLabel, toast, TZ } from "./sb.js";
import { esqueleto, vazio } from "./ui.js";
import { botaoIA, renderAnalise } from "./ia.js";
import { analyses, feedback, fullGrade, grade, hasMono, me, monos, refresh, section, uid } from "./perfil-comum.js";

// Estrutura fixa da monografia, em espelho com a dos Cadernos.
const MODELO = [
  "## A pergunta do grau, e a minha resposta",
  "## Diálogo com as leituras (pelo menos duas, com a referência)",
  "## A prática, a partir do diário",
  "## O que é fonte e o que é interpretação minha",
].join("\n\n\n") + "\n";

const dateTimeBR = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
const STATUS = { rascunho: "Rascunho", enviada: "Enviada", em_leitura: "Em leitura", passa: "Passa", ainda_nao: "Ainda não" };
/** Palavras do texto, sem contar as linhas de título da estrutura ("## …"), como no servidor. */
const words = (s) => ((s ?? "").replace(/^[ \t]*#.*$/gm, "").trim().match(/\S+/g) ?? []).length;

// ---------- Minhas monografias ----------

export function renderMonographs() {
  const list = monos.length
    ? el("ul", { class: "itens" }, monos.map((m) => el("li", { class: "item" },
      el("div", { class: "linha-mono" },
        el("p", { class: "item-titulo" }, m.title || "Sem título"),
        el("span", { class: `status ${m.status}` }, STATUS[m.status])),
      el("p", { class: "item-det" }, [
        gradeLabel(m.grade_level),
        `${words(m.body)} palavras`,
        m.submitted_at ? `enviada em ${dateTimeBR(m.submitted_at)}` : `editada em ${dateTimeBR(m.updated_at)}`,
      ].join(" · ")),
      m.feedback && el("div", { class: "devolutiva" }, m.feedback),
      el("div", { class: "item-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => openEditor(m) },
          ["rascunho", "ainda_nao"].includes(m.status) ? "Continuar" : "Ver"),
        m.file_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => openFile(e, "monografias", m.file_path) }, "Arquivo")))))
    : vazio({ nivel: Math.max(1, me.grade_level), texto: me.grade_level === 0
      ? "A monografia começa no Grau I: uma por grau, até o VII."
      : "A monografia do grau ainda não começou. O rascunho fica só com você.",
      acao: me.grade_level > 0 && hasMono(me.grade_level) ? { label: "Começar o rascunho", onclick: () => openEditor(null) } : { href: "portal.html", label: "Voltar ao portal" } });

  const g = grade(me.grade_level);
  const falta = hasMono(me.grade_level) && !monos.some((m) => m.grade_level === me.grade_level);
  return section("monografias", "Minhas monografias",
    el("p", { class: "ajuda" }, "Uma monografia por grau, do I ao VII: é a prova do selo. Ela abre no subgrau 3 e vai até 14 dias antes do selo. Dois leitores sorteados respondem quatro perguntas com sim ou não; quatro “sim” passam, e qualquer “não” volta como “ainda não”, com um comentário dizendo o que falta. O diário é privado e não é avaliado."),
    hasMono(me.grade_level) && g.monograph_theme && el("p", { class: "nota" },
      `Tema do ${gradeLabel(me.grade_level)}: ${g.monograph_theme} ${milhar(g.monograph_min_words)} a ${milhar(g.monograph_max_words)} palavras.`),
    list,
    falta && el("div", { class: "acoes-form acoes-fim" },
      el("button", { type: "button", class: "btn btn-pequeno", onclick: () => openEditor(null) }, `Começar a monografia do ${gradeLabel(me.grade_level)}`)));
}

/** Abre a monografia do grau atual (ou começa uma) — usado pelo botão do portal. */
export function openCurrentMonograph() {
  if (!hasMono(me.grade_level)) return;
  openEditor(monos.find((m) => m.grade_level === me.grade_level) ?? null);
}

/** Painel recolhível do editor: as anotações que a pessoa fez nas leituras do grau, por leitura. */
function painelAnotacoes(level) {
  const corpo = el("div", { class: "anotacoes-corpo" }, esqueleto("texto"));
  const leituras = el("div", { class: "analises" });
  Promise.all([sb.rpc("grade_content", { p_level: level }), sb.from("reading_notes").select("reading_id, body, updated_at")])
    .then(([gc, ns]) => {
      const notas = new Map((ns.data ?? []).filter((n) => n.body?.trim()).map((n) => [n.reading_id, n]));
      const rs = (gc.data?.readings ?? []).filter((r) => notas.has(r.id));
      corpo.replaceChildren(rs.length
        ? el("ul", { class: "anotacoes-lista" }, rs.map((r) => el("li", {},
          el("p", { class: "anotacao-leitura" }, el("strong", {}, r.author), ` · ${r.title}${r.excerpt ? ` (${r.excerpt})` : ""}`),
          el("p", { class: "anotacao-texto" }, notas.get(r.id).body))))
        : el("p", { class: "ajuda" }, "Você ainda não anotou nenhuma leitura deste grau. As anotações ficam no Diário, na aba Leituras."));
      for (const a of analyses.filter((x) => x.kind === "anotacoes").slice(0, 1)) leituras.append(renderAnalise(a));
    })
    .catch(() => corpo.replaceChildren(el("p", { class: "erro" }, "Não foi possível carregar as anotações.")));
  return el("details", { class: "anotacoes-grau" },
    el("summary", {}, "Minhas anotações do grau", icon("abrir", "16")),
    corpo,
    el("div", { class: "item-acoes" },
      botaoIA({ label: "Analisar as anotações", me, payload: { kind: "anotacoes" }, onResult: (a) => { leituras.prepend(renderAnalise(a)); analyses.unshift(a); } })),
    leituras);
}

const PARTES = ["A pergunta do grau", "Diálogo com as leituras", "A prática", "Fonte e interpretação"];

/** Palavras de cada uma das 4 partes (pelos títulos "## …" do modelo). */
function palavrasPorParte(texto) {
  const partes = [0, 0, 0, 0];
  let i = -1;
  for (const linha of texto.split("\n")) {
    if (/^\s*#/.test(linha)) { i = Math.min(3, i + 1); continue; }
    if (i >= 0) partes[i] += (linha.trim().match(/\S+/g) ?? []).length;
  }
  return partes;
}

/** "agora", "há 10 s", "há 3 min" */
function haQuanto(t) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 5) return "agora";
  if (s < 60) return `há ${s} s`;
  if (s < 3600) return `há ${Math.round(s / 60)} min`;
  if (s < 86400) return `há ${Math.round(s / 3600)} h`;
  const dias = Math.round(s / 86400);
  return `há ${dias} ${dias === 1 ? "dia" : "dias"}`;
}

/**
 * Editor em tela cheia: coluna de 66ch, contador com a faixa do grau, as 4 partes como guia
 * e salvamento automático do rascunho ("salvo há 10 s").
 */
function openEditor(m) {
  const editable = !m || ["rascunho", "ainda_nao"].includes(m.status);
  const dlg = el("dialog", { class: "editor-tela", "aria-labelledby": "editor-titulo" });
  const erro = el("p", { role: "alert", hidden: true });
  let atual = m; // a linha salva (nasce no primeiro salvamento automático)
  let filePath = m?.file_path ?? null;
  let salvoEm = m ? new Date(m.updated_at).getTime() : null;
  let sujo = false;
  let salvando = null;

  // Graus com monografia ainda não começada (o atual primeiro); uma já existente fica no seu grau.
  const livres = Array.from({ length: me.grade_level + 1 }, (_, l) => me.grade_level - l)
    .filter((l) => hasMono(l) && !monos.some((x) => x.grade_level === l));
  const gradeSel = el("select", { id: "m-grau", disabled: !!m || !editable },
    (m ? [m.grade_level] : livres).map((l) => el("option", { value: l, selected: (m?.grade_level ?? me.grade_level) === l }, fullGrade(l))));
  const title = el("input", { id: "m-titulo", type: "text", maxlength: "200", value: m?.title ?? "", disabled: !editable, placeholder: "Título da monografia" });
  const body = el("textarea", { id: "m-texto", maxlength: "100000", disabled: !editable, spellcheck: "true" });
  body.value = m?.body || (editable ? MODELO : "");

  const tema = el("p", { class: "editor-tema" });
  const faixa = el("span", { class: "faixa-trilho" }, el("span", { class: "faixa-zona" }), el("span", { class: "faixa-agulha" }));
  const contador = el("p", { class: "contador", "aria-live": "polite" });
  const guia = el("ol", { class: "editor-guia" }, PARTES.map((p) => el("li", {}, el("span", { class: "guia-marca", "aria-hidden": "true" }), el("span", {}, p), el("span", { class: "guia-n" }))));
  const estado = el("p", { class: "editor-salvo", "aria-live": "polite" }, editable ? (salvoEm ? `Salvo ${haQuanto(salvoEm)}` : "Rascunho ainda não salvo") : STATUS[m.status]);

  const update = () => {
    const g = grade(Number(gradeSel.value));
    const n = words(body.value);
    const [min, max] = [g.monograph_min_words, g.monograph_max_words];
    tema.replaceChildren(...(g.monograph_theme ? [el("span", { class: "rotulo" }, "Tema"), " ", g.monograph_theme] : []));
    if (min) {
      const topo = max * 1.25;
      faixa.firstChild.style.cssText = `left:${(min / topo) * 100}%;width:${((max - min) / topo) * 100}%`;
      faixa.lastChild.style.left = `${Math.min(100, (n / topo) * 100)}%`;
      faixa.hidden = false;
    } else faixa.hidden = true;
    contador.textContent = `${milhar(n)} palavras${min ? ` · faixa do grau ${milhar(min)}–${milhar(max)}${n < min ? ` · faltam ${milhar(min - n)}` : n > max ? ` · ${milhar(n - max)} além` : ""}` : ""}`;
    contador.className = `contador${min && (n < min || n > max) ? " fora" : ""}`;
    const pp = palavrasPorParte(body.value);
    [...guia.children].forEach((li, i) => {
      li.classList.toggle("feita", pp[i] >= 40);
      li.querySelector(".guia-n").textContent = pp[i] ? `${pp[i]}` : "";
    });
  };

  async function gravar(status) {
    const file = fileInput.files[0];
    if (file) {
      if (file.size > 10 * 1024 * 1024) throw new Error("O arquivo passa de 10 MB.");
      const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
      const path = `${uid}/${Date.now()}-${safe}`;
      const up = await sb.storage.from("monografias").upload(path, file, { contentType: file.type || undefined });
      if (up.error) throw up.error;
      filePath = path;
      fileInput.value = "";
    }
    const row = { title: title.value.trim(), body: body.value, file_path: filePath, status };
    if (atual) {
      const res = await sb.from("member_monographs").update(row).eq("id", atual.id);
      if (res.error) throw res.error;
    } else {
      const res = await sb.from("member_monographs").insert({ ...row, profile_id: uid, grade_level: Number(gradeSel.value) }).select().single();
      if (res.error) throw res.error;
      atual = res.data;
    }
    salvoEm = Date.now();
    sujo = false;
  }

  /** Salvamento automático: 2 s depois da última tecla, só do rascunho. */
  let timer;
  const agendar = () => {
    if (!editable) return;
    sujo = true;
    estado.textContent = "Alterações não salvas";
    clearTimeout(timer);
    timer = setTimeout(async () => {
      if (salvando) await salvando;
      salvando = gravar("rascunho").then(() => { estado.textContent = `Salvo ${haQuanto(salvoEm)}`; },
        (err) => { estado.textContent = `Não salvou: ${authMessage(err)}`; }).finally(() => { salvando = null; });
    }, 2000);
  };
  const relogio = setInterval(() => { if (editable && salvoEm && !sujo && !salvando) estado.textContent = `Salvo ${haQuanto(salvoEm)}`; }, 5000);

  body.addEventListener("input", () => { update(); agendar(); });
  title.addEventListener("input", agendar);
  gradeSel.addEventListener("change", update);
  update();

  const fileInfo = el("span", { class: "ajuda" });
  const showFile = () => fileInfo.replaceChildren(filePath
    ? el("span", {}, "Arquivo anexado. ", editable && el("button", { type: "button", class: "link", onclick: () => { filePath = null; showFile(); agendar(); } }, "remover"))
    : "Nenhum arquivo anexado.");
  showFile();
  const fileInput = el("input", { type: "file", id: "m-arquivo", accept: ".pdf,.docx,.odt,application/pdf", disabled: !editable, onchange: agendar });

  async function fechar() {
    clearTimeout(timer);
    if (editable && sujo) { try { await gravar("rascunho"); } catch { /* fica o último salvo */ } }
    dlg.close();
  }

  async function enviar() {
    erro.hidden = true;
    if (!confirm("Enviar para leitura? Depois de enviada, a monografia não pode mais ser alterada.")) return;
    clearTimeout(timer);
    try {
      if (salvando) await salvando;
      await gravar("enviada");
      dlg.close();
      toast("Monografia enviada. Dois leitores serão sorteados.");
    } catch (err) {
      feedback(erro, authMessage(err));
    }
  }

  const acoes = el("div", { class: "editor-acoes" }, erro,
    atual && m?.status === "rascunho" && el("button", {
      type: "button", class: "link apagar", onclick: async () => {
        if (!confirm("Apagar este rascunho? Não dá para desfazer.")) return;
        clearTimeout(timer);
        const { error } = await sb.from("member_monographs").delete().eq("id", atual.id);
        if (error) return feedback(erro, authMessage(error));
        if (atual.file_path) sb.storage.from("monografias").remove([atual.file_path]);
        sujo = false;
        dlg.close();
      },
    }, "Apagar rascunho"),
    el("button", { type: "button", class: "btn btn-linha", onclick: fechar }, editable ? "Fechar" : "Voltar"),
    editable && el("button", { type: "button", class: "btn", onclick: enviar }, "Enviar para leitura"));

  dlg.append(el("form", { method: "dialog", class: "editor-folha", onsubmit: (e) => e.preventDefault() },
    el("header", { class: "editor-barra" },
      el("div", {}, el("p", { class: "rotulo" }, "Monografia do grau"), el("h2", { id: "editor-titulo" }, m?.title || fullGrade(Number(gradeSel.value)))),
      estado,
      el("button", { type: "button", class: "link", "aria-label": "Fechar o editor", onclick: fechar }, icon("fechar"))),
    el("div", { class: "editor-corpo" },
      el("aside", { class: "editor-lado" },
        el("div", {}, el("label", { for: "m-grau" }, "Grau"), gradeSel),
        tema,
        el("div", {}, el("p", { class: "rotulo" }, "As quatro partes"), guia,
          editable && el("p", { class: "ajuda" }, "Os títulos ficam no texto como guia e não contam como palavras.")),
        el("div", {}, el("p", { class: "rotulo" }, "Tamanho"), faixa, contador),
        el("div", {}, el("label", { for: "m-arquivo" }, "Arquivo (opcional: PDF, DOCX ou ODT, até 10 MB)"), fileInfo, editable && el("div", { class: "campo-arquivo" }, fileInput)),
        painelAnotacoes(Number(gradeSel.value))),
      el("div", { class: "editor-coluna" },
        m && m.status !== "rascunho" && el("p", {}, el("span", { class: `status ${m.status}` }, STATUS[m.status])),
        m?.feedback && el("div", { class: "devolutiva" }, m.feedback),
        el("label", { for: "m-titulo", class: "sr-only" }, "Título"), title,
        el("label", { for: "m-texto", class: "sr-only" }, "Texto"), body)),
    acoes));
  dlg.addEventListener("cancel", (e) => { e.preventDefault(); fechar(); });
  dlg.addEventListener("close", async () => { clearInterval(relogio); dlg.remove(); await refresh(); });
  document.body.append(dlg);
  dlg.showModal();
  (editable ? (title.value ? body : title) : body).focus();
}

// ---------- Cadernos da Ágora (os textos que a Ágora escreve) ----------

export function renderAgoraTexts() {
  const box = el("div", {}, esqueleto("texto"));
  Promise.all(Array.from({ length: (me.is_staff ? 8 : me.grade_level) + 1 }, (_, l) => sb.rpc("grade_content", { p_level: l })))
    .then((results) => {
      const groups = results.map((r, l) => ({ level: l, texts: r.data?.texts ?? [] })).filter((g) => g.texts.length).reverse();
      if (!groups.length) return box.replaceChildren(el("p", { class: "secundario" }, "Os Cadernos aparecem aqui à medida que forem publicados."));
      box.replaceChildren(...groups.map((g) => el("div", { class: "grupo-grau" },
        el("h3", { class: "rotulo" }, fullGrade(g.level)),
        el("ul", { class: "itens" }, g.texts.map((t) => el("li", { class: `item${t.locked ? " bloqueado" : ""}` },
          el("p", { class: "item-titulo" }, textLabel(t)),
          t.summary && el("p", { class: "item-det" }, t.summary),
          t.locked === "subgrau" && el("p", { class: "cadeado" }, icon("cadeado", "16"), `abre no subgrau ${g.level}.${t.subgrade_position}`),
          t.locked === "assinatura" && el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref(me) }, "disponível com a assinatura")),
          !t.locked && (t.has_body || t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
            t.has_body && el("a", { class: "btn btn-pequeno", href: `caderno.html?id=${t.id}` }, "Ler o caderno"),
            t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "pdf" }).then(() => {}, () => {}); } }, "Ler PDF"),
            t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "audio" }).then(() => {}, () => {}); } }, "Ouvir áudio"))))))));
    })
    .catch((err) => box.replaceChildren(el("p", { class: "erro" }, authMessage(err))));
  return section("textos", "Cadernos",
    el("p", { class: "ajuda" }, "Os textos que a Ágora escreve para você: o Caderno de Instrução e os três Cadernos de cada grau que você já percorreu."), box);
}
