// Conversa: o mural (publicações de todos), a sala do grau (todos do mesmo grau) e as particulares (entre
// companheiros). Quem tinha mensagens com a dupla quando elas acabaram ainda vê essa conversa, só para ler.
// Lê e escreve pelas funções conversa(),
// conversa_particular(), enviar_mensagem(), enviar_particular() e apagar_mensagem(); o Realtime só avisa
// que algo mudou e a página relê. Sem Realtime (ou no modo de exemplo), relê a cada 20 s.
// Endereços: #mural, #post-<id>, #grau, #dupla, #particular, #com-<id da pessoa>.
import { apresentarParte } from "./jornada.js";
import { authMessage, avatar, el, ajustarNavegacao, formatDate, formatDateTime, gradeLabel, icon, mostrarNovas, requireSession, sb, setGradeAccent, toast, todayBR } from "./sb.js";
import { nomeInsignia } from "./oficio.js";
import { filhos, vazio } from "./ui.js";
import { cartaoAnexo, montarMural } from "./mural.js";
import { abrirCartaoPessoa, arcano, botaoCompanhia, painelAtividade, pessoaHref, quando } from "./social.js";

const app = document.getElementById("app");
await requireSession();
document.getElementById("b-sair").addEventListener("click", () => sb.auth.signOut());

let me, dupla = null, sala = "grau", com = null, comInfo = null, destaque = null;
let canal = null, relogio = null, ultimo = null, novas = {}, mural = null;
const lista = el("ol", { class: "conversa-lista", "aria-live": "polite" });
const abas = el("div", { class: "abas conversa-abas", role: "group", "aria-label": "Salas" });
const area = el("div", { class: "conversa-area" });
const intro = el("p", { class: "secundario conversa-intro" });
const sino = el("button", { type: "button", class: "btn btn-linha btn-pequeno conversa-sino", "aria-expanded": "false" });
const painel = el("div", { class: "conversa-atividade", hidden: true });

function lerEndereco() {
  const h = location.hash;
  destaque = null; com = null;
  if (h === "#mural") sala = "mural";
  else if (h.startsWith("#post-")) { sala = "mural"; destaque = h.slice(6); }
  else if (h === "#dupla") sala = "dupla";
  else if (h === "#particular") sala = "par";
  else if (h.startsWith("#com-")) { sala = "par"; com = h.slice(5); }
  else sala = "grau";
  if (sala === "dupla" && !dupla) sala = "grau";
}

const hora = (iso) => {
  const d = new Date(iso);
  const hoje = new Date().toDateString() === d.toDateString();
  return hoje ? d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }) : formatDateTime(iso);
};

/** Nome digitado todo em maiúsculas vira "Julio Cesar Rossoni" (com "da", "de", "do", "e" em minúscula). */
const MINUSCULAS = new Set(["da", "de", "do", "das", "dos", "e"]);
function nomeExibido(nome) {
  if (!nome || nome !== nome.toLocaleUpperCase("pt-BR") || !/\p{L}{2}/u.test(nome)) return nome;
  return nome.toLocaleLowerCase("pt-BR").split(/(\s+)/)
    .map((p, i) => (i > 0 && MINUSCULAS.has(p) ? p : p.charAt(0).toLocaleUpperCase("pt-BR") + p.slice(1))).join("");
}

