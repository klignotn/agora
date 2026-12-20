// Landing do ritual coletivo de Ano-Novo (ritual.html). Sem módulos: CONFIG no topo, depois a página.
// Inscrição pela Edge Function checkout ({ tipo: "ritual" }), cobrança avulsa no Asaas.
/* ════════════════════════════════════════════════════════════════════════════
   CONFIG — tudo o que muda está aqui. Datas sempre com o fuso de Brasília (-03:00).
   Regra da página: todo número mostrado sai daqui (ou do endpoint de vagas). Nada é inventado:
   um bloco cujo dado está vazio (null / []) simplesmente não aparece.
   ════════════════════════════════════════════════════════════════════════════ */
const CONFIG = {
  produto: "Ritual de Ano-Novo com Clauneck",
  ritual: {
    // Quando o ritual começa, ao vivo. CONFIRME o horário.
    inicio: "2026-12-31T23:00:00-03:00",
    onde: "transmissão ao vivo; o link chega no seu e-mail no dia 31",
  },

  // PRAZO REAL: quando a inscrição fecha (os nomes precisam estar escritos antes do ritual).
  fimOferta: "2026-12-31T18:00:00-03:00",

  // Preço de hoje. `precoCheio`: o preço de referência real (ex.: o que será cobrado depois / na próxima edição).
  // null = não mostra preço riscado nem selo de desconto.
  preco: 35,
  precoCheio: null,

  // Lotes com virada em data real. Cada um vale até `ate`. Com 2 lotes ou mais aparece o bloco
  // "Lote 1 — até ..., depois sobe para R$ ...". Com um só, o bloco some e vale `preco`.
  // Ex.: [{ nome: "Lote 1", preco: 35, ate: "2026-12-20T23:59:59-03:00" },
  //       { nome: "Lote 2", preco: 47, ate: "2026-12-31T18:00:00-03:00" }]
  lotes: [],

  // VAGAS: ilimitadas (total: null), então não há barra de vagas. Com `endpoint` ligado ao backend,
  // a página mostra o número real de nomes já inscritos ("Já são N nomes inscritos").
  // Se um dia houver limite real, ponha o total aqui e a barra volta. total: null esconde a barra. `vendidas` você atualiza à mão, ou deixe `endpoint`
  // apontar para um GET que devolva { total, vendidas } (veja backend/LEIA-ME.md). O endpoint, se responder, manda.
  vagas: {
    total: null,
    vendidas: 0,
    endpoint: "https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1/checkout?ritual=clauneck-2027",
  },

  // Bônus. `expira` opcional: o bônus ganha contador próprio e some quando expira.
  // Ex.: { titulo: "Oração de Clauneck em PDF", texto: "...", valor: 27, expira: "2026-12-24T23:59:59-03:00" }
  bonus: [],

  // O que a pessoa leva (tabela de valor). `valor` opcional: a soma só aparece se todos tiverem valor.
  entregaveis: [
    { item: "Seu nome inscrito no ritual coletivo de Clauneck", valor: null },
    { item: "Acesso à transmissão ao vivo na virada do ano", valor: null },
    { item: "A sua parte na luta contra o assédio", valor: null },
  ],

  // CAUSA: `parteDoada` do total pago vai para instituições de defesa das mulheres; o resto, para a
  // iniciativa do dossiê. O contador mostra só a parte doada; a divisão está escrita no rodapé (#divisao) e nas
  // perguntas de ritual.html: mudou aqui, mude lá.
  // Quando as instituições estiverem confirmadas, ponha os nomes aqui: eles aparecem nas perguntas.
  // Só nomes que já aceitaram receber. Ex.: ["Nome da instituição A", "Nome da instituição B"]
  causa: { parteDoada: 0.5, instituicoes: [] },

  // Contribuição opcional além do preço (o máximo também está em supabase/functions/checkout/ritual.ts).
  extraMax: 5000,

  garantiaDias: 7,

  // Prova social real: os relatos de membros sobre os rituais da Ágora, os mesmos da página inicial
  // de novaagora.org (nomes trocados lá também). Não são sobre o ritual de Clauneck, que ainda não aconteceu.
  depoimentos: [
    { texto: "Fiquei incrivelmente mais calma após o ritual.", nome: "Marina" },
    { texto: "Dormi 8 horas seguidas, algo que não acontecia há muito tempo.", nome: "Lívia" },
    { texto: "Fui me sentindo cada vez mais segura, forte, com a autoestima se elevando.", nome: "Beatriz" },
    { texto: "Senti a conexão com outras pessoas, como se ouvisse muitas vozes ao mesmo tempo.", nome: "Henrique" },
  ],
  numeros: [],              // { valor: "12 mil", rotulo: "seguidores no Instagram" }
  mostrarEspacos: false,

  // CHECKOUT ASAAS
  //  modo "funcao": o mesmo caminho da Ágora — POST na Edge Function `checkout` com { tipo: "ritual" },
  //                 que cria a cobrança avulsa no Asaas e devolve a fatura (exige o backend de backend/).
  //  modo "link":   um Link de Pagamento criado no painel do Asaas (sem backend; os nomes saem do painel).
  checkout: {
    modo: "funcao",
    functionsUrl: "https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1",
    ritualSlug: "clauneck-2027",
    link: "", // modo "link": https://www.asaas.com/c/xxxxxxxx
  },

  // Para onde vai quem chega depois do prazo ou sem vagas (WhatsApp, formulário...).
  listaEspera: "https://wa.me/5531998750008?text=Quero%20entrar%20na%20lista%20de%20espera%20do%20pr%C3%B3ximo%20ritual",

  vendedor: {
    nome: "Iuri Piragibe Comunicação e Audiovisual Ltda.",
    cnpj: "68.595.950/0001-40",
    email: "iuri@piragibe.com.br",
    telefone: "(31) 99875-0008",
    termos: "https://novaagora.org/termos.html",
    privacidade: "https://novaagora.org/privacidade.html",
  },
};

