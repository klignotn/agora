// @ts-check
// Painel: aba Conteúdo (papéis escada e ritos). Cadastro dos Cadernos, leituras, aulas, reuniões
// de quinta, Magia na Prática e encontros, com envio de PDF e áudio ao Storage. Cada tipo diz o papel que o edita,
// as colunas da lista e os campos do formulário (CONTENT).
import { authMessage, el, formatDate, formatDateTime, gradeLabel, sb, toast } from "./sb.js";
import { can, dialog, gradeOptions, run, select, table, toLocalInput } from "./painel-comum.js";

const SUB = [["", "Grau todo"], [1, "1"], [2, "2"], [3, "3"], [4, "4"]];
const CONTENT = {
  texts: {
    label: "Cadernos", role: "escada", order: ["grade_level", "subgrade_position", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Texto", (r) => [r.code, r.title].filter(Boolean).join(" · ")],
      ["Arquivos", (r) => [r.pdf_path && "PDF", r.audio_path && "áudio"].filter(Boolean).join(", ") || "—"]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"], ["kind", "Tipo", [["instrucao", "Caderno de Instrução"], ["monografia", "Caderno do subgrau"]]],
      ["code", "Código (ex.: I.1)", "text"], ["title", "Título", "text"], ["summary", "Resumo", "textarea"],
      ["pdf_path", "PDF", "file"], ["audio_path", "Áudio", "file"], ["position", "Ordem", "number"]],
  },
  readings: {
    label: "Leituras", role: "escada", order: ["grade_level", "subgrade_position", "layer", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Camada", (r) => r.layer],
      ["Leitura", (r) => `${r.author} · ${r.title}${r.excerpt ? ` (${r.excerpt})` : ""}`]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"],
      ["layer", "Camada", [["central", "Central"], ["complementar", "Complementar"], ["aprofundamento", "Aprofundamento"]]],
      ["author", "Autor", "text"], ["title", "Título", "text"], ["excerpt", "Trecho", "text"], ["note", "Nota", "textarea"],
      ["url", "Link (só assinantes)", "text"], ["pdf_path", "PDF (só assinantes)", "file"],
      ["audio_path", "Áudio da leitura (segue o grau)", "file"], ["position", "Ordem", "number"]],
  },
  lessons: {
    label: "Aulas", role: "escada", order: ["grade_level", "subgrade_position", "position"],
    cols: [["Grau", (r) => gradeLabel(r.grade_level)], ["Sub", (r) => r.subgrade_position ?? "—"], ["Aula", (r) => r.title],
      ["Acesso", (r) => r.requires_subscription ? "assinantes" : "livre no grau"]],
    fields: [["grade_level", "Grau", "grade"], ["subgrade_position", "Subgrau", "sub"], ["title", "Título", "text"], ["description", "Descrição", "textarea"],
      ["youtube_id", "Código do vídeo no YouTube (11 caracteres)", "text"], ["duration_min", "Duração (min)", "number"],
      ["requires_subscription", "Só para assinantes, mesmo nos graus grátis", "checkbox"], ["position", "Ordem", "number"]],
  },
  reunioes: {
    label: "Reuniões de quinta", role: "ritos", order: ["starts_at"],
    ajuda: "A pauta de cada quinta: aparece no Início de todos, com o trecho e as perguntas. Quem foi a cada reunião está em Turmas.",
    cols: [["Quando", (r) => formatDateTime(r.starts_at)], ["Tema", (r) => r.title], ["Leitura", (r) => r.leitura || "—"]],
    fields: [["title", "Tema", "text"], ["starts_at", "Data e hora (Brasília)", "datetime"], ["description", "Do que se trata, em uma ou duas frases", "textarea"],
      ["leitura", "Trecho para ler antes (ex.: Apuleio, livro XI, capítulos 1 e 2)", "text"], ["reading_id", "Leitura do grau com o link do texto", "reading"],
      ["perguntas", "Perguntas para a conversa, uma por linha", "linhas"], ["link", "Link da sala (vazio: Discord da Ágora)", "text"]],
  },
  magia: {
    label: "Magia na Prática", role: "escada", bucket: "magia", order: ["kind", "position"],
    cols: [["Tipo", (r) => ({ ritual: "Ritual do mês", oficina: "Oficina", biblioteca: "Biblioteca", ao_vivo: "Ao vivo" })[r.kind]],
      ["Título", (r) => r.title], ["Quando", (r) => (r.starts_at ? formatDateTime(r.starts_at) : "—")],
      ["Arquivos", (r) => [r.youtube_id && "vídeo", r.audio_path && "áudio", r.pdf_path && "PDF", r.body && "texto"].filter(Boolean).join(", ") || "—"],
      ["Situação", (r) => (r.published ? "publicado" : "rascunho")
        + (r.liberado_em && new Date(r.liberado_em) > new Date() ? ` · anual até ${formatDate(r.liberado_em)}` : "")]],
    fields: [["kind", "Tipo", [["ritual", "Ritual do mês"], ["oficina", "Oficina"], ["ao_vivo", "Encontro ao vivo"], ["biblioteca", "Biblioteca (PDF)"]]],
      ["title", "Título", "text"], ["summary", "Resumo (todos veem)", "textarea"],
      ["preview", "Prévia: o primeiro parágrafo (todos veem)", "textarea"],
      ["body", "Texto completo em markdown (só assinantes)", "textarea"],
      ["youtube_id", "Código do vídeo no YouTube (11 caracteres; só assinantes)", "text"],
      ["audio_path", "Áudio (só assinantes)", "file"], ["pdf_path", "PDF (só assinantes)", "file"],
      ["starts_at", "Data e hora do encontro ao vivo (Brasília)", "datetime"], ["link", "Link da sala ao vivo (só assinantes)", "text"],
      ["duration_min", "Duração (min)", "number"],
      ["liberado_em", "Antes para o plano anual: abre para todos os assinantes em (Brasília; vazio = já aberto)", "datetime"],
      ["published", "Publicado (desmarque para deixar como rascunho)", "checkbox"],
      ["position", "Ordem", "number"]],
  },
  meetings: {
    label: "Encontros", role: "ritos", order: ["date"],
    cols: [["Data", (r) => formatDate(r.date)], ["Encontro", (r) => r.name]],
    fields: [["date", "Data (sempre 21h, Brasília)", "date"], ["name", "Nome (ex.: Porta de Prata, Segundo Selo)", "text"]],
  },
};

