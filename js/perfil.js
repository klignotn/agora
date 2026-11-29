// Perfil do membro: cartão, requisitos do próximo grau, monografias (uma por grau, do I ao VII),
// Cadernos da Ágora, diário, convites, dados pessoais, assinatura, histórico e segurança.
import {
  authMessage, avatar, el, formatDate, GRADE_COLUMNS, gradeLabel, icon, milhar, openFile, requireSession, sb, sealCard, setGradeAccent, signedUrl, textLabel, toast, TZ,
} from "./sb.js";

// Estrutura fixa da monografia, em espelho com a dos Cadernos.
const MODELO = [
  "## A pergunta do grau, e a minha resposta",
  "## Diálogo com as leituras (pelo menos duas, com a referência)",
  "## A prática, a partir do diário",
  "## O que é fonte e o que é interpretação minha",
].join("\n\n\n") + "\n";

const app = document.getElementById("app");
const session = await requireSession();
const uid = session.user.id;
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, grades, reqs, monos, journal, rel, invites = [];

async function load() {
  const [p, g, r, m, j, rl, iv] = await Promise.all([
    sb.rpc("my_profile"),
    sb.from("grades").select(GRADE_COLUMNS).order("level"),
    sb.rpc("my_requirements"),
    sb.from("member_monographs").select("*").order("created_at", { ascending: false }),
    sb.from("journal_entries").select("id, grade_level, body, created_at").order("created_at", { ascending: false }).limit(30),
    sb.rpc("my_relationships"),
    sb.rpc("my_invites"),
  ]);
  for (const x of [p, g, r, m, j, rl, iv]) if (x.error) throw x.error;
  if (!p.data) throw new Error("Não encontramos o seu perfil. Saia e entre de novo; se continuar, fale com a gente.");
  me = p.data; grades = g.data; reqs = r.data; monos = m.data; journal = j.data; rel = rl.data; invites = iv.data ?? [];
  if (me.reviewer_volunteer) document.getElementById("nav-avaliar").hidden = false;
  setGradeAccent(me.grade_level);
}

// ---------- Utilidades ----------