(() => {
"use strict";
const C = CONFIG;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const brl = (v) => Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const ms = (iso) => new Date(iso).getTime();
const TZ = { timeZone: "America/Sao_Paulo" };
const dataHora = (iso) => new Date(iso).toLocaleString("pt-BR", { ...TZ, day: "2-digit", month: "long", hour: "2-digit", minute: "2-digit" }).replace(",", " às");
const dataLonga = (iso) => new Date(iso).toLocaleString("pt-BR", { ...TZ, weekday: "long", day: "numeric", month: "long" });
const hora = (iso) => new Date(iso).toLocaleTimeString("pt-BR", { ...TZ, hour: "2-digit", minute: "2-digit" });

/* Eventos para Meta Pixel / GA4, se estiverem instalados. */
function track(evento, dados = {}) {
  const valor = { value: precoAtual(), currency: "BRL", content_name: C.produto, ...dados };
  const meta = { view: "ViewContent", checkout: "InitiateCheckout", lead: "Lead" }[evento];
  const ga = { view: "view_item", checkout: "begin_checkout", lead: "generate_lead" }[evento];
  try { if (window.fbq && meta) window.fbq("track", meta, valor); } catch (_) { /* nada */ }
  try { if (window.gtag && ga) window.gtag("event", ga, valor); } catch (_) { /* nada */ }
}

/* ── Estado ─────────────────────────────────────────────────────────────── */
let vagas = { total: C.vagas.total, vendidas: C.vagas.vendidas };
const lotes = (C.lotes || []).slice().sort((a, b) => ms(a.ate) - ms(b.ate));
const loteAtual = (agora) => lotes.find((l) => ms(l.ate) > agora) || null;
function precoAtual(agora = Date.now()) { const l = loteAtual(agora); return l ? l.preco : C.preco; }
const encerrada = (agora = Date.now()) => agora >= ms(C.fimOferta);
const restam = () => (vagas.total == null ? null : Math.max(0, vagas.total - vagas.vendidas));
const esgotado = () => restam() === 0;
const fechado = () => encerrada() || esgotado();

/* ── Contadores (sempre até datas fixas: não reiniciam por visitante nem ao recarregar) ── */
function partes(alvoMs) {
  const d = Math.max(0, alvoMs - Date.now());
  return { d: Math.floor(d / 864e5), h: Math.floor(d / 36e5) % 24, m: Math.floor(d / 6e4) % 60, s: Math.floor(d / 1e3) % 60, zero: d === 0 };
}
const p2 = (n) => String(n).padStart(2, "0");
function textoContador(alvoMs) {
  const p = partes(alvoMs);
  return (p.d ? `${p.d}d ` : "") + `${p2(p.h)}h ${p2(p.m)}m ${p2(p.s)}s`;
}
function alvoDe(el) {
  const a = el.dataset.contador;
  if (a === "oferta") return ms(C.fimOferta);
  if (a === "lote") { const l = loteAtual(Date.now()); return l ? ms(l.ate) : ms(C.fimOferta); }
  if (a.startsWith("bonus:")) return ms(C.bonus[Number(a.slice(6))].expira);
  return Date.now();
}
function montarCaixas(el) {
  el.innerHTML = "";
  for (const [k, r] of [["d", "dias"], ["h", "horas"], ["m", "min"], ["s", "seg"]]) {
    const div = document.createElement("div");
    const b = document.createElement("b"); b.dataset.p = k; b.textContent = "00";
    const sp = document.createElement("span"); sp.textContent = r;
    div.append(b, sp); el.append(div);
  }
}
function pintarContadores() {
  for (const el of $$("[data-contador]")) {
    const alvo = alvoDe(el);
    if (el.dataset.formato === "caixas") {
      if (!el.firstChild) montarCaixas(el);
      const p = partes(alvo);
      for (const b of el.querySelectorAll("b")) b.textContent = p2(p[b.dataset.p]);
    } else {
      el.textContent = textoContador(alvo);
    }
  }
}

/* ── Preços, lote, vagas, CTAs ─────────────────────────────────────────── */
function pintarPrecos() {
  const agora = Date.now();
  const preco = precoAtual(agora);
  $$("[data-preco]").forEach((e) => (e.textContent = brl(preco)));
  const cheio = C.precoCheio && C.precoCheio > preco ? C.precoCheio : null;
  $$("[data-preco-cheio]").forEach((e) => { e.hidden = !cheio; if (cheio) e.textContent = `de ${brl(cheio)}`; });
  $$("[data-desconto]").forEach((e) => { e.hidden = !cheio; if (cheio) e.textContent = `-${Math.round((1 - preco / cheio) * 100)}%`; });

  const bloco = $("[data-bloco-lote]");
  const l = loteAtual(agora);
  const temLote = lotes.length > 1 && l && !fechado();
  bloco.hidden = !temLote;
  if (temLote) {
    $("[data-lote-nome]").textContent = l.nome;
    $("[data-lote-preco]").textContent = brl(l.preco);
    $("[data-lote-ate]").textContent = dataHora(l.ate);
    const prox = lotes[lotes.indexOf(l) + 1];
    const depois = prox ? prox.preco : C.precoCheio;
    $("[data-lote-proximo]").innerHTML = "";
    if (depois && depois > l.preco) {
      $("[data-lote-proximo]").append("Depois sobe para ", Object.assign(document.createElement("b"), { textContent: brl(depois) }), prox ? ` (${prox.nome})` : "", ".");
    } else if (!prox) {
      $("[data-lote-proximo]").textContent = "É o último lote: depois disso, as inscrições fecham.";
    }
  }
}

function pintarVagas() {
  const box = $("[data-vagas]");
  const r = restam();
  box.hidden = r == null;
  // Sem limite de vagas: mostra só a contagem real de inscritos, quando vem do backend.
  const ins = $("[data-inscritos]");
  ins.hidden = !(r == null && vagas.real && vagas.vendidas > 0);
  if (!ins.hidden) ins.textContent = `Já são ${vagas.vendidas} ${vagas.vendidas === 1 ? "nome inscrito" : "nomes inscritos"} para a virada.`;
  const pv = $("[data-popup-vagas]");
  pv.hidden = r == null || r === 0;
  if (r == null) return;
  const pct = vagas.total ? Math.min(100, (vagas.vendidas / vagas.total) * 100) : 100;
  const ultimas = r > 0 && r / vagas.total < 0.2;
  box.classList.toggle("ultimas", ultimas || r === 0);
  $("[data-vagas-vendidas]").textContent = vagas.vendidas;
  $("[data-vagas-total]").textContent = vagas.total;
  $("[data-vagas-restam]").textContent = r === 0 ? "Vagas esgotadas" : ultimas ? `Últimas vagas: ${r}` : `Restam apenas ${r} vagas`;
  const trilho = box.querySelector(".trilho");
  trilho.setAttribute("aria-valuemax", vagas.total); trilho.setAttribute("aria-valuenow", vagas.vendidas);
  trilho.querySelector("i").style.width = pct + "%";
  pv.textContent = ultimas ? `Últimas vagas: restam ${r}.` : `Restam ${r} de ${vagas.total} vagas.`;
}

/* Valor para a doação: a parte doada do que já foi pago (o estorno tira da conta). Só aparece com o total
   que vem do backend (`arrecadado`, somado das inscrições pagas). */
function pintarArrecadado() {
  const soma = vagas.real && Number.isFinite(vagas.arrecadado) ? Math.round(vagas.arrecadado * C.causa.parteDoada * 100) / 100 : null;
  $$("[data-arrecadado]").forEach((e) => { const t = brl(soma ?? 0); if (e.textContent !== t) e.textContent = t; });
  $$("[data-arrecadado-linha],[data-arrecadado-centro],[data-arrecadado-nota]").forEach((e) => (e.hidden = soma == null));
  if (soma != null) {
    const n = vagas.vendidas;
    $("[data-arrecadado-nota]").textContent = n ? `${n} ${n === 1 ? "inscrição paga" : "inscrições pagas"}.` : "A primeira inscrição abre a soma.";
  }
}

function pintarCtaBlocos() {
  for (const b of $$("[data-cta-bloco]")) {
    if (!b.firstChild) {
      b.innerHTML = '<div class="p"><s data-preco-cheio hidden></s><span data-preco></span></div>' +
        '<p class="t" data-mostra="aberta">Inscrições encerram em <b data-contador="oferta" data-formato="texto"></b></p>' +
        '<p class="t" data-mostra="encerrada" hidden>Inscrições encerradas.</p>' +
        '<a class="cta grande" href="#inscricao" data-cta>Colocar meu nome no ritual <span class="seta" aria-hidden="true">→</span></a>' +
        '<p class="t" style="margin:.8rem 0 0;font-size:.8rem" data-vagas-curto hidden></p>';
    }
    const vc = b.querySelector("[data-vagas-curto]");
    const r = restam();
    vc.hidden = r == null || r === 0;
    if (r != null) vc.textContent = r / vagas.total < 0.2 ? `Últimas vagas: restam ${r}` : `Restam ${r} de ${vagas.total} vagas`;
  }
}

function pintarEstado() {
  const f = fechado();
  const agora = Date.now();
  document.body.classList.toggle("fechada", f);
  document.body.classList.toggle("urgente", !f && ms(C.fimOferta) - agora <= 864e5);
  // Esgotado conta como encerrado: some o contador e entra o aviso.
  $$("[data-mostra='aberta']").forEach((e) => (e.hidden = f));
  $$("[data-mostra='encerrada']").forEach((e) => (e.hidden = !f));
  for (const a of $$("[data-cta]")) {
    if (!a.dataset.original) a.dataset.original = a.innerHTML;
    a.classList.toggle("espera", f);
    if (f) { a.textContent = "Entrar na lista de espera"; a.href = C.listaEspera; a.dataset.fechado = "1"; }
    else if (a.dataset.fechado) { a.innerHTML = a.dataset.original; a.href = "#inscricao"; delete a.dataset.fechado; }
  }
}

/* ── Conteúdo vindo do CONFIG ──────────────────────────────────────────── */
function textosFixos() {
  const set = (k, v) => $$(`[data-texto='${k}']`).forEach((e) => (e.textContent = v));
  set("ritual-quando", `Ao vivo · ${dataLonga(C.ritual.inicio)}, ${hora(C.ritual.inicio)}`);
  set("ritual-data", `Na noite de ${dataLonga(C.ritual.inicio)}, às ${hora(C.ritual.inicio)} (horário de Brasília)`);
  set("ritual-onde", C.ritual.onde);
  set("fim-oferta", `Inscrições até ${dataHora(C.fimOferta)} (Brasília)`);
  set("garantia-dias", String(C.garantiaDias));
  set("garantia-dias-txt", `${C.garantiaDias} dias`);
  set("garantia-curta", `${C.garantiaDias} dias de garantia`);
  const v = C.vendedor;
  set("vendedor", `${v.nome} · CNPJ ${v.cnpj} · ${v.email} · ${v.telefone}`);
  $$("[data-link='termos']").forEach((a) => (a.href = v.termos));
  $$("[data-link='privacidade']").forEach((a) => (a.href = v.privacidade));
  $$("[data-link='email'],[data-texto='email']").forEach((a) => { a.href = `mailto:${v.email}`; });
  $("[data-texto='email']").textContent = v.email;
  const inst = C.causa.instituicoes;
  if (inst.length) { const e = $("[data-instituicoes]"); e.textContent = ` São elas: ${inst.join(", ")}.`; e.hidden = false; }
}

function bonus() {
  const ativos = C.bonus.map((b, i) => ({ ...b, i })).filter((b) => !b.expira || ms(b.expira) > Date.now());
  const sec = $("[data-bloco-bonus]");
  sec.hidden = ativos.length === 0 || fechado();
  const lista = $("[data-lista-bonus]");
  const chave = ativos.map((b) => b.i).join(",");
  if (lista.dataset.chave === chave) return;
  lista.dataset.chave = chave; lista.innerHTML = "";
  for (const b of ativos) {
    const card = document.createElement("div"); card.className = "card";
    if (b.expira) {
      const et = document.createElement("span"); et.className = "etiqueta";
      const c = document.createElement("span"); c.dataset.contador = `bonus:${b.i}`; c.dataset.formato = "texto";
      et.append("Expira em ", c); card.append(et);
    }
    const h = document.createElement("h3"); h.textContent = b.titulo;
    const p = document.createElement("p"); p.textContent = b.texto || "";
    card.append(h, p);
    if (b.valor) { const v = document.createElement("p"); v.className = "valor"; v.textContent = `Vale ${brl(b.valor)} · grátis na inscrição`; card.append(v); }
    lista.append(card);
  }
}

function prova() {
  const nums = $("[data-lista-numeros]");
  for (const n of C.numeros) {
    const d = document.createElement("div");
    const b = document.createElement("b"); b.textContent = n.valor;
    const s = document.createElement("span"); s.textContent = n.rotulo;
    d.append(b, s); nums.append(d);
  }
  const lista = $("[data-lista-depoimentos]");
  const itens = C.depoimentos.length ? C.depoimentos
    : C.mostrarEspacos ? [1, 2, 3].map(() => ({ texto: "[DEPOIMENTO REAL] Cole aqui o depoimento de quem participou de um ritual ou estuda com vocês.", nome: "[Nome]", cidade: "[Cidade]", espaco: true })) : [];
  if (!itens.length && !C.numeros.length) { $("[data-bloco-prova]").hidden = true; return; }
  for (const t of itens) {
    const card = document.createElement("figure"); card.className = "depo" + (t.espaco ? " espaco" : "");
    const q = document.createElement("blockquote"); q.textContent = `“${t.texto}”`;
    const f = document.createElement("footer");
    if (t.foto) { const im = document.createElement("img"); im.src = t.foto; im.alt = ""; im.loading = "lazy"; f.append(im); }
    f.append(`${t.nome}${t.cidade ? ", " + t.cidade : ""}`);
    card.append(q, f); lista.append(card);
  }
}

function tabela() {
  const corpo = $("[data-tabela-itens]"), pe = $("[data-tabela-total]");
  const itens = [...C.entregaveis, ...C.bonus.filter((b) => !b.expira || ms(b.expira) > Date.now()).map((b) => ({ item: `Bônus: ${b.titulo}`, valor: b.valor ?? null }))];
  corpo.innerHTML = ""; pe.innerHTML = "";
  for (const it of itens) {
    const tr = document.createElement("tr");
    const a = document.createElement("td"); a.textContent = it.item;
    const b = document.createElement("td"); b.textContent = it.valor ? brl(it.valor) : "incluído";
    tr.append(a, b); corpo.append(tr);
  }
  const todos = itens.every((i) => i.valor);
  if (todos) {
    const soma = itens.reduce((s, i) => s + i.valor, 0);
    const tr = document.createElement("tr"); tr.className = "soma";
    tr.innerHTML = "<td>Valor somado</td><td></td>"; tr.lastChild.textContent = brl(soma); pe.append(tr);
  }
  const tr = document.createElement("tr"); tr.className = "hoje";
  tr.innerHTML = "<td>Hoje</td><td data-preco></td>"; pe.append(tr);
}

/* ── Vagas por endpoint ────────────────────────────────────────────────── */
async function lerVagas() {
  if (!C.vagas.endpoint) return;
  try {
    const r = await fetch(C.vagas.endpoint, { cache: "no-store" });
    if (!r.ok) return;
    const d = await r.json();
    if (Number.isFinite(d.vendidas) && (d.total == null || Number.isFinite(d.total))) { vagas = { total: d.total ?? null, vendidas: d.vendidas, arrecadado: d.arrecadado, real: true }; tudo(); }
  } catch (_) { /* fica com o valor do CONFIG */ }
}

/* ── Checkout ──────────────────────────────────────────────────────────── */
const dlgCheckout = $("#checkout");
function abrirCheckout(e) {
  if (fechado()) { track("lead"); return; } // o link já aponta para a lista de espera
  e.preventDefault();
  if (popup.open) popup.close();
  track("checkout");
  if (C.checkout.modo === "link") {
    if (!/^https:\/\/([a-z0-9-]+\.)*asaas\.com\//i.test(C.checkout.link)) { alert("Configure CONFIG.checkout.link com o link de pagamento do Asaas."); return; }
    location.href = C.checkout.link;
    return;
  }
  pintarTotal();
  dlgCheckout.showModal();
  $("#f-ritual").focus();
}
document.addEventListener("click", (e) => { const a = e.target.closest("[data-cta]"); if (a) abrirCheckout(e); });

const cpfValido = (c) => {
  c = c.replace(/\D/g, "");
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  for (const t of [9, 10]) {
    let s = 0; for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
};

/* ── Contribuição extra ────────────────────────────────────────────────── */
const campoExtra = $("#f-extra");
/** "1.000,50" → 1000.5; vazio → 0; NaN se não for um valor. */
function lerReais(t) {
  t = t.trim().replace(/^R\$\s*/i, "");
  if (!t) return 0;
  if (!/^(\d{1,3}(\.\d{3})+|\d+)(,\d{1,2})?$/.test(t)) return NaN;
  return Number(t.replace(/\./g, "").replace(",", "."));
}
function pintarTotal() {
  const x = lerReais(campoExtra.value);
  const ok = x >= 0 && x <= C.extraMax;
  $("[data-total]").textContent = brl(precoAtual() + (ok ? x : 0));
  for (const b of $$("[data-extra]")) b.setAttribute("aria-pressed", String(ok && Number(b.dataset.extra) === x));
}
campoExtra.addEventListener("input", pintarTotal);
for (const b of $$("[data-extra]")) b.addEventListener("click", () => {
  campoExtra.value = b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.extra;
  pintarTotal();
});

$("form.inscricao").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.currentTarget, erro = form.querySelector(".erro"), botao = form.querySelector("button[type=submit]");
  const f = new FormData(form);
  const corpo = {
    tipo: "ritual", ritual: C.checkout.ritualSlug,
    nome_ritual: String(f.get("nome_ritual") || "").trim(), email: String(f.get("email") || "").trim(),
    name: String(f.get("name") || "").trim(), cpf: String(f.get("cpf") || "").replace(/\D/g, ""),
    whatsapp: String(f.get("whatsapp") || "").trim() || undefined, method: f.get("method"),
  };
  erro.textContent = "";
  if (corpo.nome_ritual.length < 3) return (erro.textContent = "Escreva o nome completo que vai ao ritual.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(corpo.email)) return (erro.textContent = "Confira o seu e-mail.");
  if (corpo.name.length < 2) return (erro.textContent = "Informe o nome de quem paga.");
  if (!cpfValido(corpo.cpf)) return (erro.textContent = "Informe um CPF válido.");
  const extra = lerReais(campoExtra.value);
  if (!(extra >= 0 && extra <= C.extraMax)) return (erro.textContent = `Escreva a contribuição em reais, como 50 ou 50,00, até ${brl(C.extraMax)}.`);
  if (extra) corpo.extra = extra;
  if (!f.get("maior")) return (erro.textContent = "Confirme que tem 18 anos ou mais.");
  if (fechado()) return (erro.textContent = "As inscrições se encerraram.");
  botao.disabled = true; botao.textContent = "Abrindo o pagamento…";
  try {
    const res = await fetch(`${C.checkout.functionsUrl}/checkout`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Não foi possível abrir o pagamento.");
    if (data.kind === "redirect" && /^https:\/\/([a-z0-9-]+\.)*asaas\.com\//i.test(data.url)) { location.href = data.url; return; }
    throw new Error("Inscrição criada: o link de pagamento chega no seu e-mail em alguns minutos.");
  } catch (err) {
    erro.textContent = err.message === "Failed to fetch" ? "Sem conexão com o pagamento. Tente de novo em instantes." : err.message;
    botao.disabled = false; botao.innerHTML = 'Ir para o pagamento seguro <span class="seta" aria-hidden="true">→</span>';
  }
});

/* ── 13. Popup: saída (desktop) ou 60% de rolagem (celular), 1x por sessão ── */
const popup = $("#popup");
function mostrarPopup() {
  if (fechado() || sessionStorage.getItem("popupVisto") || popup.open || dlgCheckout.open) return;
  sessionStorage.setItem("popupVisto", "1");
  popup.showModal();
}
const desktop = matchMedia("(hover: hover) and (pointer: fine)").matches;
if (desktop) {
  document.addEventListener("mouseout", (e) => { if (!e.relatedTarget && e.clientY <= 0) mostrarPopup(); });
} else {
  addEventListener("scroll", () => {
    const h = document.documentElement;
    if ((h.scrollTop + innerHeight) / h.scrollHeight >= 0.6) mostrarPopup();
  }, { passive: true });
}
for (const d of [popup, dlgCheckout]) {
  d.addEventListener("click", (e) => { if (e.target === d || e.target.closest("[data-fechar]")) d.close(); });
}

/* ── Laço ──────────────────────────────────────────────────────────────── */
function tudo() { pintarCtaBlocos(); pintarPrecos(); pintarVagas(); pintarArrecadado(); bonus(); pintarEstado(); pintarContadores(); }
textosFixos(); prova(); tabela(); tudo();
let eraFechado = fechado();
setInterval(() => {
  pintarContadores();
  // Viradas (lote, bônus, fim da oferta) acontecem sozinhas, sem recarregar.
  const agora = fechado();
  if (agora !== eraFechado || Date.now() % 15000 < 1000) { eraFechado = agora; tabela(); tudo(); }
}, 1000);
lerVagas(); setInterval(lerVagas, 60000);
track("view");
})();
