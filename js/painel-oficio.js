// @ts-check
// Painel, aba Ofício: calendário editorial das leituras do dia (grade do mês, editor do dia com
// prévia, importação de CSV), aviso das lacunas dos próximos 30 dias e editor das etapas da prática.
import { authMessage, el, icon, sb, toast, todayBR } from "./sb.js";
import { dataCurta, dataLonga, diaDoPlaneta, PLANETAS } from "./oficio.js";

const KINDS = [["dia", "Leitura do dia"], ["rito", "Dia de rito"], ["selo", "Noite de selo"], ["raro", "Fragmento raro (Coroa da Lua)"]];
const ORDEM_PLANETAS = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"];
const planetaDe = (iso) => ORDEM_PLANETAS[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const CSV_COLUNAS = ["date", "planet", "kind", "title", "context", "body", "source"];

function opcoes(lista, valor) {
  return lista.map(([v, l]) => el("option", { value: v, selected: v === valor }, l));
}

export async function renderOficioAdmin(area) {
  const avisos = el("div", { class: "oficio-avisos" });
  const calendario = el("div", {});
  const editor = el("div", { id: "oficio-editor" });
  const etapas = el("div", {});
  const chave = el("div", {});
  let mes = todayBR().slice(0, 7);
  let leituras = [];

  async function carregarChave() {
    const { data, error } = await sb.rpc("staff_pratica_grau0");
    if (error) return chave.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    const caixa = el("input", { type: "checkbox", id: "of-grau0", checked: Boolean(data) });
    caixa.addEventListener("change", async () => {
      caixa.disabled = true;
      const r = await sb.rpc("staff_set_pratica_grau0", { p_on: caixa.checked });
      caixa.disabled = false;
      if (r.error) { caixa.checked = !caixa.checked; return toast(authMessage(r.error), "erro"); }
      toast(caixa.checked ? "Prática liberada para o Grau 0." : "Prática do Grau 0 desligada.");
    });
    chave.replaceChildren(
      el("label", { class: "check", for: "of-grau0" }, caixa, " Liberar a prática diária do Grau I para quem está no Grau 0"),
      el("p", { class: "secundario" }, "Ofício diário, vela e presença, meditação com o sigilo, horário fixo, lembrete por e-mail e análise por IA (só assinantes). O grau continua 0 no cartão; leituras, monografia, dupla e a trilha até a Porta de Prata não mudam."));
  }

  /** Primeira leitura do dia a partir de hoje e última data publicada: mostram o período coberto. */
  async function carregarAlcance() {
    const hoje = todayBR();
    const [p, u] = await Promise.all([
      sb.from("daily_readings").select("date, title").eq("kind", "dia").gte("date", hoje).order("date").limit(1),
      sb.from("daily_readings").select("date").order("date", { ascending: false }).limit(1),
    ]);
    return { proxima: p.data?.[0] ?? null, ultima: u.data?.[0]?.date ?? null };
  }

  const irPara = (iso) => { mes = iso.slice(0, 7); carregarMes(); };

  async function carregarAvisos() {
    const [{ data, error }, { proxima, ultima }] = await Promise.all([sb.rpc("staff_oficio_pendencias"), carregarAlcance()]);
    if (error) return avisos.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    const hoje = todayBR();
    const todas = data?.sem_leitura ?? [];
    // Dias antes da primeira leitura publicada não são lacuna do calendário: o ciclo ainda não começou.
    const inicio = proxima && proxima.date > hoje ? proxima.date : null;
    const sem = inicio ? todas.filter((d) => d.date > inicio) : todas;
    const ritos = data?.ritos_vazios ?? [];
    avisos.replaceChildren(
      proxima
        ? el("div", { class: "aviso", role: "status" }, icon("calendario", "16"),
            el("p", {},
              inicio
                ? [el("strong", {}, `As leituras do dia começam em ${dataCurta(inicio)}`), ` (${proxima.title}) e estão publicadas até ${dataCurta(ultima)}. Até lá, o ofício dos membros mostra “Hoje não há leitura”. `]
                : [el("strong", {}, `Leituras publicadas até ${dataCurta(ultima)}.`), " "],
              el("button", { type: "button", class: "link", onclick: () => irPara(proxima.date) }, inicio ? `Abrir ${dataCurta(inicio)} no calendário` : "Abrir no calendário")))
        : el("div", { class: "aviso aviso-erro", role: "alert" }, icon("pendente", "16"),
            el("p", {}, el("strong", {}, "Não há leitura do dia publicada de hoje em diante."))),
      sem.length
        ? el("div", { class: "aviso aviso-erro", role: "alert" }, icon("pendente", "16"),
            el("p", {}, el("strong", {}, `Faltam leituras em ${sem.length} ${sem.length === 1 ? "dia" : "dias"} ${inicio ? "depois do começo, nos próximos 30" : "dos próximos 30"}: `),
              sem.slice(0, 14).map((d) => dataCurta(d.date)).join(", "), sem.length > 14 ? "…" : ""))
        : !inicio && el("p", { class: "tag tag-ok" }, icon("check", "16"), "Os próximos 30 dias têm leitura."),
      ritos.length > 0 && el("div", { class: "aviso", role: "status" }, icon("calendario", "16"),
        el("p", {}, el("strong", {}, "Dias de rito vazios: "), ritos.map((r) => `${dataCurta(r.date)} (${r.title})`).join(", "),
          ". Eles ficam sem leitura; escreva um texto do rito se quiser que apareça no ofício.")));
  }

  async function carregarMes() {
    const ini = `${mes}-01`;
    const fim = somaDias(`${mes}-28`, 7).slice(0, 7) + "-01";
    const { data, error } = await sb.from("daily_readings").select("date, kind, planet, title, context, body, source").gte("date", ini).lte("date", fim).order("date");
    if (error) return calendario.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    leituras = data ?? [];
    desenharMes();
  }

  function desenharMes() {
    const [y, m] = mes.split("-").map(Number);
    const primeiro = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const titulo = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, 15)));
    const hoje = todayBR();
    const limite = somaDias(hoje, 30);
    calendario.replaceChildren(
      el("div", { class: "ed-topo linha-campos" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-label": "Mês anterior", onclick: () => { mes = somaDias(`${mes}-01`, -1).slice(0, 7); carregarMes(); } }, "‹"),
        el("h3", { class: "ed-titulo" }, titulo.replace(/^./, (c) => c.toUpperCase())),
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-label": "Próximo mês", onclick: () => { mes = somaDias(`${mes}-28`, 7).slice(0, 7); carregarMes(); } }, "›")),
      !leituras.some((r) => r.date.startsWith(mes)) && el("p", { class: "ajuda" }, "Nenhuma leitura cadastrada neste mês. Use as setas ou o link do aviso acima para ir ao período publicado."),
      el("div", { class: "ed-mes", role: "grid", "aria-label": `Leituras de ${titulo}` },
        ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"].map((d) => el("span", { class: "ed-sem" }, d)),
        Array.from({ length: primeiro }, () => el("span")),
        Array.from({ length: dias }, (_, i) => {
          const iso = `${mes}-${String(i + 1).padStart(2, "0")}`;
          const doDia = leituras.filter((r) => r.date === iso);
          const dia = doDia.find((r) => r.kind === "dia");
          const rito = doDia.find((r) => r.kind === "rito" || r.kind === "selo");
          const vazio = !dia && !rito;
          const cls = ["ed-dia", vazio ? "vazio" : "", vazio && iso >= hoje && iso <= limite ? "proximo" : "", rito ? "rito" : ""].filter(Boolean).join(" ");
          return el("button", { type: "button", class: cls, onclick: (e) => {
            for (const b of calendario.querySelectorAll(".ed-dia.sel")) b.classList.remove("sel");
            e.currentTarget.classList.add("sel");
            abrirDia(iso, doDia);
          } },
            el("span", { class: "ed-dia-num" }, el("span", {}, String(i + 1)), el("span", { "aria-hidden": "true" }, PLANETAS[planetaDe(iso)].simbolo)),
            el("span", { class: "ed-dia-tit" }, dia?.title ?? (rito ? `Rito: ${rito.title}${rito.body ? "" : " (vazio)"}` : "sem leitura")),
            doDia.some((r) => r.kind === "raro") && el("span", { class: "ed-dia-tit" }, "✶ raro"));
        })));
  }

  function abrirDia(iso, doDia, kindInicial) {
    const atual = doDia.find((r) => r.kind === (kindInicial ?? "dia")) ?? doDia[0] ?? { date: iso, kind: "dia", planet: planetaDe(iso) };
    const f = {
      kind: el("select", { id: "of-kind" }, opcoes(KINDS, atual.kind)),
      planet: el("select", { id: "of-planet" }, opcoes(Object.entries(PLANETAS).map(([k, p]) => [k, `${p.simbolo} ${p.nome}`]), atual.planet ?? planetaDe(iso))),
      title: el("input", { id: "of-title", type: "text", maxlength: "200", value: atual.title ?? "" }),
      context: el("textarea", { id: "of-context", rows: "2", maxlength: "1000" }, atual.context ?? ""),
      body: el("textarea", { id: "of-body", rows: "14", maxlength: "20000", placeholder: "Parágrafos separados por uma linha em branco." }, atual.body ?? ""),
      source: el("input", { id: "of-source", type: "text", maxlength: "1000", value: atual.source ?? "" }),
    };
    const previa = el("div", { class: "ed-previa", "aria-live": "polite" });
    const palavras = el("p", { class: "ajuda" });
    const atualizaPrevia = () => {
      const n = (f.body.value.match(/\S+/g) ?? []).length;
      palavras.textContent = `${n} palavras${f.kind.value === "dia" && n && (n < 50 || n > 400) ? " · o guia pede de 50 a 300 (até 400)" : ""}`;
      previa.replaceChildren(
        el("p", { class: "rotulo" }, `${dataLonga(iso)} · ${diaDoPlaneta(f.planet.value)} ${PLANETAS[f.planet.value]?.simbolo ?? ""}`),
        f.context.value && el("p", { class: "secundario" }, f.context.value),
        el("h3", {}, f.title.value || "Sem título"),
        ...f.body.value.split(/\n\s*\n/).filter(Boolean).map((p) => el("p", {}, p)),
        f.source.value && el("p", { class: "ajuda" }, f.source.value));
    };
    for (const c of Object.values(f)) c.addEventListener("input", atualizaPrevia);
    f.kind.addEventListener("change", () => {
      const outro = doDia.find((r) => r.kind === f.kind.value);
      if (outro) abrirDia(iso, doDia, f.kind.value);
    });
    const msg = el("p", { class: "erro", role: "alert", hidden: true });
    editor.replaceChildren(el("section", { class: "bloco" },
      el("h3", {}, `Leitura de ${dataLonga(iso)}`),
      planetaDe(iso) !== (atual.planet ?? planetaDe(iso)) && el("p", { class: "ajuda" }, `Atenção: o dia é de ${PLANETAS[planetaDe(iso)].nome}.`),
      el("div", { class: "ed-editor" },
        el("form", { class: "formulario", onsubmit: async (e) => {
          e.preventDefault();
          msg.hidden = true;
          const row = {
            date: iso, kind: f.kind.value, planet: f.planet.value, title: f.title.value.trim(),
            context: f.context.value.trim() || null, body: f.body.value.trim() || null, source: f.source.value.trim() || null, updated_at: new Date().toISOString(),
          };
          if (!row.title) { msg.textContent = "Dê um título."; msg.hidden = false; return; }
          if (row.kind === "dia" && !row.body) { msg.textContent = "A leitura do dia precisa do texto."; msg.hidden = false; return; }
          const { error } = await sb.from("daily_readings").upsert(row, { onConflict: "date,kind" });
          if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
          toast("Leitura salva.");
          await Promise.all([carregarMes(), carregarAvisos()]);
        } },
          el("div", { class: "linha-campos" },
            el("div", {}, el("label", { for: "of-kind" }, "Tipo"), f.kind),
            el("div", {}, el("label", { for: "of-planet" }, "Planeta"), f.planet)),
          el("div", {}, el("label", { for: "of-title" }, "Título"), f.title),
          el("div", {}, el("label", { for: "of-context" }, "Contexto (uma linha: quem, quando, onde)"), f.context),
          el("div", {}, el("label", { for: "of-body" }, "Texto"), f.body, palavras),
          el("div", {}, el("label", { for: "of-source" }, "Fonte (obra, livro, capítulo ou verso)"), f.source),
          msg,
          el("div", { class: "item-acoes" },
            el("button", { type: "submit", class: "btn" }, "Salvar"),
            doDia.some((r) => r.kind === f.kind.value) && el("button", { type: "button", class: "btn btn-linha apagar", onclick: async () => {
              if (!confirm(`Apagar a ${KINDS.find(([k]) => k === f.kind.value)[1].toLowerCase()} de ${dataCurta(iso)}?`)) return;
              const { error } = await sb.from("daily_readings").delete().eq("date", iso).eq("kind", f.kind.value);
              if (error) return toast(authMessage(error), "erro");
              toast("Apagada.");
              editor.replaceChildren();
              await Promise.all([carregarMes(), carregarAvisos()]);
            } }, "Apagar"))),
        previa)));
    atualizaPrevia();
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  // ---------- CSV ----------

  const arquivo = el("input", { type: "file", accept: ".csv,text/csv", id: "of-csv" });
  const csvMsg = el("p", { class: "ajuda", "aria-live": "polite" });
  arquivo.addEventListener("change", async () => {
    const file = arquivo.files?.[0];
    if (!file) return;
    try {
      const linhas = parseCsv((await file.text()).replace(/^﻿/, ""));
      const cab = linhas.shift()?.map((c) => c.trim().toLowerCase()) ?? [];
      const faltam = CSV_COLUNAS.filter((c) => !cab.includes(c));
      if (faltam.length) throw new Error(`Faltam colunas no CSV: ${faltam.join(", ")}.`);
      const rows = linhas.filter((l) => l.some((c) => c.trim())).map((l, i) => {
        const r = Object.fromEntries(cab.map((c, j) => [c, (l[j] ?? "").trim()]));
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r.date)) throw new Error(`Linha ${i + 2}: data "${r.date}" fora do formato AAAA-MM-DD.`);
        if (!PLANETAS[r.planet]) throw new Error(`Linha ${i + 2}: planeta "${r.planet}" (use lua, marte, mercurio, jupiter, venus, saturno ou sol).`);
        const kind = r.kind || "dia";
        if (!KINDS.some(([k]) => k === kind)) throw new Error(`Linha ${i + 2}: tipo "${kind}" (use dia, rito, selo ou raro).`);
        if (!r.title) throw new Error(`Linha ${i + 2}: falta o título.`);
        return { date: r.date, planet: r.planet, kind, title: r.title, context: r.context || null, body: r.body || null, source: r.source || null, updated_at: new Date().toISOString() };
      });
      const trocas = rows.filter((r) => planetaDe(r.date) !== r.planet).length;
      if (!confirm(`Importar ${rows.length} ${rows.length === 1 ? "leitura" : "leituras"}? As que já existem na mesma data e tipo serão substituídas.${trocas ? `\n\nAtenção: ${trocas} com planeta diferente do dia da semana.` : ""}`)) return;
      const { error } = await sb.from("daily_readings").upsert(rows, { onConflict: "date,kind" });
      if (error) throw error;
      csvMsg.textContent = `${rows.length} leituras importadas.`;
      toast("CSV importado.");
      await Promise.all([carregarMes(), carregarAvisos()]);
    } catch (err) {
      csvMsg.textContent = authMessage(err);
      toast(authMessage(err), "erro");
    } finally {
      arquivo.value = "";
    }
  });

  // ---------- Etapas da prática ----------

  let grauEtapas = 1;
  async function carregarEtapas() {
    const { data, error } = await sb.from("practice_stages").select("*").eq("grade_level", grauEtapas).order("position");
    if (error) return etapas.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    const lista = data ?? [];
    const editorEtapa = el("div", {});
    etapas.replaceChildren(
      el("div", { class: "linha-campos" },
        el("label", { for: "of-grau" }, "Grau"),
        el("select", { id: "of-grau", onchange: (e) => { grauEtapas = Number(e.target.value); carregarEtapas(); } },
          opcoes([1, 2, 3, 4, 5, 6, 7].map((g) => [String(g), `Grau ${["I", "II", "III", "IV", "V", "VI", "VII"][g - 1]}`]), String(grauEtapas)))),
      lista.length
        ? el("ol", { class: "lista-simples" }, lista.map((s) => el("li", {},
            el("button", { type: "button", class: "link", onclick: () => editarEtapa(s, editorEtapa) },
              `${s.position}. ${s.title} · subgrau ${grauEtapas}.${s.subgrade_position} · ${s.duration_min} min · ${s.steps.length} passos`))))
        : el("p", { class: "secundario" }, "Nenhuma etapa cadastrada neste grau."),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => editarEtapa({
        grade_level: grauEtapas, position: (lista.at(-1)?.position ?? 0) + 1, subgrade_position: Math.min(4, Math.ceil(((lista.at(-1)?.position ?? 0) + 1) / 2)),
        title: "", text_base: "", steps: [], duration_min: 10, question: "", min_sessions: 7,
      }, editorEtapa) }, "Nova etapa"),
      editorEtapa);
  }

  function editarEtapa(s, alvo) {
    const passos = structuredClone(s.steps ?? []);
    const f = {
      title: el("input", { id: "et-title", type: "text", value: s.title ?? "" }),
      position: el("input", { id: "et-pos", type: "number", min: "1", max: "8", value: String(s.position) }),
      sub: el("input", { id: "et-sub", type: "number", min: "1", max: "4", value: String(s.subgrade_position) }),
      dur: el("input", { id: "et-dur", type: "number", min: "1", max: "120", value: String(s.duration_min) }),
      min: el("input", { id: "et-min", type: "number", min: "1", max: "60", value: String(s.min_sessions ?? 7) }),
      base: el("textarea", { id: "et-base", rows: "3" }, s.text_base ?? ""),
      question: el("input", { id: "et-q", type: "text", value: s.question ?? "" }),
      audio: el("input", { id: "et-audio", type: "file", accept: "audio/*" }),
    };
    let audioPath = s.audio_path ?? null;
    const audioInfo = el("p", { class: "ajuda" }, audioPath ? `Áudio atual: ${audioPath.split("/").pop()}` : "Sem áudio. Assinantes ouvem a versão guiada antes da sessão.");
    const tirarAudio = el("button", { type: "button", class: "link", hidden: !audioPath, onclick: () => {
      audioPath = null; audioInfo.textContent = "O áudio sai ao salvar."; tirarAudio.hidden = true;
    } }, "Tirar o áudio");
    const lista = el("div", {});
    const soma = el("p", { class: "ajuda", "aria-live": "polite" });
    const atualizaSoma = () => {
      const t = passos.reduce((a, p) => a + (Number(p.segundos) || 0), 0);
      const alvoS = Number(f.dur.value) * 60;
      soma.textContent = `Os passos somam ${Math.floor(t / 60)} min ${t % 60} s${t !== alvoS ? ` · a duração declarada é ${f.dur.value} min` : " · bate com a duração"}.`;
    };
    const desenha = () => {
      lista.replaceChildren(...passos.map((p, i) => el("div", { class: "etapa-passo" },
        el("input", { type: "text", value: p.titulo, "aria-label": `Título do passo ${i + 1}`, oninput: (e) => { p.titulo = e.target.value; } }),
        el("input", { type: "number", min: "5", max: "3600", value: String(p.segundos), "aria-label": `Segundos do passo ${i + 1}`, oninput: (e) => { p.segundos = Number(e.target.value) || 0; atualizaSoma(); } }),
        el("label", { class: "check" }, el("input", { type: "checkbox", checked: Boolean(p.sigilo), onchange: (e) => { p.sigilo = e.target.checked; } }), "tela escura"),
        el("button", { type: "button", class: "link", "aria-label": `Remover o passo ${i + 1}`, onclick: () => { passos.splice(i, 1); desenha(); } }, icon("fechar", "16")),
        el("textarea", { rows: "2", "aria-label": `Texto do passo ${i + 1}`, oninput: (e) => { p.texto = e.target.value; } }, p.texto ?? ""))));
      atualizaSoma();
    };
    f.dur.addEventListener("input", atualizaSoma);
    desenha();
    alvo.replaceChildren(el("form", { class: "formulario bloco", onsubmit: async (e) => {
      e.preventDefault();
      const row = {
        grade_level: s.grade_level, position: Number(f.position.value), subgrade_position: Number(f.sub.value), title: f.title.value.trim(),
        text_base: f.base.value.trim() || null, question: f.question.value.trim(), duration_min: Number(f.dur.value), min_sessions: Number(f.min.value),
        steps: passos.map(({ titulo, segundos, texto, sigilo }) => ({ titulo, segundos: Number(segundos), texto, ...(sigilo ? { sigilo: true } : {}) })),
      };
      if (!row.title || !row.question) return toast("Título e pergunta do dia são obrigatórios.", "erro");
      const arquivoAudio = f.audio.files?.[0];
      if (arquivoAudio) {
        if (arquivoAudio.size > 60 * 1024 * 1024) return toast("O áudio passa de 60 MB.", "erro");
        const ext = (arquivoAudio.name.split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "");
        const caminho = `grau-${s.grade_level}/etapa-${row.position}-${Date.now()}.${ext}`;
        const up = await sb.storage.from("praticas").upload(caminho, arquivoAudio, { contentType: arquivoAudio.type || undefined });
        if (up.error) return toast(authMessage(up.error), "erro");
        audioPath = caminho;
      }
      row.audio_path = audioPath;
      const q = s.id ? sb.from("practice_stages").update(row).eq("id", s.id) : sb.from("practice_stages").insert(row);
      const { error } = await q;
      if (error) return toast(authMessage(error), "erro");
      toast("Etapa salva.");
      carregarEtapas();
    } },
      el("h3", {}, s.id ? `Etapa ${s.position}: ${s.title}` : "Nova etapa"),
      el("div", {}, el("label", { for: "et-title" }, "Título"), f.title),
      el("div", { class: "linha-campos" },
        el("div", {}, el("label", { for: "et-pos" }, "Posição (1 a 8)"), f.position),
        el("div", {}, el("label", { for: "et-sub" }, "Subgrau"), f.sub),
        el("div", {}, el("label", { for: "et-dur" }, "Minutos"), f.dur),
        el("div", {}, el("label", { for: "et-min" }, "Sessões para avançar"), f.min)),
      el("div", {}, el("label", { for: "et-base" }, "Texto-base (aparece antes de começar)"), f.base),
      el("div", {}, el("label", { for: "et-q" }, "Pergunta do dia"), f.question),
      el("div", {}, el("label", { for: "et-audio" }, "Áudio guiado (opcional, até 60 MB)"), f.audio, audioInfo, tirarAudio),
      el("p", { class: "rotulo" }, "Passos (título, segundos, tela escura com o sigilo, texto)"),
      lista, soma,
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => { passos.push({ titulo: "Novo passo", segundos: 60, texto: "" }); desenha(); } }, "Adicionar passo"),
      el("button", { type: "submit", class: "btn" }, "Salvar etapa")));
    alvo.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  area.replaceChildren(
    el("p", { class: "ajuda intro-aba" }, "A leitura do dia é a mesma para toda a Ágora e só existe naquele dia. Mantenha pelo menos três meses prontos. Os membros nunca leem esta tabela direto: só o dia de hoje, pelo ofício."),
    avisos,
    el("section", { class: "bloco" }, el("h2", {}, "Prática no Grau 0"), chave),
    el("section", { class: "bloco" }, el("h2", {}, "Calendário editorial"), calendario, editor),
    el("section", { class: "bloco" }, el("h2", {}, "Importar CSV"),
      el("p", { class: "secundario" }, "Colunas: date, planet, kind, title, context, body, source. Data no formato AAAA-MM-DD; planeta em minúsculas sem acento (lua, marte, mercurio, jupiter, venus, saturno, sol); tipo dia, rito, selo ou raro. O modelo da 1ª lunação está em scripts/oficio/leituras-lunacao-1.csv."),
      el("div", {}, el("label", { for: "of-csv" }, "Arquivo CSV (UTF-8)"), arquivo), csvMsg),
    el("section", { class: "bloco" }, el("h2", {}, "Etapas da prática"), etapas));
  await Promise.all([carregarAvisos(), carregarChave(), carregarMes(), carregarEtapas()]);
}

/** CSV com aspas, aspas dobradas e quebras de linha dentro de campos (RFC 4180). */
export function parseCsv(texto) {
  const linhas = [];
  let linha = [], campo = "", aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = "";
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}