const grade = (level) => grades.find((g) => g.level === level) ?? { level, name: gradeLabel(level) };
const fullGrade = (level) => level === 8 ? grade(8).name : `${gradeLabel(level)} · ${grade(level).name}`;
const dateTimeBR = (iso) => new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
const STATUS = { rascunho: "Rascunho", enviada: "Enviada", em_leitura: "Em leitura", passa: "Passa", ainda_nao: "Ainda não" };
const SUB_STATUS = { ativo: "Ativa", pendente: "Aguardando pagamento", cancelado: "Cancelada", inadimplente: "Pausada (pagamento atrasado)" };
/** Palavras do texto, sem contar as linhas de título da estrutura ("## …"), como no servidor. */
const words = (s) => ((s ?? "").replace(/^[ \t]*#.*$/gm, "").trim().match(/\S+/g) ?? []).length;
const hasMono = (level) => grades.find((g) => g.level === level)?.requires_monograph;

function section(id, title, ...children) {
  return el("section", { class: "bloco", id, "aria-labelledby": `t-${id}` }, el("h2", { id: `t-${id}` }, title), ...children);
}

function assinarHref() {
  return `assinar.html?${new URLSearchParams({ email: me.email ?? "", name: me.name ?? "" })}`;
}

function feedback(box, message, ok = false) {
  box.className = ok ? "ok" : "erro";
  box.textContent = message;
  box.hidden = false;
}

// ---------- Tela ----------

function render() {
  const nav = el("nav", { class: "indice", "aria-label": "Seções do perfil" },
    [["requisitos", "Próximo grau"], ["monografias", "Monografias"], ["textos", "Cadernos"], ["diario", "Diário"], ["convites", "Convites"],
      ["dados", "Dados pessoais"], ["assinatura", "Assinatura"], ["historico", "Histórico"], ["seguranca", "Segurança"]]
      .map(([id, label]) => el("a", { href: `#${id}` }, label)));

  app.replaceChildren(
    renderCard(), nav, renderRequirements(), renderMonographs(), renderAgoraTexts(), renderJournal(), renderInvites(),
    renderPersonal(), renderSubscription(), renderHistory(), renderSecurity(),
  );
}

// ---------- Cartão de membro ----------

function renderCard() {
  const initials = (me.nickname || me.name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const foto = el("button", { type: "button", class: "foto", "aria-label": "Trocar foto", onclick: () => document.getElementById("arquivo-foto").click() },
    initials, el("span", { class: "trocar" }, "Trocar foto"));
  if (me.avatar_path) {
    signedUrl("avatars", me.avatar_path)
      .then((url) => foto.replaceChildren(el("img", { src: url, alt: "" }), el("span", { class: "trocar" }, "Trocar foto")))
      .catch(() => {});
  }

  const g = grade(me.grade_level);
  return el("section", { class: "cartao-membro", "aria-label": "Cartão de membro" },
    foto,
    el("div", {},
      el("p", { class: "apelido" }, `Membro nº ${String(me.member_number).padStart(4, "0")}`),
      el("h1", {}, me.name || "Sem nome"),
      me.nickname && el("p", { class: "apelido" }, `Prefere ser chamado(a) de ${me.nickname}`),
      el("div", { class: "selos-perfil" },
        el("span", { class: "tag tag-ouro" }, fullGrade(me.grade_level)),
        me.subgrade && me.grade_level >= 1 && me.grade_level <= 7 && el("span", { class: "tag" }, `Subgrau ${me.grade_level}.${me.subgrade}`),
        me.founder && el("span", { class: "tag" }, "Fundador do Primeiro Selo"),
        me.subscribed && el("span", { class: "tag" }, "Assinante"))),
    el("dl", { class: "fatos" },
      fact("Na Ágora desde", formatDate(me.created_at)),
      fact("No grau desde", formatDate(me.grade_since)),
      fact("Luas no grau", String(me.moons_in_grade ?? 0)),
      fact("Padrinho/madrinha", rel?.padrinho ? (rel.padrinho.nickname || rel.padrinho.name) : "—"),
      fact("Irmão de selo", rel?.dupla?.membros?.length ? rel.dupla.membros.map((x) => x.nickname || x.name).join(" e ") : "—"),
      fact("Núcleo", me.nucleus || "—"),
      g.office && fact("Ofício do grau", g.office),
      me.is_staff && fact("Equipe", me.staff_area || "sim")),
    el("div", { class: "cartao-selos" }, sealCard(grades, me.grade_level, 120)),
  );
}

function fact(label, value) {
  return el("div", { class: "fato" }, el("dt", {}, label), el("dd", {}, value));
}

document.getElementById("arquivo-foto").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return alert("Use uma foto em JPG, PNG ou WebP.");
  try {
    const blob = await squareJpeg(file, 512);
    const path = `${uid}/avatar-${Date.now()}.jpg`;
    const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const old = me.avatar_path;
    const { error } = await sb.from("profiles").update({ avatar_path: path }).eq("id", uid);
    if (error) throw error;
    if (old) sb.storage.from("avatars").remove([old]);
    me.avatar_path = path;
    render();
    toast("Foto atualizada.");
  } catch (err) {
    alert(`Não foi possível trocar a foto: ${authMessage(err)}`);
  }
});

/** Corta a foto no centro em quadrado e reduz para size×size, em JPEG. */
async function squareJpeg(file, size) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Foto inválida.")), "image/jpeg", 0.85));
}

// ---------- Requisitos para o próximo grau ----------