function linha(m) {
  m = { ...m, nome: nomeExibido(m.nome) };
  const quem = !m.minha && m.autor
    ? el("button", { type: "button", class: "link msg-nome", onclick: (e) => abrirCartaoPessoa(m.autor, e.currentTarget) }, m.nome)
    : el("strong", {}, m.minha ? "Você" : m.nome);
  const foto = !m.minha && (m.autor
    ? el("button", { type: "button", class: "msg-foto", "aria-label": `Perfil de ${m.nome}`, onclick: (e) => abrirCartaoPessoa(m.autor, e.currentTarget) },
      avatar({ name: m.nome, avatar_path: m.avatar_path }, "s"))
    : avatar({ name: m.nome, avatar_path: m.avatar_path }, "s"));
  return el("li", { class: `msg${m.minha ? " msg-minha" : ""}${m.nova ? " msg-nova" : ""}`, "data-id": m.id },
    foto,
    el("div", { class: "msg-bolha" },
      el("p", { class: "msg-cabeca" }, quem, " ", el("time", { datetime: m.criada_em }, hora(m.criada_em))),
      m.apagada ? el("p", { class: "msg-apagada" }, "Mensagem apagada.") : m.corpo && el("p", { class: "msg-corpo" }, m.corpo),
      !m.apagada && m.anexo && cartaoAnexo(m.anexo),
      m.pode_apagar && el("button", { type: "button", class: "link msg-apagar", onclick: () => apagar(m) }, "Apagar")));
}

async function carregar({ rolar = false } = {}) {
  if (sala === "mural" || (sala === "par" && !com)) return;
  const { data, error } = sala === "par"
    ? await sb.rpc("conversa_particular", { p_com: com })
    : await sb.rpc("conversa", sala === "dupla" ? { p_dupla: dupla.group_id } : {});
  if (error) return lista.replaceChildren(el("li", { class: "erro" }, authMessage(error)));
  if (sala === "par") {
    const antes = comInfo?.pode_escrever;
    comInfo = { ...data.com, pode_escrever: data.pode_escrever };
    if (antes !== comInfo.pode_escrever) desenharArea();
  }
  const msgs = data?.mensagens ?? [];
  const perto = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
  lista.replaceChildren(...(msgs.length ? msgs.map(linha) : [el("li", { class: "conversa-vazia secundario" },
    sala === "par" ? "Ainda não há mensagens entre vocês." : "Ainda não há mensagens. Comece a conversa do grau.")]));
  const novoUltimo = msgs.at(-1)?.id ?? null;
  if (rolar || perto || novoUltimo !== ultimo) lista.scrollTop = lista.scrollHeight;
  ultimo = novoUltimo;
  atualizarNovas();
}

async function apagar(m) {
  if (!confirm("Apagar esta mensagem?")) return;
  const { error } = await sb.rpc("apagar_mensagem", { p_id: m.id });
  if (error) return toast(authMessage(error), "erro");
  carregar();
}

