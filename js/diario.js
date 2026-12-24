// Diário em abas: Grau, Leituras (as anotações de cada leitura), Sonhos (incubação e registro), Meditação e Mês.
// Tudo só do dono (RLS); a equipe não tem acesso. Análise por IA trancada para quem não assina.
import { authMessage, el, icon, praticaLiberada, sb, todayBR, toast } from "./sb.js";
import { botaoIA, renderAnalise } from "./ia.js";
import { grau as infoGrau, rascunho, romano, selo, sigilo, vazio } from "./ui.js";
import { PLANETAS, REGENTE_DO_DIA } from "./horas.js";
import { dataLonga } from "./oficio.js";
import { editorNota, palavras } from "./notas.js";

export const TIPOS_MACROBIO = [
  ["somnium", "Somnium", "o sonho enigmático: imagens que pedem interpretação"],
  ["visio", "Visio", "a visão que depois se cumpre como foi vista"],
  ["oraculum", "Oraculum", "alguém de autoridade aparece e revela ou aconselha"],
  ["insomnium", "Insomnium", "eco das preocupações do dia, sem presságio"],
  ["visum", "Visum", "aparição entre a vigília e o sono"],
];
const NOME_TIPO = Object.fromEntries(TIPOS_MACROBIO.map(([k, n]) => [k, n]));

const horaAgora = () => new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
const etiquetas = (s) => [...new Set(s.split(/[,;]+/).map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 20);

/**
 * ctx: { me, grade (linha de grades), pergunta (a da lua atual, ou null), journal (todas as entradas), analyses, refresh() }.
 * Devolve a seção #diario com as quatro abas.
 */
export function renderDiario(ctx) {
  const { journal } = ctx;
  const abas = [["grau", "Grau"], ["leituras", "Leituras"], ["sonhos", "Sonhos"], ["meditacao", "Meditação"], ["visao", "Mês"]];
  const simbolo = { grau: PLANETAS[REGENTE_GRAU[ctx.me.grade_level ?? 0]].simbolo, leituras: "❧", sonhos: "☾", visao: "◯" };
  const inicial = abas.find(([k]) => location.hash === `#diario-${k}`)?.[0] ?? "grau";
  const area = el("div", { class: "diario-area", role: "tabpanel", id: "diario-painel" });
  const tabs = el("div", { class: "abas abas-diario", role: "tablist", "aria-label": "Diário" });
  const abrir = (k, foco = false) => {
    for (const b of tabs.children) {
      const on = b.dataset.k === k;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on && foco) b.focus();
    }
    area.setAttribute("aria-labelledby", `aba-diario-${k}`);
    area.replaceChildren(({ grau: abaGrau, leituras: abaLeituras, sonhos: abaSonhos, meditacao: abaMeditacao, visao: abaVisao })[k](ctx));
  };
  for (const [k, label] of abas) {
    tabs.append(el("button", {
      type: "button", role: "tab", id: `aba-diario-${k}`, "data-k": k, "aria-controls": "diario-painel",
      onclick: () => { abrir(k); history.replaceState(null, "", `#diario-${k}`); },
      onkeydown: (e) => {
        if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
        const i = abas.findIndex(([x]) => x === k);
        abrir(abas[(i + (e.key === "ArrowRight" ? 1 : abas.length - 1)) % abas.length][0], true);
      },
    }, k === "meditacao" ? sigilo(14, { classe: "aba-simbolo" }) : el("span", { class: "aba-simbolo", "aria-hidden": "true" }, simbolo[k]),
    label, el("span", { class: "aba-n" }, `${journal.filter((j) => (k === "grau" ? j.kind === "grau" : k === "sonhos" ? j.kind === "sonho" && j.body : k === "meditacao" ? j.kind === "meditacao" : false)).length || ""}`)));
  }
  abrir(inicial);
  // O título da página já é "Diário": a seção abre direto nas abas, e o aviso de privacidade
  // e o livro do grau ficam numa linha no fim, sem ficar entre a pessoa e o campo de escrever.
  return el("section", { class: "bloco diario-bloco", id: "diario", "aria-label": "Diário" },
    tabs, area,
    el("p", { class: "ajuda diario-rodape" }, icon("cadeado", "16"),
      el("span", {}, "Só você lê o seu diário: nem a equipe tem acesso, e nada dele conta pontos. Ao fechar um grau, ",
        el("a", { class: "link link-ouro", href: "livro.html" }, "monte o livro do grau"), " para salvar em PDF ou imprimir.")));
}