function renderRequirements() {
  if (!reqs.next) {
    return section("requisitos", "Próximo grau", el("p", { class: "secundario" }, "Você chegou à Oitava, o fim da escada."));
  }
  const n = reqs.next;
  return section("requisitos", `Rumo ao ${n.level === 8 ? n.name : `${gradeLabel(n.level)} · ${n.name}`}`,
    el("p", { class: "ajuda" }, `Na data do próximo selo${reqs.next_date ? ` (${formatDate(reqs.next_date)})` : ""}, quem cumpriu tudo sobe de grau automaticamente.`),
    el("ul", { class: "requisitos" }, reqs.items.map((i) => el("li", { class: i.done === true ? "ok-req" : i.done === null ? "info-req" : "" },
      el("span", { class: "marca-req" }, i.done === true ? icon("check", "16") : i.done === null ? icon("pendente", "16") : null),
      el("div", {}, el("div", {}, i.label, i.done === true ? el("span", { class: "sr-only" }, " (cumprido)") : null),
        i.detail && el("div", { class: "det" }, i.detail))))),
    el("p", { class: `pronto ${reqs.ready ? "ok" : "ajuda"}` }, reqs.ready
      ? "Tudo pronto: você sobe na data do selo."
      : "Os itens sem marca ainda estão pendentes."));
}

// ---------- Minhas monografias ----------