function ouvir() {
  canal?.unsubscribe?.(); canal = null;
  clearInterval(relogio);
  if (sala === "mural") return;
  const filtro = sala === "par" ? `para=eq.${me.id}` : sala === "dupla" ? `dupla=eq.${dupla.group_id}` : `grau=eq.${me.grade_level}`;
  if (typeof sb.channel === "function") {
    canal = sb.channel(`conversa-${sala}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "mensagens", filter: filtro }, () => (sala === "par" && !com ? desenharArea() : carregar()))
      .subscribe();
  }
  // Rede de segurança: relê de tempos em tempos com a aba visível.
  relogio = setInterval(() => { if (document.visibilityState === "visible") (sala === "par" && !com ? atualizarNovas() : carregar()); }, 20000);
}

// ---------- Abas e contadores ----------

const contador = (n) => n ? el("span", { class: "nav-novas aba-novas", "aria-label": n === 1 ? "1 nova" : `${n} novas` }, n > 99 ? "99+" : String(n)) : null;

function desenharAbas() {
  const botao = (id, texto, n, extra = {}) => el("button", { type: "button", "aria-pressed": String(sala === id), onclick: () => trocar(id), ...extra }, texto, contador(n));
  abas.replaceChildren(
    botao("mural", "Mural"),
    botao("grau", gradeLabel(me.grade_level), sala === "grau" ? 0 : novas.grau),
    botao("par", "Particular", (novas.particular ?? 0) + (novas.pedidos ?? 0)),
    ...(dupla ? [botao("dupla", "Antiga dupla", sala === "dupla" ? 0 : novas.dupla)] : []));
  const nAvisos = novas.avisos ?? 0;
  sino.replaceChildren(...filhos(icon("pendente", "16"), "Atividade", contador(nAvisos)));
  sino.setAttribute("aria-label", nAvisos ? `Atividade, ${nAvisos} ${nAvisos === 1 ? "nova" : "novas"}` : "Atividade");
}

async function atualizarNovas() {
  novas = (await mostrarNovas()) ?? novas;
  desenharAbas();
}

function trocar(id) {
  if (id === sala && !(id === "par" && com)) return;
  history.pushState(null, "", `#${id === "par" ? "particular" : id}`);
  aoMudarEndereco();
}

function aoMudarEndereco() {
  lerEndereco();
  ultimo = null;
  lista.replaceChildren();
  comInfo = null;
  desenharAbas();
  desenharArea();
  carregar({ rolar: true });
  ouvir();
}

const INTRO = {
  mural: "Publicações de todos os membros, ou só dos seus companheiros. Curta, comente e leve para a conversa.",
  grau: "A sala do grau reúne todos do seu grau. O que é dito aqui fica aqui.",
  dupla: "As duplas viraram a reunião de quinta. O que vocês escreveram continua aqui, só para ler.",
  par: "Conversas a dois, entre companheiros de caminho. Adicione pessoas pelo nome delas na sala do grau, no mural ou na busca abaixo.",
};

// ---------- Particular: a lista de conversas, os pedidos e a busca ----------

async function listaParticular() {
  const box = el("div", { class: "particular" });
  const [pt, cp] = await Promise.all([sb.rpc("particulares"), sb.rpc("companheiros_lista")]);
  const recebidos = cp.data?.recebidos ?? [];
  const conversas = pt.data ?? [];

  const busca = el("input", { type: "search", placeholder: "Buscar pessoas pelo nome", "aria-label": "Buscar pessoas pelo nome", autocomplete: "off" });
  const resultados = el("ul", { class: "pessoas-lista", "aria-live": "polite" });
  let espera = null;
  busca.addEventListener("input", () => {
    clearTimeout(espera);
    const q = busca.value.trim();
    if (q.length < 2) return resultados.replaceChildren();
    espera = setTimeout(async () => {
      const { data, error } = await sb.rpc("pessoas_buscar", { p_q: q });
      if (error) return resultados.replaceChildren(el("li", { class: "erro" }, authMessage(error)));
      resultados.replaceChildren(...((data ?? []).length ? data.map((p) => el("li", { class: "pessoa-linha" },
        el("a", { href: pessoaHref(p.id), class: "pessoa-linha-nome" }, avatar(p, "s"),
          el("span", {}, el("strong", {}, p.nome), el("span", { class: "ajuda" }, ` · ${gradeLabel(p.grau)}`))),
        botaoCompanhia(p, () => atualizarNovas())))
        : [el("li", { class: "ajuda" }, "Ninguém encontrado com esse nome.")]));
    }, 300);
  });

  const responder = async (p, aceitar, li) => {
    const { error } = await sb.rpc("companheiro_responder", { p_de: p.id, p_aceitar: aceitar });
    if (error) return toast(authMessage(error), "erro");
    toast(aceitar ? `Agora você e ${p.nome} são companheiros.` : "Pedido recusado.");
    li.remove();
    atualizarNovas();
    if (aceitar) desenharArea();
  };

  box.append(...filhos(
    recebidos.length > 0 && el("section", { class: "particular-pedidos", "aria-labelledby": "t-pedidos" },
      el("h2", { id: "t-pedidos", class: "rotulo" }, recebidos.length === 1 ? "1 pedido de companhia" : `${recebidos.length} pedidos de companhia`),
      el("ul", { class: "pessoas-lista" }, recebidos.map((p) => {
        const li = el("li", { class: "pessoa-linha" },
          el("a", { href: pessoaHref(p.id), class: "pessoa-linha-nome" }, avatar(p, "s"),
            el("span", {}, el("strong", {}, p.nome), el("span", { class: "ajuda" }, ` · ${gradeLabel(p.grau)} · ${quando(p.desde)}`))));
        li.append(el("div", { class: "item-acoes" },
          el("button", { type: "button", class: "btn btn-pequeno", onclick: () => responder(p, true, li) }, "Aceitar"),
          el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => responder(p, false, li) }, "Recusar")));
        return li;
      }))),
    el("section", { "aria-labelledby": "t-conversas" },
      el("h2", { id: "t-conversas", class: "rotulo" }, "Conversas"),
      conversas.length ? el("ul", { class: "particular-lista" }, conversas.map((c) => el("li", {},
        el("a", { href: `#com-${c.id}`, class: `particular-item${c.novas ? " nova" : ""}` },
          avatar(c, "m"),
          el("span", { class: "particular-meio" }, el("strong", {}, c.nome),
            el("span", { class: "ajuda" }, c.ultima ? c.ultima.slice(0, 80) : c.companheiro ? "Diga olá." : "")),
          el("span", { class: "particular-fim ajuda" }, c.ultima_em ? quando(c.ultima_em) : "", contador(Number(c.novas)))))))
        : el("p", { class: "ajuda" }, "Você ainda não tem companheiros. Busque alguém pelo nome ou toque no nome de uma pessoa na sala do grau.")),
    el("section", { class: "particular-busca", "aria-labelledby": "t-busca" },
      el("h2", { id: "t-busca", class: "rotulo" }, "Encontrar pessoas"), busca, resultados)));
  return box;
}