// ---------- Capa: o livro do grau, aberto no dia de hoje ----------

const MESES_CURTOS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const REGENTE_GRAU = ["sol", "lua", "mercurio", "venus", "sol", "marte", "jupiter", "saturno", "sol"];

/** Fase da Lua pela idade da lunação (aproximação de meio dia, suficiente para o diário). */
export function faseDaLua(data = new Date()) {
  const lunacao = 29.530588853;
  const idade = ((((data - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % lunacao) + lunacao) % lunacao;
  const fases = ["Lua nova", "Lua crescente", "Quarto crescente", "Lua crescente", "Lua cheia", "Lua minguante", "Quarto minguante", "Lua minguante"];
  return fases[Math.floor((idade / lunacao) * 8 + 0.5) % 8];
}

const regenteDe = (iso) => {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return REGENTE_DO_DIA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()];
};

/** Abertura da página: selo do grau, título e o dia (planeta regente e fase da Lua). */
export function capaDiario({ me }) {
  const hoje = todayBR();
  const p = PLANETAS[regenteDe(hoje)];
  const n = me.grade_level ?? 0;
  return el("header", { class: "diario-capa" },
    el("div", { class: "diario-capa-selo", "aria-hidden": "true" }, selo(n, 72)),
    el("div", { class: "diario-capa-texto" },
      el("p", { class: "diario-capa-livro" }, n ? `Livro do Grau ${romano(n)} · ${infoGrau(n).nome}` : "Livro do Átrio"),
      el("h1", {}, "Diário"),
      el("p", { class: "diario-capa-dia" },
        el("span", {}, dataLonga(hoje)),
        el("span", {}, el("span", { class: "astro", "aria-hidden": "true" }, p.simbolo), ` dia ${p.artigo} ${p.nome}`),
        el("span", {}, faseDaLua()))));
}

/** Uma anotação como página: na margem, o dia, o mês e o planeta do dia; ao lado, o texto. */
function pagina(j, ...resto) {
  const [, m, d] = j.date.slice(0, 10).split("-");
  const p = PLANETAS[regenteDe(j.date)];
  return el("article", { class: "diario-pagina-item" },
    el("time", { class: "diario-margem", datetime: j.date, title: `${dataLonga(j.date)}, dia ${p.artigo} ${p.nome}` },
      el("span", { class: "margem-dia" }, String(Number(d))),
      el("span", { class: "margem-mes" }, MESES_CURTOS[Number(m) - 1]),
      el("span", { class: "margem-astro", "aria-hidden": "true" }, p.simbolo)),
    el("div", { class: "diario-pagina-corpo" }, ...resto));
}

// ---------- Peças comuns: o que é a aba, e as partes dentro dela ----------

/** Abertura de cada aba: para que ela serve, em uma ou duas frases. */
function cabecaAba(titulo, texto) {
  return el("header", { class: "diario-cabeca" }, el("h3", {}, titulo), el("p", { class: "secundario" }, texto));
}

/** Separador de uma parte da aba, com número e título (e um subtítulo curto, se houver). */
function parte(num, titulo, sub) {
  return el("div", { class: `diario-parte${num ? "" : " sem-num"}` },
    num && el("span", { class: "diario-parte-num", "aria-hidden": "true" }, num),
    el("div", {}, el("h4", {}, titulo), sub && el("p", { class: "ajuda" }, sub)));
}

/** O que está no campo fica guardado neste aparelho até ser gravado: volta se a página recarregar. */
function guardarRascunho(campo, chave) {
  const local = rascunho(chave);
  const antes = local.ler();
  if (antes && !campo.value) campo.value = antes;
  campo.addEventListener("input", () => local.guardar(campo.value));
  return local;
}

// ---------- Grau ----------

function abaGrau({ me, grade, pergunta: daLua, journal, refresh }) {
  const pergunta = daLua || grade?.journal_question;
  const text = el("textarea", { id: "diario-novo", class: "folha-escrita", maxlength: "20000", rows: "5", placeholder: "Escreva com a mão solta. Uma frase basta." });
  const local = guardarRascunho(text, `diario-grau:${me.id}`);
  const botao = el("button", { class: "btn", type: "submit" }, "Guardar no livro");
  const form = el("form", { class: "diario-folha folha", onsubmit: async (e) => {
    e.preventDefault();
    if (!text.value.trim()) return text.focus();
    if (botao.disabled) return;
    botao.disabled = true; botao.textContent = "Guardando…";
    const { error } = await sb.from("journal_entries").insert({ kind: "grau", date: todayBR(), body: text.value.trim(), grade_level: me.grade_level, profile_id: me.id });
    botao.disabled = false; botao.textContent = "Guardar no livro";
    if (error) return toast(`${authMessage(error)} O texto continua aqui.`, "erro");
    local.limpar();
    toast("Anotação guardada no livro.");
    await refresh("#diario-grau");
  } },
  el("p", { class: "folha-rotulo" }, daLua ? "A pergunta do mês" : pergunta ? "A pergunta do grau" : "Para hoje"),
  el("h2", { class: "folha-pergunta" }, el("label", { for: "diario-novo" }, pergunta || "O que a leitura ou o encontro de hoje despertou em você?")),
  text,
  el("div", { class: "folha-pe" },
    el("p", { class: "ajuda" }, "Fica com a data de hoje e vira matéria-prima da monografia."),
    botao));
  const itens = journal.filter((j) => j.kind === "grau");
  // A folha vem primeiro: a pergunta do grau puxa a escrita. Embaixo, as páginas já escritas.
  return el("div", { class: "diario-grau" },
    form,
    itens.length
      ? [el("h3", { class: "diario-folhear" }, "Páginas escritas", el("span", { class: "aba-n" }, String(itens.length))),
        el("div", { class: "diario-paginas" }, itens.map((j) => pagina(j,
          j.grade_level != null && j.grade_level !== me.grade_level && el("p", { class: "rotulo" }, `Grau ${romano(j.grade_level)}`),
          el("p", { class: "diario-pagina-texto" }, j.body),
          el("div", { class: "item-acoes" }, apagar(j, refresh, "#diario-grau")))))]
      : el("div", { class: "diario-paginas" }, vazio({ nivel: me.grade_level, texto: "O livro ainda está em branco. A primeira página é a resposta à pergunta acima." })));
}

function apagar(j, refresh, aba) {
  return el("button", { type: "button", class: "link", onclick: async () => {
    if (!confirm("Apagar este registro? As leituras da IA ligadas a ele também somem.")) return;
    const { error } = await sb.from("journal_entries").delete().eq("id", j.id);
    if (error) return toast(authMessage(error), "erro");
    await refresh(aba);
  } }, "apagar");
}

// ---------- Leituras: todas as anotações de estudo num lugar só ----------
// As anotações de cada leitura do grau se escrevem e se leem aqui (o Início só traz um atalho);
// as notas das lâminas do tarô, escritas na aula, também aparecem aqui para ler.

function abaLeituras({ me }) {
  const box = el("div", { class: "diario-leituras", "aria-busy": "true" }, el("p", { class: "ajuda" }, "Abrindo as leituras…"));
  const nivel = me.grade_level ?? 0;
  // O tarô é extra nesta aba: se a consulta falhar, a aba abre sem as notas das lâminas, mas o
  // erro vai para o console (antes sumia calado, e a falta de grant em tarot_estudo passou sem ninguém ver).
  const semFalha = (p, nome) => Promise.resolve(p)
    .then((r) => { if (r?.error) console.warn(`diário: ${nome} falhou`, r.error); return r; })
    .catch((e) => { console.warn(`diário: ${nome} falhou`, e); return { data: null }; });
  Promise.all([sb.rpc("grade_content", { p_level: nivel }), sb.from("reading_notes").select("reading_id, body, updated_at"),
    semFalha(sb.from("tarot_estudo").select("numero, nota, updated_at"), "tarot_estudo"), semFalha(sb.rpc("tarot_lista"), "tarot_lista")])
    .then(([gc, ns, te, tl]) => {
      if (gc.error) throw gc.error;
      const notas = new Map((ns.data ?? []).map((n) => [n.reading_id, n]));
      const abertas = (gc.data?.readings ?? []).filter((r) => r.locked !== "subgrau");
      const anotadas = abertas.filter((r) => notas.get(r.id)?.body?.trim())
        .sort((a, b) => (notas.get(b.id).updated_at ?? "").localeCompare(notas.get(a.id).updated_at ?? ""));
      const semNota = abertas.filter((r) => !notas.get(r.id)?.body?.trim());
      const sub = (r) => (r.subgrade_position && nivel ? `${romano(nivel)}.${r.subgrade_position}` : null);
      const titulo = (r) => el("p", { class: "leitura-nota-titulo" },
        el("span", {}, r.author), " · ", el("cite", {}, r.title), r.excerpt ? el("span", { class: "ajuda" }, ` (${r.excerpt})`) : null);
      const caixa = (r, aberta) => {
        const nota = notas.get(r.id);
        const { area, estado } = editorNota({ me, leitura: r, nota, rows: aberta ? 5 : 4, idPrefixo: "dnota",
          onSalvo: (texto) => notas.set(r.id, { body: texto, updated_at: new Date().toISOString() }) });
        area.classList.add("folha-escrita");
        return el("div", { class: "leitura-nota-folha folha" },
          el("label", { for: area.id, class: "sr-only" }, `Anotações sobre ${r.title}`), area, estado);
      };
      // Notas das lâminas do tarô: escritas na aula de cada lâmina, lidas aqui junto com as outras.
      const nomesTaro = new Map((Array.isArray(tl?.data?.aulas) ? tl.data.aulas : []).map((a) => [a.numero, a.nome]));
      const notasTaro = (Array.isArray(te?.data) ? te.data : []).filter((t) => t.nota?.trim())
        .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));
      box.replaceChildren(...[
        el("p", { class: "ajuda diario-leituras-intro" }, "Tudo o que você anotou ao estudar: as leituras do grau, aqui mesmo, e as notas das lâminas do tarô."),
        anotadas.length
          ? [el("h3", { class: "diario-folhear" }, "Leituras anotadas", el("span", { class: "aba-n" }, String(anotadas.length))),
            el("div", { class: "diario-paginas" }, anotadas.map((r) => {
              const n = notas.get(r.id);
              return el("article", { class: "diario-pagina-item leitura-nota", id: `dleitura-${r.id}` },
                el("div", { class: "diario-margem" },
                  el("span", { class: "margem-dia" }, sub(r) ?? "·"),
                  el("span", { class: "margem-mes" }, `${palavras(n.body)} pal.`)),
                el("div", { class: "diario-pagina-corpo" }, titulo(r), caixa(r, true)));
            }))]
          : el("div", { class: "diario-paginas" }, vazio({ nivel, texto: "Nenhuma leitura anotada ainda. Escolha uma abaixo e escreva o que ela despertou." })),
        semNota.length
          ? [el("h3", { class: "diario-folhear" }, "Ainda sem anotação"),
            el("ul", { class: "leituras-sem-nota" }, semNota.map((r) => {
              const det = el("details", { class: "leitura-sem-nota" },
                el("summary", {}, el("span", { class: "leitura-sem-nota-sub" }, sub(r) ?? ""), titulo(r), el("span", { class: "link link-ouro" }, "Anotar")));
              det.addEventListener("toggle", () => {
                if (det.open && !det.querySelector("textarea")) { det.append(caixa(r, false)); det.querySelector("textarea").focus(); }
              });
              return el("li", { id: `dleitura-${r.id}` }, det);
            }))]
          : null,
        notasTaro.length
          ? [el("h3", { class: "diario-folhear" }, "Lâminas do tarô", el("span", { class: "aba-n" }, String(notasTaro.length))),
            el("div", { class: "diario-paginas" }, notasTaro.map((t) => el("article", { class: "diario-pagina-item leitura-nota" },
              el("div", { class: "diario-margem" },
                el("span", { class: "margem-dia" }, romano(t.numero) || "0"),
                el("span", { class: "margem-mes" }, `${palavras(t.nota)} pal.`)),
              el("div", { class: "diario-pagina-corpo" },
                el("p", { class: "leitura-nota-titulo" }, nomesTaro.get(t.numero) ?? `Lâmina ${t.numero}`),
                el("p", { class: "diario-pagina-texto" }, t.nota),
                el("div", { class: "item-acoes" }, el("a", { class: "link link-ouro", href: `magia.html#taro-${t.numero}` }, "Abrir a aula da lâmina"))))))]
          : null].flat().filter(Boolean));
      // Vindo do Início (?leitura=…): abre a leitura pedida, com o cursor na folha.
      const alvo = new URLSearchParams(location.search).get("leitura");
      const no = alvo && box.querySelector(`#dleitura-${CSS.escape(alvo)}`);
      if (no) {
        const det = no.querySelector("details");
        if (det) det.open = true;
        setTimeout(() => { no.scrollIntoView({ block: "center" }); no.querySelector("textarea")?.focus({ preventScroll: true }); }, 250);
      }
    })
    .catch((err) => box.replaceChildren(el("p", { class: "erro" }, `Não foi possível abrir as leituras: ${authMessage(err)}`)))
    .finally(() => box.removeAttribute("aria-busy"));
  return box;
}