export async function renderConteudoAdmin(area) {
  const kinds = Object.entries(CONTENT).filter(([, c]) => can(c.role));
  const which = select(kinds.map(([k, c]) => [k, c.label]), kinds[0][0], { "aria-label": "Tipo de conteúdo" });
  const grade = select(gradeOptions(true), "", { "aria-label": "Filtrar por grau" });
  const list = el("div", {});
  const load = async () => {
    const spec = CONTENT[which.value];
    grade.hidden = !spec.fields.some(([, , t]) => t === "grade");
    let q = sb.from(which.value).select("*");
    if (grade.value !== "" && !grade.hidden) q = q.eq("grade_level", Number(grade.value));
    for (const o of spec.order) q = q.order(o, { ascending: true, nullsFirst: true });
    const { data, error } = await q;
    if (error) throw error;
    list.replaceChildren(spec.ajuda ? el("p", { class: "secundario prosa intro-aba" }, spec.ajuda) : "", table([
      ...spec.cols.map(([label, render]) => ({ label, render })),
      { label: "", class: "dir", render: (r) => el("button", { type: "button", class: "link link-ouro", onclick: () => editRow(which.value, r, load) }, "editar") },
    ], data, "Nada cadastrado com este filtro."));
  };
  which.addEventListener("change", () => load().catch((e) => toast(authMessage(e), "erro")));
  grade.addEventListener("change", () => load().catch((e) => toast(authMessage(e), "erro")));
  area.replaceChildren(
    el("div", { class: "filtros" }, which, grade,
      el("button", { type: "button", class: "btn btn-pequeno", onclick: () => editRow(which.value, null, load) }, "Novo")),
    list);
  await load();
}

/** As leituras do grau que têm link ou PDF, para ligar à pauta de uma reunião. */
async function leiturasComTexto() {
  const { data } = await sb.from("readings").select("id, grade_level, subgrade_position, author, title, excerpt, url, pdf_path").order("grade_level").order("subgrade_position");
  return [["", "Nenhuma (só o trecho escrito)"], ...(data ?? []).filter((r) => r.url || r.pdf_path)
    .map((r) => [r.id, `${gradeLabel(r.grade_level)}.${r.subgrade_position ?? "—"} · ${[r.author, r.title, r.excerpt].filter(Boolean).join(", ")}`])];
}