// ---------- Compartilhar: ofício, insígnias, leituras, cadernos, Magia na Prática ----------
// O banco monta o cartão a partir de {tipo, ref} e confere que é seu (ou do seu grau).

let anexo = null; // { tipo, ref, titulo }
const chip = el("div", { class: "conversa-chip", hidden: true });
const menu = el("div", { class: "compartilhar", hidden: true, role: "dialog", "aria-label": "Compartilhar na conversa" });
const ICONE = { oficio: "sol", insignia: "oitava", leitura: "ler", caderno: "texto", magia: "oitava", tarot: "oitava", post: "abrir" };

function anexar(a) {
  anexo = a;
  chip.hidden = !a;
  chip.replaceChildren(...(a ? [icon(ICONE[a.tipo] ?? "abrir", "16"), el("span", {}, a.titulo),
    el("button", { type: "button", class: "link", "aria-label": "Tirar o anexo", onclick: () => anexar(null) }, "×")] : []));
  menu.hidden = true;
  document.getElementById("c-texto")?.focus();
}

async function abrirMenu() {
  if (!menu.hidden) { menu.hidden = true; return; }
  menu.hidden = false;
  menu.replaceChildren(el("p", { class: "ajuda" }, "Carregando…"));
  const [of, bd, gc, mg] = await Promise.all([
    sb.rpc("today_office"), sb.from("badges").select("code, grade_level, earned_at").order("earned_at", { ascending: false }),
    sb.rpc("grade_content", { p_level: me.grade_level }), sb.rpc("magia_lista")]);
  const grupos = [];
  const opcao = (a, det) => el("li", {}, el("button", { type: "button", class: "compartilhar-opcao", onclick: () => anexar(a) },
    icon(ICONE[a.tipo], "16"), el("span", {}, a.titulo, det && el("span", { class: "ajuda" }, ` · ${det}`))));
  if (of.data?.completed_at) grupos.push(["Prática", [opcao({ tipo: "oficio", ref: of.data.date ?? todayBR(), titulo: "Ofício de hoje, completo" })]]);
  const vistas = new Set();
  const ins = (bd.data ?? []).filter((b) => !vistas.has(b.code) && vistas.add(b.code));
  if (ins.length) grupos.push(["Insígnias", ins.map((b) => opcao({ tipo: "insignia", ref: b.code, titulo: nomeInsignia(b.code) }, formatDate(b.earned_at)))]);
  const leit = (gc.data?.readings ?? []).filter((r) => r.locked !== "subgrau");
  if (leit.length) grupos.push(["Leituras do grau", leit.map((r) => opcao({ tipo: "leitura", ref: r.id, titulo: `${r.author} · ${r.title}` }, r.excerpt))]);
  const cad = (gc.data?.texts ?? []).filter((t) => !t.locked);
  if (cad.length) grupos.push(["Cadernos", cad.map((t) => opcao({ tipo: "caderno", ref: t.id, titulo: [t.code, t.title].filter(Boolean).join(" · ") }))]);
  const mag = mg.data?.itens ?? [];
  if (mag.length) grupos.push(["Magia na Prática", mag.map((m) => opcao({ tipo: "magia", ref: m.id, titulo: m.title }))]);
  menu.replaceChildren(
    el("div", { class: "compartilhar-topo" }, el("p", { class: "rotulo" }, "Compartilhar"),
      el("button", { type: "button", class: "link", onclick: () => { menu.hidden = true; } }, "Fechar")),
    ...(grupos.length ? grupos.map(([t, itens]) => el("div", {}, el("p", { class: "compartilhar-grupo" }, t), el("ul", {}, ...itens)))
      : [el("p", { class: "ajuda" }, "Nada para compartilhar ainda. Complete o ofício do dia ou ganhe uma insígnia.")]));
}