// ---------- Sonhos ----------

function abaSonhos(ctx) {
  const { me, journal, refresh } = ctx;
  // Incubação aberta: intenção gravada nas últimas 36 horas, sonho ainda não escrito.
  const aberta = journal.find((j) => j.kind === "sonho" && j.intention && !j.body && Date.now() - new Date(j.created_at) < 36 * 3600e3);
  const sonhos = journal.filter((j) => j.kind === "sonho" && j.body);

  const incubar = el("div", { class: "incubar folha" },
    aberta
      ? [el("p", { class: "incubar-texto" }, `Intenção desta noite: “${aberta.intention}”`),
        el("p", { class: "secundario" }, "Ao acordar, escreva o sonho logo abaixo: ele fica ligado a esta intenção.")]
      : [el("p", { class: "incubar-texto" }, "Antes de dormir, leve uma pergunta para a noite."),
        el("button", { type: "button", class: "btn btn-pequeno", onclick: () => abrirIncubacao(ctx) }, sigilo(18), "Incubar")]);

  const titulo = el("input", { id: "s-titulo", type: "text", maxlength: "200", placeholder: "Um nome para o sonho" });
  const texto = el("textarea", { id: "s-texto", maxlength: "20000", rows: "6", placeholder: "Conte o sonho como veio, sem corrigir." });
  const data = el("input", { id: "s-data", type: "date", value: todayBR() });
  const hora = el("input", { id: "s-hora", type: "time", value: horaAgora() });
  const tags = el("input", { id: "s-tags", type: "text", maxlength: "300", placeholder: "água, porta, lua", autocomplete: "off" });
  const tipos = el("fieldset", { class: "tipos-macrobio" },
    el("legend", {}, "Tipo de sonho (Macróbio)"),
    TIPOS_MACROBIO.map(([k, nome, exp]) => el("label", { class: "tipo-sonho" },
      el("input", { type: "radio", name: "s-tipo", value: k }),
      el("span", {}, el("strong", {}, nome), el("span", { class: "ajuda" }, ` · ${exp}`)))),
    el("label", { class: "tipo-sonho" }, el("input", { type: "radio", name: "s-tipo", value: "", checked: true }), el("span", { class: "ajuda" }, "Não sei ainda")));
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  const localSonho = guardarRascunho(texto, `diario-sonho:${me.id}`);
  const botaoSonho = el("button", { type: "submit", class: "btn" }, "Guardar o sonho");
  const form = el("form", { class: "formulario registro-sonho", onsubmit: async (e) => {
    e.preventDefault();
    msg.hidden = true;
    if (!texto.value.trim()) { msg.textContent = "Escreva o sonho."; msg.hidden = false; return; }
    if (botaoSonho.disabled) return;
    const row = {
      kind: "sonho", date: data.value || todayBR(), hour: hora.value || null, title: titulo.value.trim() || null,
      body: texto.value.trim(), tags: etiquetas(tags.value), dream_type: form.querySelector("[name=s-tipo]:checked")?.value || null,
      grade_level: me.grade_level,
    };
    botaoSonho.disabled = true; botaoSonho.textContent = "Guardando…";
    const res = aberta
      ? await sb.from("journal_entries").update(row).eq("id", aberta.id)
      : await sb.from("journal_entries").insert({ ...row, profile_id: me.id });
    botaoSonho.disabled = false; botaoSonho.textContent = "Guardar o sonho";
    if (res.error) { msg.textContent = `${authMessage(res.error)} O texto continua aqui.`; msg.hidden = false; return; }
    localSonho.limpar();
    toast("Sonho guardado.");
    await refresh("#diario-sonhos");
  } },
  el("div", { class: "linha-campos" },
    el("div", {}, el("label", { for: "s-data" }, "Data"), data),
    el("div", {}, el("label", { for: "s-hora" }, "Hora"), hora)),
  el("div", {}, el("label", { for: "s-titulo" }, "Título"), titulo),
  el("div", {}, el("label", { for: "s-texto" }, "O sonho"), texto),
  tipos,
  el("div", {}, el("label", { for: "s-tags" }, "Etiquetas (separadas por vírgula)"), tags),
  msg,
  botaoSonho);

  return el("div", { class: "diario-sonhos" },
    cabecaAba("Diário de sonhos", "Registre os sonhos ao acordar, antes que se apaguem. Se quiser, à noite leve uma pergunta para o sono (é a incubação). Cada sonho pode receber uma leitura simbólica."),
    parte("1", "À noite: incubar (opcional)", "Escreva uma intenção antes de dormir. O sonho da manhã fica ligado a ela."),
    incubar,
    parte("2", "Ao acordar: registrar o sonho", "Conte como veio, sem corrigir. O tipo e as etiquetas ajudam a ver padrões depois."),
    form,
    parte("3", "Leitura do sonho", "O oniromante da Ágora lê o sonho pela tradição do grau e devolve uma pergunta para o diário."),
    el("div", { class: "ia-aviso" },
      botaoIA({ label: "Analisar o último sonho", me, payload: sonhos[0] ? { kind: "registro", entry_id: sonhos[0].id } : null,
        onResult: () => refresh("#diario-sonhos") }),
      el("p", { class: "ajuda" }, "Também dá para pedir a leitura em cada sonho da lista. Exclusiva para assinantes; até 20 por mês.")),
    parte("4", `Seus sonhos${sonhos.length ? ` (${sonhos.length})` : ""}`, "Da mais recente para o mais antigo."),
    sonhos.length ? el("div", { class: "diario-paginas" }, sonhos.map((j) => cartaoRegistro(j, ctx, "#diario-sonhos")))
      : vazio({ nivel: me.grade_level || 1, texto: "Nenhum sonho registrado ainda.", acao: { label: "Escrever o primeiro", onclick: () => texto.focus() } }));
}