async function editRow(kind, row, reload) {
  const spec = CONTENT[kind];
  const leituras = spec.fields.some((f) => f[2] === "reading") ? await leiturasComTexto() : [];
  const inputs = {};
  const files = {};
  const body = el("form", { class: "formulario", id: "form-conteudo", onsubmit: (e) => { e.preventDefault(); save(); } },
    spec.fields.map(([name, label, type]) => {
      const id = `f-${name}`;
      const value = row?.[name] ?? (name === "published" ? true : null);
      let input;
      if (type === "grade") input = select(gradeOptions(false), value ?? 0, { id });
      else if (type === "sub") input = select(SUB, value ?? "", { id });
      else if (Array.isArray(type)) input = select(type, value ?? type[0][0], { id });
      else if (type === "textarea") { input = el("textarea", { id }); input.value = value ?? ""; }
      else if (type === "linhas") { input = el("textarea", { id, rows: "5" }); input.value = (value ?? []).join("\n"); }
      else if (type === "reading") input = select(leituras, value ?? "", { id });
      else if (type === "checkbox") {
        input = el("input", { id, type: "checkbox", checked: Boolean(value) });
        inputs[name] = input;
        return el("label", { class: "check" }, input, label);
      } else if (type === "file") {
        input = el("input", { id, type: "file", accept: name === "audio_path" ? "audio/*" : "application/pdf" });
        files[name] = input;
        inputs[name] = { value };
        return el("div", {}, el("label", { for: id }, label),
          value && el("p", { class: "ajuda" }, `Atual: ${value}`), input);
      } else if (type === "datetime") input = el("input", { id, type: "datetime-local", value: toLocalInput(value) });
      else input = el("input", { id, type: type === "number" ? "number" : type === "date" ? "date" : "text", value: value ?? "" });
      inputs[name] = input;
      return el("div", {}, el("label", { for: id }, label), input);
    }));

  async function save() {
    const out = {};
    for (const [name, , type] of spec.fields) {
      const inp = inputs[name];
      if (type === "checkbox") out[name] = inp.checked;
      else if (type === "file") out[name] = inp.value ?? null;
      else if (type === "number" || type === "grade") out[name] = inp.value === "" ? (type === "number" ? 0 : null) : Number(inp.value);
      else if (type === "sub") out[name] = inp.value === "" ? null : Number(inp.value);
      else if (type === "linhas") out[name] = inp.value.split("\n").map((x) => x.trim()).filter(Boolean);
      else if (type === "datetime") out[name] = inp.value ? new Date(`${inp.value}:00-03:00`).toISOString() : null;
      else out[name] = inp.value.trim() === "" ? null : inp.value.trim();
    }
    const ok = await run(async () => {
      for (const [name, input] of Object.entries(files)) {
        const file = input.files[0];
        if (!file) continue;
        const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
        const path = spec.bucket ? `${out.kind ?? "geral"}/${Date.now()}-${safe}` : `grau-${out.grade_level ?? 0}/${Date.now()}-${safe}`;
        const up = await sb.storage.from(spec.bucket ?? "textos").upload(path, file, { contentType: file.type || undefined });
        if (up.error) throw up.error;
        out[name] = path;
      }
      const res = row ? await sb.from(kind).update(out).eq("id", row.id) : await sb.from(kind).insert(out);
      if (res.error) throw res.error;
    }, row ? "Alterações salvas." : "Cadastrado.");
    if (ok) { dlg.close(); reload(); }
  }

  const dlg = dialog(row ? `Editar: ${spec.label}` : `Novo: ${spec.label}`, body, [
    row && el("button", { type: "button", class: "link apagar", onclick: async () => {
      if (!confirm("Apagar este item? Não dá para desfazer.")) return;
      const ok = await run(async () => { const r = await sb.from(kind).delete().eq("id", row.id); if (r.error) throw r.error; }, "Apagado.");
      if (ok) { dlg.close(); reload(); }
    } }, "Apagar"),
    el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
    el("button", { type: "submit", class: "btn", form: "form-conteudo" }, "Salvar"),
  ]);
}