function formulario() {
  const texto = el("textarea", { id: "c-texto", rows: "1", maxlength: "2000", placeholder: "Mensagem", "aria-label": "Mensagem" });
  const enviar = el("button", { type: "submit", class: "btn" }, "Enviar");
  const mais = el("button", { type: "button", class: "btn btn-linha conversa-mais", "aria-label": "Compartilhar do portal", title: "Compartilhar do portal", onclick: abrirMenu }, "+");
  const form = el("form", { class: "conversa-form", onsubmit: async (e) => {
    e.preventDefault();
    const corpo = texto.value.trim();
    if (!corpo && !anexo) return;
    enviar.disabled = true;
    const p_anexo = anexo ? { tipo: anexo.tipo, ref: String(anexo.ref) } : undefined;
    const { error } = sala === "par"
      ? await sb.rpc("enviar_particular", { p_com: com, p_corpo: corpo, ...(p_anexo ? { p_anexo } : {}) })
      : await sb.rpc("enviar_mensagem", { p_corpo: corpo, ...(p_anexo ? { p_anexo } : {}) });
    enviar.disabled = false;
    if (error) return toast(authMessage(error), "erro");
    texto.value = "";
    anexar(null);
    await carregar({ rolar: true });
    texto.focus();
  } }, menu, chip, el("div", { class: "conversa-linha" }, mais, texto, enviar));
  // Enter envia; Shift+Enter quebra a linha.
  texto.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  return form;
}

async function desenharArea() {
  intro.textContent = INTRO[sala];
  if (sala === "mural") {
    if (!mural) {
      const pub = new URLSearchParams(location.search).get("publicar");
      let anexoInicial = null;
      if (pub?.startsWith("tarot:")) {
        const n = Number(pub.slice(6));
        const { data } = await sb.rpc("tarot_lista");
        const a = data?.aulas?.find((x) => x.numero === n);
        if (a) anexoInicial = { tipo: "tarot", ref: n, titulo: `${a.nome} · Arcano ${arcano(n)}` };
      }
      mural = montarMural({ me, anexoInicial, destaque });
    } else if (destaque) mural.destacar(destaque);
    return area.replaceChildren(mural.raiz);
  }
  if (sala === "par" && !com) {
    area.replaceChildren(el("p", { class: "ajuda" }, "Carregando…"));
    const conteudo = await listaParticular();
    if (sala === "par" && !com) area.replaceChildren(conteudo);
    return;
  }
  if (sala === "par") {
    const topo = el("div", { class: "particular-topo" },
      el("a", { href: "#particular", class: "link" }, "← Conversas"),
      comInfo && el("a", { href: pessoaHref(com), class: "pessoa-linha-nome" }, avatar(comInfo, "s"), el("strong", {}, comInfo.nome)));
    const aviso = comInfo && !comInfo.pode_escrever && el("p", { class: "ajuda particular-aviso" },
      "Só companheiros conversam a dois. ", el("a", { class: "link link-ouro", href: pessoaHref(com) }, "Ver o perfil"));
    return area.replaceChildren(topo, lista, aviso || formulario());
  }
  if (sala === "dupla") {
    return area.replaceChildren(lista, el("div", { class: "conversa-encerrada" },
      el("p", { class: "ajuda" }, "Para seguir a conversa, continue em Particular:"),
      el("div", { class: "item-acoes" }, dupla.membros.map((m) => el("button", { type: "button", class: "btn btn-linha btn-pequeno",
        onclick: (e) => abrirCartaoPessoa(m.id, e.currentTarget) }, avatar(m, "s"), m.nickname || m.name)))));
  }
  area.replaceChildren(lista, formulario());
}