function renderMonographs() {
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
    : el("p", { class: "vazio-proximo" }, me.grade_level === 0
      ? "A monografia começa no Grau I: uma por grau, até o VII."
      : "Você ainda não começou a monografia do grau. O rascunho fica só com você até ser enviado.");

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
function openCurrentMonograph() {
  if (!hasMono(me.grade_level)) return;
  openEditor(monos.find((m) => m.grade_level === me.grade_level) ?? null);
}

function openEditor(m) {
  const editable = !m || ["rascunho", "ainda_nao"].includes(m.status);
  const dlg = el("dialog", { class: "largo" });
  const erro = el("p", { role: "alert", hidden: true });
  let filePath = m?.file_path ?? null;

  // Graus com monografia ainda não começada (o atual primeiro); uma já existente fica no seu grau.
  const livres = Array.from({ length: me.grade_level + 1 }, (_, l) => me.grade_level - l)
    .filter((l) => hasMono(l) && !monos.some((x) => x.grade_level === l));
  const gradeSel = el("select", { id: "m-grau", disabled: !!m || !editable },
    (m ? [m.grade_level] : livres).map((l) => el("option", { value: l, selected: (m?.grade_level ?? me.grade_level) === l }, fullGrade(l))));
  const title = el("input", { id: "m-titulo", type: "text", maxlength: "200", value: m?.title ?? "", disabled: !editable });
  const body = el("textarea", { id: "m-texto", maxlength: "100000", disabled: !editable });
  body.value = m?.body || (editable ? MODELO : "");
  const tema = el("div", { class: "mono-tema" });
  const counter = el("p", { class: "contador" });
  const update = () => {
    const g = grade(Number(gradeSel.value));
    const n = words(body.value);
    const [min, max] = [g.monograph_min_words, g.monograph_max_words];
    tema.replaceChildren(g.monograph_theme
      ? el("p", { class: "nota" }, el("strong", {}, "Tema: "), g.monograph_theme, ` ${min ? `${milhar(min)} a ${milhar(max)} palavras.` : ""}`)
      : "");
    counter.textContent = `${milhar(n)} palavras${min ? (n < min ? ` · faltam ${milhar(min - n)} para o mínimo` : n > max ? ` · passou ${milhar(n - max)} do máximo` : " · dentro do tamanho") : ""}`;
    counter.className = `contador${min && (n < min || n > max) ? " fora" : ""}`;
  };
  body.addEventListener("input", update);
  gradeSel.addEventListener("change", update);
  update();

  const fileInfo = el("span", { class: "ajuda" });
  const showFile = () => fileInfo.replaceChildren(filePath
    ? el("span", {}, "Arquivo anexado. ", editable && el("button", { type: "button", class: "link", onclick: () => { filePath = null; showFile(); } }, "remover"))
    : "Nenhum arquivo anexado.");
  showFile();
  const fileInput = el("input", { type: "file", accept: ".pdf,.docx,.odt,application/pdf", disabled: !editable });

  async function save(status) {
    erro.hidden = true;
    try {
      const file = fileInput.files[0];
      if (file) {
        if (file.size > 10 * 1024 * 1024) throw new Error("O arquivo passa de 10 MB.");
        const safe = file.name.normalize("NFD").replace(/[^\w.-]+/g, "_").slice(-80);
        const path = `${uid}/${Date.now()}-${safe}`;
        const up = await sb.storage.from("monografias").upload(path, file, { contentType: file.type || undefined });
        if (up.error) throw up.error;
        filePath = path;
      }
      const row = { title: title.value.trim(), body: body.value, file_path: filePath, status };
      const res = m
        ? await sb.from("member_monographs").update(row).eq("id", m.id)
        : await sb.from("member_monographs").insert({ ...row, profile_id: uid, grade_level: Number(gradeSel.value) });
      if (res.error) throw res.error;
      dlg.close();
      toast(status === "enviada" ? "Monografia enviada. Dois leitores serão sorteados." : "Rascunho salvo.");
      await refresh();
    } catch (err) {
      feedback(erro, authMessage(err));
    }
  }

  const buttons = el("div", { class: "acoes-form" }, erro,
    el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, editable ? "Cancelar" : "Fechar"));
  if (m && m.status === "rascunho") {
    buttons.insertBefore(el("button", {
      type: "button", class: "link", onclick: async () => {
        if (!confirm("Apagar este rascunho? Não dá para desfazer.")) return;
        const { error } = await sb.from("member_monographs").delete().eq("id", m.id);
        if (error) return feedback(erro, authMessage(error));
        if (m.file_path) sb.storage.from("monografias").remove([m.file_path]);
        dlg.close();
        await refresh();
      },
    }, "Apagar rascunho"), buttons.children[1]);
  }
  if (editable) {
    buttons.append(
      el("button", { type: "button", class: "btn btn-linha", onclick: () => save("rascunho") }, "Salvar rascunho"),
      el("button", {
        type: "button", class: "btn", onclick: () => {
          if (confirm("Enviar para leitura? Depois de enviada, a monografia não pode mais ser alterada.")) save("enviada");
        },
      }, "Enviar para leitura"));
  }

  dlg.append(el("form", { method: "dialog", class: "editor form-grade", onsubmit: (e) => e.preventDefault() },
    el("h2", {}, m ? (m.title || "Monografia") : "Monografia do grau"),
    m && el("p", {}, el("span", { class: `status ${m.status}` }, STATUS[m.status])),
    m?.feedback && el("div", { class: "devolutiva" }, m.feedback),
    el("div", {}, el("label", { for: "m-grau" }, "Grau"), gradeSel),
    tema,
    el("div", {}, el("label", { for: "m-titulo" }, "Título"), title),
    el("div", {}, el("label", { for: "m-texto" }, "Texto"),
      editable && el("p", { class: "ajuda" }, "Os quatro títulos são a estrutura: escreva embaixo de cada um. Eles não contam como palavras."),
      body, counter),
    el("div", {}, el("label", {}, "Arquivo (opcional: PDF, DOCX ou ODT, até 10 MB)"), fileInfo, editable && el("div", { class: "campo-arquivo" }, fileInput)),
    buttons));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
}

async function refresh() {
  await load();
  const y = window.scrollY;
  render();
  window.scrollTo(0, y);
}

// ---------- Cadernos da Ágora (os textos que a Ágora escreve) ----------