function abrirIncubacao({ me, grade, pergunta: daLua, refresh }) {
  const pergunta = daLua || grade?.journal_question;
  const intencao = el("textarea", { id: "inc-intencao", maxlength: "1000", rows: "3", placeholder: "Uma frase, no presente." });
  const dlg = el("dialog", { "aria-labelledby": "t-incubar" },
    el("form", { method: "dialog", class: "dialogo", onsubmit: async (e) => {
      e.preventDefault();
      if (!intencao.value.trim()) return;
      const { error } = await sb.from("journal_entries").insert({
        kind: "sonho", date: todayBR(), intention: intencao.value.trim(), body: "", grade_level: me.grade_level, profile_id: me.id,
      });
      if (error) return toast(authMessage(error), "erro");
      dlg.close();
      toast("Intenção guardada. Boa noite.");
      await refresh("#diario-sonhos");
    } },
    el("h2", { id: "t-incubar" }, "Incubar o sonho"),
    el("div", { class: "incubar-sigilo" }, sigilo(96)),
    pergunta && el("p", { class: "incubar-pergunta" }, pergunta),
    el("p", { class: "secundario" }, `Leia a pergunta do ${daLua ? "mês" : "grau"}, escreva a intenção da noite e durma com ela.`),
    el("label", { for: "inc-intencao" }, "Intenção desta noite"), intencao,
    el("div", { class: "dialogo-acoes" },
      el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
      el("button", { type: "submit", class: "btn" }, "Guardar a intenção"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  intencao.focus();
}

/** Um registro (sonho ou meditação), com as leituras da IA e o botão "Analisar". */
function cartaoRegistro(j, { me, analyses, refresh }, aba) {
  const minhas = analyses.filter((a) => a.entry_id === j.id);
  const leituras = el("div", { class: "analises" }, minhas.map((a) => renderAnalise(a)));
  const art = pagina(j,
    el("p", { class: "registro-cabeca" },
      j.hour && el("span", {}, j.hour.slice(0, 5)),
      j.dream_type && el("span", { class: "tag" }, NOME_TIPO[j.dream_type]),
      j.kind === "meditacao" && j.duration_min != null && el("span", { class: "tag" }, `${String(j.duration_min).replace(".", ",")} min`),
      j.intensity && el("span", { class: "tag", title: "Intensidade" }, `intensidade ${j.intensity}`)),
    j.title && el("h3", { class: "registro-titulo" }, j.title),
    j.intention && el("p", { class: "ajuda" }, `Intenção: ${j.intention}`),
    j.kind === "meditacao"
      ? [j.body && el("p", {}, el("span", { class: "rotulo" }, "Viu "), j.body), j.felt && el("p", {}, el("span", { class: "rotulo" }, "Sentiu "), j.felt)]
      : el("p", { class: "registro-texto" }, j.body),
    j.tags?.length ? el("p", { class: "registro-tags" }, j.tags.map((t) => el("span", { class: "tag" }, t))) : null,
    leituras,
    el("div", { class: "item-acoes" },
      botaoIA({ label: "Analisar", me, payload: { kind: "registro", entry_id: j.id },
        onResult: (a) => { leituras.append(renderAnalise(a)); analyses.unshift(a); } }),
      apagar(j, refresh, aba)));
  art.id = `r-${j.id}`;
  art.classList.add("registro");
  return art;
}

// ---------- Meditação ----------

function abaMeditacao(ctx) {
  const { me, journal } = ctx;
  const ms = journal.filter((j) => j.kind === "meditacao");
  return el("div", {},
    cabecaAba("Registros de meditação", "Cada prática com o sigilo termina com duas perguntas: o que você viu e o que sentiu. As respostas ficam guardadas aqui, com a duração. Você não escreve nesta aba: os registros nascem na tela da meditação."),
    el("div", { class: "item-acoes acoes-topo" },
      el("a", { class: "btn btn-pequeno", href: "meditacao.html" }, "Meditar agora")),
    parte("", `Suas meditações${ms.length ? ` (${ms.length})` : ""}`, "Da mais recente para a mais antiga."),
    ms.length ? el("div", { class: "diario-paginas" }, ms.map((j) => cartaoRegistro(j, ctx, "#diario-meditacao")))
      : vazio({ nivel: me.grade_level || 1, texto: praticaLiberada(me) ? "Nenhuma meditação registrada ainda." : "A meditação com o sigilo começa no Grau I.",
        acao: praticaLiberada(me) ? { href: "meditacao.html", label: "Começar a prática" } : { href: "portal.html", label: "Voltar ao portal" } }));
}

// ---------- Visão geral ----------

function abaVisao(ctx) {
  const { me, journal, analyses } = ctx;
  const hoje = todayBR();
  let mes = hoje.slice(0, 7);
  const box = el("div", { class: "visao-geral" });
  const desenha = () => {
    const doMes = journal.filter((j) => j.date.startsWith(mes) && (j.kind !== "sonho" || j.body));
    const [y, m] = mes.split("-").map(Number);
    const titulo = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15))).replace(/^./, (c) => c.toUpperCase());
    const dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const primeiro = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const porDia = new Map();
    for (const j of doMes) {
      const d = porDia.get(j.date) ?? { sonho: 0, meditacao: 0 };
      if (j.kind === "sonho") d.sonho += 1;
      if (j.kind === "meditacao") d.meditacao += 1;
      porDia.set(j.date, d);
    }
    const contagem = new Map();
    for (const j of journal) for (const t of j.tags ?? []) contagem.set(t, (contagem.get(t) ?? 0) + 1);
    const top = [...contagem].sort((a, b) => b[1] - a[1]).slice(0, 10);
    const maxTop = top[0]?.[1] ?? 1;
    const minutos = journal.filter((j) => j.kind === "meditacao" && j.grade_level === me.grade_level).reduce((s, j) => s + Number(j.duration_min ?? 0), 0);
    const sinteses = analyses.filter((a) => a.kind === "sintese" && a.month?.startsWith(mes));
    const sinteseBox = el("div", { class: "analises" }, sinteses.map((a) => renderAnalise(a)));

    box.replaceChildren(
      cabecaAba("Visão geral do mês", "O mês num calendário: em que dias você sonhou e meditou, quanto praticou no grau e os símbolos que mais voltam nas etiquetas. No fim, uma síntese do mês feita pela IA."),
      el("div", { class: "visao-grade" },
        el("div", { class: "calendario-presenca calendario-diario" },
          el("div", { class: "cal-topo" },
            el("button", { type: "button", class: "link", "aria-label": "Mês anterior", onclick: () => { const d = new Date(Date.UTC(y, m - 2, 1)); mes = d.toISOString().slice(0, 7); desenha(); } }, "‹"),
            el("p", { class: "cal-titulo" }, titulo),
            el("button", { type: "button", class: "link", "aria-label": "Próximo mês", disabled: mes >= hoje.slice(0, 7), onclick: () => { const d = new Date(Date.UTC(y, m, 1)); mes = d.toISOString().slice(0, 7); desenha(); } }, "›")),
          el("div", { class: "cal-grade", role: "group", "aria-label": `Diário em ${titulo}` },
            ["D", "S", "T", "Q", "Q", "S", "S"].map((d) => el("span", { class: "cal-semana", "aria-hidden": "true" }, d)),
            Array.from({ length: primeiro }, () => el("span", { class: "cal-vazio", "aria-hidden": "true" })),
            Array.from({ length: dias }, (_, i) => {
              const iso = `${mes}-${String(i + 1).padStart(2, "0")}`;
              const d = porDia.get(iso);
              const partes = [d?.sonho && `${d.sonho} ${d.sonho === 1 ? "sonho" : "sonhos"}`, d?.meditacao && `${d.meditacao} ${d.meditacao === 1 ? "meditação" : "meditações"}`].filter(Boolean);
              return el("span", { class: `cal-dia${iso === hoje ? " hoje" : ""}`, role: "img", "aria-label": `${i + 1}: ${partes.join(" e ") || "nada registrado"}` },
                el("span", { class: "cal-num" }, String(i + 1)),
                el("span", { class: "cal-icones", "aria-hidden": "true" },
                  d?.sonho ? el("span", { class: "cal-lua" }, "☾") : null,
                  d?.meditacao ? sigilo(12, { classe: "cal-sigilo" }) : null));
            })),
          el("ul", { class: "cal-legenda" }, el("li", {}, "☾ sonho"), el("li", {}, sigilo(12, { classe: "cal-sigilo" }), " meditação"))),
        el("div", { class: "visao-numeros" },
          el("div", { class: "fato" }, el("dt", {}, "Prática no grau"), el("dd", {}, `${Math.round(minutos)} min`)),
          el("div", { class: "fato" }, el("dt", {}, `Registros em ${titulo.split(" ")[0]}`), el("dd", {}, String(doMes.length))),
          el("div", {}, el("p", { class: "rotulo" }, "Símbolos mais frequentes"),
            top.length ? el("ul", { class: "simbolos" }, top.map(([t, n]) => el("li", {},
              el("span", {}, t), el("span", { class: "simbolo-barra", style: `width:${Math.max(8, (n / maxTop) * 100)}%`, "aria-hidden": "true" }), el("span", { class: "numero" }, String(n)))))
              : el("p", { class: "ajuda" }, "As etiquetas dos sonhos e meditações aparecem aqui.")))),
      el("div", { class: "sintese" },
        el("h3", {}, `Síntese de ${titulo}`),
        botaoIA({ label: "Síntese do mês", me, payload: { kind: "sintese", month: mes },
          onResult: (a) => { sinteseBox.prepend(renderAnalise(a)); analyses.unshift(a); } }),
        sinteseBox));
  };
  desenha();
  return box;
}