// A lista vai do seu topo até logo acima da caixa de escrever, que fica presa embaixo (no celular,
// acima da barra de navegação). Medida, não estimada: o topo muda com as abas, o painel de atividade
// e a barra do navegador do celular, e uma altura fixa deixava a última mensagem atrás da caixa.
function ajustarLista() {
  if (!lista.isConnected) return;
  const form = area.querySelector(".conversa-form, .conversa-encerrada");
  const alto = window.visualViewport?.height ?? innerHeight;
  const topo = lista.getBoundingClientRect().top + scrollY;
  const embaixo = form ? form.offsetHeight + (parseFloat(getComputedStyle(form).bottom) || 0) : 0;
  const altura = `${Math.max(192, Math.floor(alto - topo - embaixo - 8))}px`;
  if (lista.style.height === altura) return;
  const noFim = lista.scrollHeight - lista.scrollTop - lista.clientHeight < 80;
  lista.style.height = altura;
  if (noFim) lista.scrollTop = lista.scrollHeight;
}

function render() {
  sino.addEventListener("click", async () => {
    const abrir = painel.hidden;
    painel.hidden = !abrir;
    sino.setAttribute("aria-expanded", String(abrir));
    if (abrir) painel.replaceChildren(await painelAtividade(() => atualizarNovas()));
  });
  const topo = el("div", { class: "conversa-topo" }, el("div", {}, el("h1", {}, "Conversa"), intro), sino);
  app.replaceChildren(el("div", { class: "conversa" }, topo, painel, abas, area));
  const medir = () => requestAnimationFrame(ajustarLista);
  if ("ResizeObserver" in window) { const ro = new ResizeObserver(medir); for (const x of [topo, painel, abas, area]) ro.observe(x); }
  addEventListener("resize", medir);
  window.visualViewport?.addEventListener("resize", medir);
}

/** Abre a conversa já com um anexo: ?anexo=oficio, ?anexo=insignia:coroa_lua ou ?anexo=tarot:5. */
function anexoDaUrl() {
  const a = new URLSearchParams(location.search).get("anexo");
  if (!a) return;
  const [tipo, ref] = a.split(":");
  if (tipo === "oficio") anexar({ tipo, ref: todayBR(), titulo: "Ofício de hoje, completo" });
  else if (tipo === "insignia" && ref) anexar({ tipo, ref, titulo: nomeInsignia(ref) });
  else if (tipo === "tarot" && /^\d{1,2}$/.test(ref ?? "")) anexar({ tipo, ref, titulo: `Lâmina ${arcano(Number(ref))} do tarô` });
}

try {
  const [p, r] = await Promise.all([sb.rpc("my_profile"), sb.rpc("my_relationships")]);
  if (p.error) throw p.error;
  me = p.data;
  dupla = r.data?.antiga_dupla ?? null;
  lerEndereco();
  setGradeAccent(me.grade_level);
  ajustarNavegacao(me);
  render();
  desenharAbas();
  await desenharArea();
  anexoDaUrl();
  await carregar({ rolar: true });
  ouvir();
  atualizarNovas();
  addEventListener("hashchange", aoMudarEndereco);
  apresentarParte("conversa", me);
} catch (err) {
  app.replaceChildren(vazio({ nivel: 1, texto: authMessage(err), acao: { href: "portal.html", label: "Voltar ao portal" } }));
} finally {
  app.removeAttribute("aria-busy");
}