function renderAgoraTexts() {
  const box = el("div", {}, el("p", { class: "secundario" }, "Carregando…"));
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
          t.locked === "assinatura" && el("p", { class: "cadeado" }, icon("cadeado", "16"), el("a", { href: assinarHref() }, "disponível com a assinatura")),
          !t.locked && (t.pdf_path || t.audio_path) && el("div", { class: "item-acoes" },
            t.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.pdf_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "pdf" }).then(() => {}, () => {}); } }, "Ler PDF"),
            t.audio_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => { openFile(e, "textos", t.audio_path); sb.rpc("log_text_open", { p_text: t.id, p_kind: "audio" }).then(() => {}, () => {}); } }, "Ouvir áudio"))))))));
    })
    .catch((err) => box.replaceChildren(el("p", { class: "erro" }, authMessage(err))));
  return section("textos", "Cadernos",
    el("p", { class: "ajuda" }, "Os textos que a Ágora escreve para você: o Caderno de Instrução e os três Cadernos de cada grau que você já percorreu."), box);
}

// ---------- Diário ----------

function renderJournal() {
  const text = el("textarea", { id: "diario-novo", maxlength: "20000", placeholder: "O que a leitura ou o encontro de hoje despertou em você?" });
  const msg = el("p", { hidden: true });
  const form = el("form", { class: "form-grade", onsubmit: async (e) => {
    e.preventDefault();
    if (!text.value.trim()) return;
    const { error } = await sb.from("journal_entries").insert({ body: text.value.trim(), grade_level: me.grade_level });
    if (error) return feedback(msg, authMessage(error));
    toast("Anotação guardada.");
    await refresh();
  } },
  el("label", { for: "diario-novo", class: "sr-only" }, "Nova anotação"), text,
  el("div", { class: "acoes-form" }, msg, el("button", { class: "btn btn-pequeno", type: "submit" }, "Guardar anotação")));

  const list = journal.length
    ? el("div", { class: "diario-lista" }, journal.map((j) => el("article", { class: "diario-item" },
      el("time", { datetime: j.created_at }, `${dateTimeBR(j.created_at)}${j.grade_level != null ? ` · ${gradeLabel(j.grade_level)}` : ""}`),
      el("p", {}, j.body),
      el("button", { type: "button", class: "link", onclick: async () => {
        if (!confirm("Apagar esta anotação?")) return;
        const { error } = await sb.from("journal_entries").delete().eq("id", j.id);
        if (error) return alert(authMessage(error));
        await refresh();
      } }, "apagar"))))
    : el("p", { class: "vazio-proximo diario-lista" }, "Nenhuma anotação ainda. Comece respondendo à pergunta do grau, ou anote o que a leitura de hoje despertou.");

  const q = grade(me.grade_level).journal_question;
  return section("diario", "Diário de estudo",
    q && el("p", { class: "nota" }, `Pergunta do grau: ${q}`),
    el("p", { class: "ajuda intro-secao" }, "Só você lê o seu diário. Nem a equipe tem acesso."), form, list);
}

// ---------- Convites: padrinho, afilhados e código ----------

function renderInvites() {
  const parts = [];

  // Quem já tem padrinho vê quem é; quem não tem pode usar um código.
  if (rel?.padrinho) {
    parts.push(el("div", { class: "vinculo" }, avatar(rel.padrinho, "m"),
      el("div", {}, el("p", { class: "rotulo" }, "Padrinho ou madrinha"),
        el("p", { class: "vinculo-nome" }, rel.padrinho.nickname || rel.padrinho.name),
        el("p", { class: "ajuda" }, `Desde ${formatDate(rel.padrinho.since)}`))));
  } else {
    const input = el("input", { id: "codigo-convite", type: "text", maxlength: "20", placeholder: "AGORA-XXXXXX", autocapitalize: "characters", autocomplete: "off" });
    const msg = el("p", { hidden: true });
    parts.push(el("form", { class: "form-grade form-convite", onsubmit: async (e) => {
      e.preventDefault();
      if (!input.value.trim()) return feedback(msg, "Digite o código.");
      const { data, error } = await sb.rpc("redeem_invite", { p_code: input.value });
      if (error) return feedback(msg, authMessage(error));
      toast(`Pronto: ${data.name} agora é seu padrinho ou madrinha.`);
      await refresh();
    } },
    el("div", {}, el("label", { for: "codigo-convite" }, "Tenho um código de convite"), input,
      el("p", { class: "ajuda" }, "Sem código, a equipe indica um padrinho ou madrinha entre os voluntários.")),
    el("div", { class: "acoes-form" }, msg, el("button", { type: "submit", class: "btn btn-linha" }, "Usar código"))));
  }

  // Do Grau III em diante (ou equipe): convites, afilhados e a vontade de apadrinhar.
  if (me.grade_level >= 3 || me.is_staff) {
    const abertos = invites.filter((i) => i.status === "aberto").length;
    const msg = el("p", { hidden: true });
    parts.push(el("div", { class: "convites" },
      el("div", { class: "convites-topo" },
        el("p", { class: "rotulo" }, "Seus convites"),
        el("button", {
          type: "button", class: "btn btn-pequeno", disabled: abertos >= 3, onclick: async (e) => {
            e.currentTarget.disabled = true;
            const { error } = await sb.rpc("create_invite");
            if (error) { e.currentTarget.disabled = false; return feedback(msg, authMessage(error)); }
            toast("Convite gerado. Ele vale por 30 dias.");
            await refresh();
          },
        }, "Gerar convite")),
      el("p", { class: "ajuda" }, abertos >= 3
        ? "Você tem 3 convites abertos, o máximo. Quando um for usado ou vencer, dá para gerar outro."
        : "Cada convite vale para uma pessoa, por 30 dias. Quem assinar com ele vira seu afilhado ou afilhada."),
      msg,
      invites.length ? el("ul", { class: "lista-convites" }, invites.map(renderInvite)) : null));

    const vol = el("input", { type: "checkbox", checked: me.sponsor_volunteer, onchange: async (e) => {
      const { error } = await sb.from("profiles").update({ sponsor_volunteer: e.target.checked }).eq("id", uid);
      if (error) { e.target.checked = !e.target.checked; return toast(authMessage(error), "erro"); }
      me.sponsor_volunteer = e.target.checked;
      toast(e.target.checked ? "Você está na lista de voluntários para apadrinhar." : "Você saiu da lista de voluntários.");
    } });
    parts.push(el("label", { class: "check" }, vol, "Aceito apadrinhar quem entrar sem código (a equipe faz a indicação)."));

    const afilhados = rel?.afilhados ?? [];
    parts.push(el("div", {}, el("p", { class: "rotulo" }, "Seus afilhados"),
      afilhados.length
        ? el("ul", { class: "vinculos" }, afilhados.map((a) => el("li", { class: "vinculo" }, avatar(a, "s"),
          el("span", {}, a.nickname || a.name), el("span", { class: "ajuda" }, gradeLabel(a.grade_level)))))
        : el("p", { class: "ajuda" }, "Ninguém ainda. Compartilhe o link de convite.")));
  }

  return section("convites", "Convites",
    el("p", { class: "ajuda intro-secao" }, "O padrinho é quem te convidou. Acompanha seus primeiros passos no Grau I, em três conversas. Não manda em você nem avalia seu trabalho."),
    el("div", { class: "pilha" }, parts));
}

const INVITE_STATUS = { aberto: "aberto", usado: "usado", vencido: "vencido" };

function renderInvite(i) {
  const link = new URL(`assinar.html?convite=${i.code}`, location.href).href;
  const texto = `Quero te convidar para a Ágora, uma escola livre de filosofia, religiões e esoterismo. Ao assinar, use o meu código de convite ${i.code}: ${link}`;
  const status = i.status === "usado"
    ? `usado por ${i.used_by_name ?? "alguém"}${i.used_at ? ` em ${formatDate(i.used_at)}` : ""}`
    : i.status === "vencido" ? `vencido em ${formatDate(i.expires_at)}` : `aberto até ${formatDate(i.expires_at)}`;
  return el("li", { class: `convite-item convite-${i.status}` },
    el("div", {},
      el("p", { class: "convite-codigo numero" }, i.code),
      el("p", { class: "ajuda" }, el("span", { class: `tag${i.status === "aberto" ? " tag-ouro" : ""}` }, INVITE_STATUS[i.status]), " ", status)),
    i.status === "aberto" && el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
        try { await navigator.clipboard.writeText(link); toast("Link do convite copiado."); } catch { prompt("Copie o link:", link); }
      } }, "Copiar link"),
      el("a", { class: "btn btn-linha btn-pequeno", href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" },
        icon("seta-fora", "16"), "Enviar no WhatsApp")));
}

// ---------- Dados pessoais ----------

function renderPersonal() {
  const field = (id, label, attrs = {}, cls = "") => el("div", { class: cls },
    el("label", { for: id }, label), el("input", { id, name: id, ...attrs }));
  const bio = el("textarea", { id: "bio", name: "bio", maxlength: "1000" });
  bio.value = me.bio ?? "";
  const msg = el("p", { hidden: true });

  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k) => (f.get(k) ?? "").toString().trim() || null;
    const name = (v("name") ?? "").replace(/\s+/g, " ");
    const whatsapp = (v("whatsapp") ?? "").replace(/\D/g, "") || null;
    const birth = v("birth_date");
    if (name.length < 2) return feedback(msg, "Informe seu nome.");
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) return feedback(msg, "WhatsApp com DDD, por exemplo (11) 98765-4321.");
    if (birth && (birth < "1900-01-01" || birth > new Date().toISOString().slice(0, 10))) return feedback(msg, "Data de nascimento inválida.");
    const row = {
      name, nickname: v("nickname"), whatsapp, birth_date: birth, city: v("city"), state: v("state"),
      country: v("country") ?? "Brasil", instagram: v("instagram")?.replace(/^@/, "") ?? null,
      discord: v("discord"), bio: v("bio"), nucleus: v("nucleus"),
      reviewer_volunteer: f.get("reviewer_volunteer") === "on",
    };
    const { error } = await sb.from("profiles").update(row).eq("id", uid);
    if (error) return feedback(msg, authMessage(error));
    Object.assign(me, row);
    feedback(msg, "Dados salvos.", true);
  } },
  field("name", "Nome completo", { type: "text", autocomplete: "name", maxlength: "120", value: me.name ?? "" }),
  field("nickname", "Como prefere ser chamado(a)", { type: "text", maxlength: "60", value: me.nickname ?? "" }),
  field("email", "E-mail da conta", { type: "email", value: me.email ?? "", disabled: true }),
  field("whatsapp", "WhatsApp com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", value: me.whatsapp ?? "" }),
  field("birth_date", "Data de nascimento", { type: "date", value: me.birth_date ?? "" }),
  field("city", "Cidade", { type: "text", autocomplete: "address-level2", maxlength: "80", value: me.city ?? "" }),
  field("state", "Estado", { type: "text", autocomplete: "address-level1", maxlength: "40", value: me.state ?? "" }),
  field("country", "País", { type: "text", autocomplete: "country-name", maxlength: "60", value: me.country ?? "Brasil" }),
  field("instagram", "Instagram", { type: "text", maxlength: "60", placeholder: "@", value: me.instagram ?? "" }),
  field("discord", "Discord", { type: "text", maxlength: "60", value: me.discord ?? "" }),
  field("nucleus", "Núcleo local (cidade ou grupo presencial)", { type: "text", maxlength: "80", value: me.nucleus ?? "" }),
  el("div", { class: "toda" }, el("label", { for: "bio" }, "Sobre você (interesses, caminho, o que busca na Ágora)"), bio),
  me.grade_level >= 2 && el("label", { class: "check toda" },
    el("input", { type: "checkbox", name: "reviewer_volunteer", checked: me.reviewer_volunteer }),
    "Aceito ser sorteado(a) para ler provas de graus abaixo do meu (a leitura é anônima)."),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn", type: "submit" }, "Salvar dados")));

  return section("dados", "Dados pessoais",
    el("p", { class: "ajuda" }, "Usados só pela Ágora para organizar os encontros e falar com você. O e-mail da conta não muda por aqui; para trocar, fale com o staff."),
    form);
}

// ---------- Assinatura ----------

function renderSubscription() {
  const s = me.subscription;
  if (!s && me.is_staff) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa" }, "Você faz parte da equipe: tem acesso de assinante e vê o conteúdo de todos os graus, sem precisar assinar."));
  }
  if (!s) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa intro-secao" }, "Você ainda não assina. A assinatura dá acesso ao percurso completo, às aulas e aos PDFs das leituras."),
      el("a", { class: "btn btn-pequeno", href: assinarHref() }, "Assinar"));
  }
  return section("assinatura", "Assinatura",
    el("dl", { class: "fatos intro-secao" },
      fact("Situação", SUB_STATUS[s.status] ?? s.status),
      fact("Plano", s.plan === "anual" ? "Anual" : "Mensal"),
      fact("Pagamento", s.payment_method === "cartao" ? "Cartão" : s.payment_method === "bolsa" ? "Bolsa" : "Pix"),
      fact("Pago até", s.paid_until ? formatDate(s.paid_until) : "—")),
    s.status !== "ativo" && el("a", { class: "btn btn-pequeno", href: assinarHref() }, "Voltar a assinar"),
    el("p", { class: "ajuda nota-fim" }, "Para trocar de plano, pedir bolsa ou cancelar, fale com o staff. Cancelar não apaga o seu progresso na escada."));
}

// ---------- Histórico ----------

function renderHistory() {
  const items = [
    { at: me.created_at, text: "Entrada na Ágora (Grau 0)" },
    ...me.history.map((h) => ({ at: h.at, text: `${h.to > (h.from ?? -1) ? "Subiu para" : "Passou para"} ${fullGrade(h.to)}` })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  return section("historico", "Histórico",
    el("ul", { class: "lista" }, items.map((i) => el("li", {}, el("span", {}, i.text), el("time", { datetime: i.at }, formatDate(i.at))))));
}

// ---------- Segurança ----------

function renderSecurity() {
  const msg = el("p", { hidden: true });
  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const a = f.get("nova"), b = f.get("confirma");
    if (String(a).length < 8) return feedback(msg, "A senha precisa ter pelo menos 8 caracteres.");
    if (a !== b) return feedback(msg, "As duas senhas não são iguais.");
    const { error } = await sb.auth.updateUser({ password: String(a) });
    if (error) return feedback(msg, authMessage(error));
    e.currentTarget.reset();
    feedback(msg, "Senha trocada.", true);
  } },
  el("div", {}, el("label", { for: "nova" }, "Senha nova"), el("input", { id: "nova", name: "nova", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", {}, el("label", { for: "confirma" }, "Repita a senha nova"), el("input", { id: "confirma", name: "confirma", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn btn-linha", type: "submit" }, "Trocar senha")));

  return section("seguranca", "Segurança",
    form,
    el("div", { class: "acoes-form acoes-inicio" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => sb.auth.signOut({ scope: "global" }) }, "Sair de todos os aparelhos")),
    el("p", { class: "ajuda nota-fim" }, "Para baixar uma cópia dos seus dados ou excluir a conta, fale com o staff (LGPD)."));
}

// ---------- Início (no fim do arquivo, depois de todas as declarações) ----------

try {
  await load();
  render();
  if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  // Botão "Abrir o rascunho" do portal: perfil.html?monografia=abrir#monografias
  if (new URLSearchParams(location.search).get("monografia") === "abrir") {
    history.replaceState(null, "", `perfil.html${location.hash}`);
    openCurrentMonograph();
  }
} catch (err) {
  app.replaceChildren(el("p", { class: "carregando erro" }, authMessage(err)));
} finally {
  app.removeAttribute("aria-busy");
}
