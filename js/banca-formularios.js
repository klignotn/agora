// @ts-check
// Os formulários de quem vende: a página da banca, os dados e a chave Pix, a agenda e o anúncio.
// O banco confere tudo de novo (banca_salvar, banca_dados_salvar, banca_horarios_salvar, anuncio_salvar).
import { ACEITA, campo, conta, dialogo, escolhas, funcao, ligar, mascaraCep, memoria, MOCK, preparar, reduzir, rpc, seletor, sessao, subir, toast, UFS } from "./mercado-base.js";
import { capa, cartao, categoria, CATEGORIAS, dataCurta, dia, diaISO, foto, h, ic, linkAnuncio, montar, plural, topoBanca } from "./mercado-vistas.js";
import { abrindo, faltaNoAnuncio, parteQueFalta } from "./banca-passos.js";
import { acoesEtapa, emEtapas, etapa, trilha } from "./etapas.js";
import { emBlocos, feriadosLivres } from "./feriados.js";
import { abrirOpcoes, desenhaOpcoes, medidasDe, opcoesDe, temOpcoes, totalDe } from "./banca-tamanhos.js";
import { caixaDe, CAIXAS, pacoteDe } from "./frete.js";

export const SITUACAO_ANUNCIO = { rascunho: ["Rascunho", "pede"], em_conferencia: ["Em conferência", ""], ajuste: ["Falta um ajuste", "pede"], no_ar: ["No ar", "bom"], pausado: ["Pausado", ""], recusado: ["Não aprovado", "ruim"], encerrado: ["Encerrado", ""] };
/** A versão de termos-do-vendedor.html que a pessoa aceita ao abrir a banca: a mesma de mercado_termos_versao() no banco. */
const VERSAO_TERMOS = "2026-12-22";
const dataVersao = (v) => v.split("-").reverse().join("/");
const link = (href, texto) => h("a", { href, target: "_blank" }, texto);
/** O que antes era uma página de apresentação: fechado, para quem quiser saber antes de abrir. */
const COMO = [["O que vender", "Consultas, rituais, aulas, leituras, produtos e arquivos."],
  ["Conferência", "A equipe olha a banca e o anúncio em até 2 dias úteis."],
  ["Comissão", "20% por venda, sem mensalidade nem taxa extra."],
  ["Repasse", "Às sextas, por Pix, depois da entrega. No cartão, cerca de 32 dias."],
  ["Desistência", "Quem compra tem 7 dias para desistir, por lei."],
  ["Documento", "CPF ou CNPJ."],
  ["Não entra", "Promessa de cura ou resultado, amarração e trabalho contra alguém."]];
export const comoFunciona = () => h("details", { class: "como" }, h("summary", null, "Como funciona vender aqui"),
  h("dl", null, COMO.map(([t, p]) => h("div", null, h("dt", null, t), h("dd", null, p)))), h("p", null, link("/regras-do-mercado.html", "Regras do Mercado"), " e ", link("/termos-do-vendedor.html", "Termos do vendedor")));
/** O aceite antes de a banca existir. A comissão fica à vista: é o que a pessoa está aceitando. */
const aceite = () => h("fieldset", { class: "contrato", id: "contrato" }, h("legend", null, "Termos"), h("p", { class: "ajuda" }, "Comissão de 20% por venda, sem mensalidade."),
  h("label", { class: "aceite" }, h("input", { type: "checkbox", name: "termos", id: "termos", required: true, "data-erro": "Para abrir a banca, leia e aceite os termos do vendedor." }),
    h("span", null, "Tenho 18 anos ou mais, li e aceito os ", link("/termos-do-vendedor.html", "Termos do vendedor"), " e as ", link("/regras-do-mercado.html", "Regras do Mercado"), ".")));
const linhas = (t) => String(t ?? "").split("\n").map((x) => x.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
/** "1.200,50", "120,5" e "120.50" viram número; vazio vira "". */
const valor = (t) => { const x = String(t ?? "").replace(/[^\d.,]/g, ""); return !x ? "" : (x.includes(",") ? x.replace(/\./g, "").replace(",", ".") : /\.\d{3}$/.test(x) ? x.replace(/\./g, "") : x).replace(/\.(\d{2})\d+$/, ".$1"); };
const emTexto = (n) => n == null || n === "" ? "" : String(Number(n).toFixed(Number(n) % 1 ? 2 : 0)).replace(".", ",");
const uuid = () => crypto.randomUUID();

// O que fotografar quando não há uma peça para mostrar.
const FOTO = { hora: "Você atendendo, a sua mesa ou o seu material, com luz do dia.", mensagem: "As suas cartas, as suas runas ou a mesa em que você trabalha, com luz do dia.", arquivo: "A capa ou uma página do arquivo." };
const fotografar = (a) => a.categoria === "rituais" && a.tipo !== "arquivo" ? "O seu altar ou o espaço em que você trabalha, com luz do dia." : FOTO[a.tipo] ?? "";
export const semFoto = (a) => a.tipo !== "produto" && !(a.revisao?.fotos ?? a.fotos ?? []).length;
/** Serviço e arquivo podem ir sem foto, mas ficam iguais aos outros da categoria: pergunta antes de enviar. */
export function pedirFoto(l, por, seguir) {
  const [a] = l, c = categoria(a.categoria), varios = l.length > 1;
  const d = dialogo(varios ? "Estes anúncios estão sem foto" : "Este anúncio está sem foto", [
    h("div", { class: "sem-foto" }, h("div", { class: "capa", style: `--c:${c?.cor}` }, capa({ categoria: a.categoria })),
      h("p", null, varios ? `${l.map((x) => `“${x.titulo}”`).join(", ")} aparecem na lista só com o desenho da categoria, como este, igual aos de outras bancas.` : `“${a.titulo}” aparece na lista com este desenho, igual aos outros de ${c?.nome}.`)),
    h("p", { class: "medio" }, h("b", null, "O que fotografar: "), fotografar(a)[0].toLowerCase() + fotografar(a).slice(1)),
    h("div", null, h("button", { class: "lk", type: "button", onclick: () => { d.close(); seguir(); } }, "Enviar sem foto"))],
  { botao: "Pôr foto", enviar: () => { setTimeout(por); } });
}

/** Os feriados em que a banca aparece livre, para bloquear de uma vez. "Vou atender" fica guardado neste aparelho. */
export function lembreteFeriados(B, depois) {
  const chave = `agora:mercado:feriados:${B.banca.id}`, vai = memoria.ler(chave) ?? [], l = feriadosLivres(B, diaISO(Date.now()), vai);
  if (!l.length) return null;
  const atende = (dias) => memoria.por(chave, [...vai, ...dias].slice(-40));
  const marcados = (d) => B.pedidos.filter((k) => k.status === "pago" && k.inicio && diaISO(k.inicio) === d).length;
  return h("section", { class: "caixa antes" }, h("form", { class: "pilha", onsubmit: async (e) => {
    e.preventDefault();
    const f = e.currentTarget, b = f.querySelector("[type=submit]"), fora = [...f.querySelectorAll("input:checked")].map((c) => c.value);
    if (!fora.length) { toast("Marque os dias em que não vai atender.", "erro"); return; }
    b.disabled = true;
    try {
      for (const [de, ate] of emBlocos(fora)) await rpc("banca_bloquear", { p_de: de, p_ate: ate, p_apagar: null });
      atende(l.map((x) => x.dia).filter((x) => !fora.includes(x)));
      toast(fora.length > 1 ? "Dias bloqueados. Dá para desfazer na Agenda." : "Dia bloqueado. Dá para desfazer na Agenda.");
      await depois();
    } catch (x) { toast(x.message, "erro"); b.disabled = false; }
  } }, h("div", null, h("h2", null, l.length > 1 ? "Feriados chegando" : "Feriado chegando"), h("p", { class: "medio" }, "Você aparece com horários livres nestes dias. Desmarque os que vai atender e bloqueie o resto.")),
  h("div", { class: "feriados" }, l.map((x) => { const n = marcados(x.dia); return h("label", { class: "aceite" }, h("input", { type: "checkbox", value: x.dia, checked: true }),
    h("span", null, h("b", null, x.nome), `, ${dia(`${x.dia}T12:00:00-03:00`, true)}`, n ? h("span", { class: "medio pq" }, `. ${plural(n, "encontro já marcado continua valendo", "encontros já marcados continuam valendo")}.`) : null)); })),
  h("div", { class: "m-acoes" }, h("button", { class: "btn btn-pequeno", type: "submit" }, "Bloquear os marcados"), h("button", { class: "btn btn-linha btn-pequeno", type: "button", onclick: async () => { atende(l.map((x) => x.dia)); await depois(); } }, "Vou atender em todos"))));
}

/** Envia para o Storage: as pastas têm o id da banca, e só o dono escreve nela. */
async function enviarFoto(banca, arquivo) {
  const [grande, media] = await reduzir(arquivo), nome = `${banca}/${uuid()}`;
  if (MOCK) return URL.createObjectURL(grande);
  const s = (await conta()).storage.from("mercado");
  for (const [caminho, dado] of /** @type {[string, Blob][]} */ ([[`${nome}.jpg`, grande], [`${nome}-m.jpg`, media]])) {
    const { error } = await s.upload(caminho, dado, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) throw new Error("A foto não foi. Tente de novo.");
  }
  return `${nome}.jpg`;
}
/** O arquivo que será vendido. Devolve o caminho e o nome que a pessoa verá ao baixar. */
async function enviarArquivo(banca, arquivo, aoAndar) {
  const { dado, nome, ext, tipo } = await preparar(arquivo), caminho = `${banca}/${uuid()}.${ext}`, cfg = window.AGORA_CONFIG;
  if (!MOCK) await subir("POST", `${cfg.supabaseUrl}/storage/v1/object/mercado-arquivos/${caminho}`, dado, { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${(await sessao())?.access_token}`, "Content-Type": tipo, "x-upsert": "false" }, aoAndar);
  return { caminho, nome };
}

/** Miniaturas com tirar, pôr primeiro e enviar. lista é mudada no lugar; mudou avisa quem guarda o rascunho. */
function fotos(alvo, lista, max, enviar, rotulo, mudou = () => {}) {
  const refaz = (andamento = "") => {
    montar(alvo, lista.map((f, i) => h("div", null, h("img", { src: foto(f, !/^blob:/.test(f)), alt: `Foto ${i + 1}` }), h("button", { type: "button", "aria-label": `Tirar a foto ${i + 1}`, onclick: () => { lista.splice(i, 1); refaz(); mudou(); } }, "×"),
      i > 0 ? h("button", { type: "button", class: "primeira", onclick: () => { lista.unshift(lista.splice(i, 1)[0]); refaz(); mudou(); } }, "Pôr na capa") : lista.length > 1 ? h("span", { class: "primeira" }, "Capa") : null)),
    // Sem HEIC na lista, o iPhone entrega a foto já em JPEG.
    andamento ? h("div", { class: "enviando", role: "status" }, andamento) : lista.length < max ? h("label", null, ic("camera"), rotulo, h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: max > 1, "aria-label": rotulo, onchange: async (e) => {
      const todos = [...e.target.files], novos = todos.slice(0, max - lista.length);
      if (todos.length > novos.length) toast(`Cabem até ${max} fotos. As que passaram ficaram de fora.`);
      alvo.setAttribute("aria-busy", "true");
      for (const [i, a] of novos.entries()) { refaz(novos.length > 1 ? `Enviando ${i + 1} de ${novos.length}…` : "Enviando…"); try { lista.push(await enviar(a)); } catch (x) { toast(novos.length > 1 ? `${a.name}: ${x.message}` : x.message, "erro"); } }
      alvo.removeAttribute("aria-busy");
      refaz();
      mudou();
    } })) : null);
  };
  refaz();
}
const pe = (texto, ...mais) => [h("p", { class: "aviso-form", role: "alert" }), h("div", { class: "m-acoes" }, h("button", { class: "btn", type: "submit" }, texto), mais)];
const $ = (id) => /** @type {any} */ (document.getElementById(id));

// ---------- A página da banca ----------

/** Os desenhos prontos, um por categoria. por = "slug" escolhe a categoria, com o nome à vista; "arte", só o desenho. */
const desenhos = (nome, valor, classe, por = "arte") => h("div", { class: `desenhos ${classe}`, id: `b-${nome}`, "data-toque": por === "slug" ? "" : null }, CATEGORIAS.map((c) => h("label", null,
  h("input", { type: "radio", name: nome, value: c[por], checked: c[por] === valor, required: true, "data-erro": "Escolha o que você mais oferece." }),
  h("img", { src: `/img/mercado/${c.arte}.svg`, alt: por === "arte" ? c.nome : "", width: 400, height: 300 }), por === "slug" ? h("span", null, c.nome) : null)));

const campoBio = (valor) => campo("bio", "Duas ou três frases", { rows: 6, minlength: 40, maxlength: 1500, required: true, placeholder: "Há quanto tempo faz isso, com o que trabalha e como é ser atendido por você.", "data-erro": "Conte um pouco mais: duas ou três frases bastam." }, { tag: "textarea", valor, ajuda: "Sem telefone, links ou redes sociais." });
/** Logo depois de abrir a banca: só a apresentação, sem o resto da página em volta. */
export function formSobre(alvo, B, depois) {
  montar(alvo, h("form", { class: "etapas caixa" }, campoBio(B.banca.bio), pe("Salvar")));
  ligar(alvo.querySelector("form"), async (v) => { await rpc("banca_salvar", { p: { bio: v.bio } }); toast("Salvo."); await depois("#inicio"); });
}

/** Fica ao lado dos anúncios, em "Editar a página", para quem está no ar. */
export const ferias = (depois) => h("section", { class: "caixa pilha" }, h("h3", null, "Férias ou agenda cheia"), h("p", { class: "medio" }, "Pausar esconde o botão de compra. Os pedidos já feitos continuam."), h("div", null, h("button", { class: "btn btn-linha", type: "button", onclick: () => dialogo("Pausar as vendas", campo("ate", "Voltar sozinha depois de (opcional)", { type: "date" }), { botao: "Pausar", enviar: async (v) => { await rpc("banca_pausar", { p_sim: true, p_ate: v.ate || null }); toast("Vendas pausadas."); await depois("#inicio"); } }) }, "Pausar as vendas")));

/**
 * Quem abre a banca passa por duas telas: o que faz, e nome e cidade. A apresentação fica para depois, já dentro do painel.
 * @param {any} alvo @param {any} B @param {any} depois @param {{ visitante?: boolean, inicio?: string }} [opcoes] visitante ainda não tem conta: o texto fica neste aparelho e o site pede a conta no fim.
 */
export function formBanca(alvo, B, depois, { visitante = false, inicio = "" } = {}) {
  // Antes de a banca existir nada foi para o servidor: o texto fica neste aparelho.
  const chave = "agora:mercado:rascunho:banca", antes = B || MOCK ? null : memoria.ler(chave);
  const b = B ? { ...B.banca, ...B.banca.revisao } : antes && Date.now() - antes.em < 7 * 864e5 ? antes.v : {}, noAr = B && ["no_ar", "pausada"].includes(B.banca.status);
  const foto1 = [b.foto].filter(Boolean), fotoCapa = [b.foto_capa].filter(Boolean);
  const lugar = [campo("cidade", "Cidade", { minlength: 2, maxlength: 80, required: true, autocomplete: "address-level2" }, { valor: b.cidade ?? "" }), seletor("uf", "Estado", UFS, b.uf ?? "", { required: true, autocomplete: "address-level1" })];
  const quem = [campo("nome", "Nome da banca", { minlength: 2, maxlength: 80, required: true, autocomplete: "organization", placeholder: "O seu nome ou o do seu ateliê" }, { valor: b.nome ?? "" }),
    campo("oficio", "O que você faz", { minlength: 3, maxlength: 60, required: true, placeholder: "Taróloga, astrólogo, velas artesanais" }, { valor: b.oficio ?? "" }), h("div", { class: "campos par" }, lugar)];
  // A página da Ágora tem retrato e cena próprios: ali só se mudam os textos.
  const casa = Boolean(B?.banca.casa);
  montar(alvo, casa ? h("div", { class: "faixa" }, "Esta é a banca da casa: a cena, o retrato e a vitrine são desenhados no site. Aqui você muda os textos.") : null, B?.banca.revisao ? h("div", { class: "faixa" }, "A sua última mudança está em conferência. A versão anterior continua no ar.") : null,
    h("form", { class: `etapas ${B ? `caixa${casa ? "" : " com-previa"}` : ""}` }, trilha(), B ? [
      casa ? null : h("div", { class: "previa-topo so-lado", id: "b-previa", role: "img", "aria-label": "Prévia do alto da sua página" }),
      etapa("nome", "Nome", "Nome e lugar", quem, seletor("categoria", "O que você mais oferece", Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nome])), b.categoria)),
      etapa("apresentacao", "Sobre", "Quem é você", campoBio(b.bio ?? ""),
        campo("destaques", "Destaques, um por linha (opcional)", { rows: 3, maxlength: 300, placeholder: "Feito à mão\nAtende à noite" }, { tag: "textarea", valor: (b.destaques ?? []).join("\n") })),
      casa ? null : etapa("retrato", "Retrato", "Retrato", desenhos("retrato", b.retrato, "redondos"), h("div", { class: "fotos-form", id: "b-foto" })),
      casa ? null : etapa("capa", "Capa", "Capa", desenhos("capa", b.capa, ""), h("div", { class: "fotos-form", id: "b-foto-capa" })),
    ] : [
      etapa("categoria", "O que faz", "O que você mais oferece?", desenhos("categoria", b.categoria, "com-nome", "slug")),
      etapa("nome", "Nome", "Como é a sua banca?", quem, visitante ? null : aceite()),
    ], acoesEtapa(B ? "Salvar" : visitante ? "Criar a minha conta" : "Criar a minha banca"),
    noAr ? h("p", { class: "medio pq" }, "Nome, texto e fotos novas passam pela equipe antes de trocar. Os desenhos trocam na hora.") : null));
  const form = alvo.querySelector("form");
  let visto = "";
  const previa = () => {
    if (!B || casa) return;
    const v = Object.fromEntries(new FormData(form)), p = { nome: String(v.nome).trim() || "O nome da sua banca", oficio: v.oficio, cidade: v.cidade, uf: v.uf, retrato: v.retrato, capa: v.capa, foto: foto1[0], foto_capa: fotoCapa[0] };
    const igual = JSON.stringify(p);
    if (igual === visto) return;
    visto = igual;
    montar($("b-previa"), h("p", { class: "rotulo" }, "Como aparece no Mercado"), topoBanca(p, "p"));
  };
  form.addEventListener("input", previa);
  if (B && !casa) {
    let antiga = categoria(b.categoria)?.arte;
    $("categoria").addEventListener("change", (e) => {
      const nova = categoria(e.target.value)?.arte;
      for (const n of ["retrato", "capa"]) if (form.elements[n].value === antiga) form.elements[n].value = nova;
      antiga = nova;
      previa();
    });
    for (const [id, grupo, lista] of /** @type {[string, string, string[]][]} */ ([["b-foto", "b-retrato", foto1], ["b-foto-capa", "b-capa", fotoCapa]])) {
      // Com foto, o desenho não aparece: tirar a foto traz os desenhos de volta.
      const mudou = () => { $(grupo).hidden = lista.length > 0; previa(); };
      fotos($(id), lista, 1, (a) => enviarFoto(B.banca.id, a), "Pôr uma foto minha", mudou);
      mudou();
    }
  } else if (!MOCK) form.addEventListener("input", () => { const { termos: _, ...v } = Object.fromEntries(new FormData(form)); memoria.por(chave, { em: Date.now(), v }); }); // o aceite não fica guardado
  previa();
  // No celular a prévia só acompanha o que muda nela: o retrato e a capa.
  const guiaBanca = emEtapas(form, { guiado: !B, inicio: B ? inicio : b.categoria ? "nome" : "categoria", aoMudar: (id) => { if (B && !casa) $("b-previa").classList.toggle("so-lado", !["retrato", "capa"].includes(id)); } });
  ligar(form, async (v) => {
    if (visitante) { memoria.por(chave, { em: Date.now(), v }); location.href = "/entrar.html?volta=minha-banca.html#cadastro"; return; }
    await rpc("banca_salvar", { p: { nome: v.nome, oficio: v.oficio, cidade: v.cidade, uf: v.uf, bio: v.bio, categoria: v.categoria, ...(B ? { destaques: linhas(v.destaques), retrato: v.retrato, capa: v.capa, foto: foto1[0] ?? "", foto_capa: fotoCapa[0] ?? "" } : { termos: v.termos ? VERSAO_TERMOS : "" }) } });
    if (!B) memoria.tirar(chave);
    toast(!B ? "A sua banca foi criada." : noAr && ["nome", "oficio", "bio"].some((k) => String(v[k]).trim() !== String(b[k] ?? "").trim()) ? "Salvo. O que mudou no texto vai para a equipe." : "Salvo.");
    await depois(!B || abrindo(B) ? "#inicio" : `#banca/${guiaBanca.atual()}`);
  });
}

// ---------- Dados e Pix ----------

const PIX = { CPF: "O meu CPF", CNPJ: "O CNPJ da banca", EMAIL: "E-mail", PHONE: "Celular", EVP: "Chave aleatória" };
export function formDados(alvo, B, depois, inicio = "") {
  const d = B.dados ?? {}, e = d.endereco ?? {}, travado = Boolean(B.dados && B.banca.aprovada_em);
  const form = h("form", { class: "etapas caixa" }, trilha(),
    etapa("voce", "Você", "Quem vende", h("p", { class: "medio" }, "Nome, CPF ou CNPJ e endereço aparecem para quem compra, como pede a lei."),
      campo("nome_legal", "Nome completo ou razão social", { minlength: 5, maxlength: 160, required: true, autocomplete: "name" }, { valor: d.nome_legal ?? "" }),
      h("div", { class: "campos par" }, campo("documento", "CPF ou CNPJ", { maxlength: 18, minlength: 11, required: true, readonly: travado, autocomplete: "off" }, { valor: d.documento ?? "", ajuda: travado ? "Para trocar, fale com a equipe." : "" }),
        campo("nascimento", "Nascimento", { type: "date", autocomplete: "bday" }, { valor: d.nascimento ?? "" })),
      campo("telefone", "Celular com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", minlength: 10, maxlength: 20, required: true }, { valor: d.telefone ?? "", ajuda: "Só a equipe vê." })),
    etapa("endereco", "Endereço", "Endereço", h("div", { class: "campos par" },
      campo("cep", "CEP", { inputmode: "numeric", minlength: 9, maxlength: 9, required: true, autocomplete: "postal-code" }, { valor: mascaraCep(e.cep ?? "") }), seletor("uf", "Estado", UFS, e.uf ?? B.banca.uf ?? "", { required: true, autocomplete: "address-level1" }),
      campo("cidade", "Cidade", { minlength: 2, maxlength: 80, required: true, autocomplete: "address-level2" }, { valor: e.cidade ?? B.banca.cidade ?? "" }), campo("bairro", "Bairro", { maxlength: 80, required: true, autocomplete: "address-level3" }, { valor: e.bairro ?? "" }),
      campo("rua", "Rua", { minlength: 3, maxlength: 120, required: true, autocomplete: "address-line1" }, { classe: "t", valor: e.rua ?? "" }),
      campo("numero", "Número", { maxlength: 20, required: true }, { valor: e.numero ?? "" }), campo("complemento", "Complemento", { maxlength: 60, placeholder: "Opcional", autocomplete: "address-line2" }, { valor: e.complemento ?? "" }))),
    etapa("pix", "Pix", "Para onde vai o repasse", seletor("pix_tipo", "Chave Pix", PIX, d.pix_tipo ?? "CPF", { ajuda: "A conta precisa estar no mesmo nome." }),
      campo("pix_chave", "Qual é a chave", { maxlength: 140, autocomplete: "off", autocapitalize: "off", spellcheck: "false" }, { valor: ["CPF", "CNPJ"].includes(d.pix_tipo) ? "" : d.pix_chave ?? "" }),
      d.pix_conferido_em ? h("p", { class: "medio pq" }, "Trocar a chave segura o próximo repasse até a equipe conferir a nova.") : null,
      campo("links", "Onde a equipe pode ver o seu trabalho", { rows: 2, maxlength: 600, placeholder: "Instagram, site ou outra loja" }, { tag: "textarea", valor: d.links ?? "", ajuda: "Só a equipe vê, para conferir." })),
    acoesEtapa("Salvar"));
  montar(alvo, !B.dados ? form : h("div", { class: "dois" }, form, h("aside", { class: "caixa pilha" }, h("h2", { style: "font-size:1.5rem" }, "Como está"),
    h("dl", { class: "situacao" }, [["Chave Pix", d.pix_conferido_em ? "Conferida" : "Esperando a equipe conferir"], ["Repasses", "Toda sexta-feira, a partir de R$ 20"],
      ["Termos do vendedor", B.banca.casa ? "Não se aplicam à banca da casa" : [`Aceitos em ${dataCurta(B.banca.termos_em)}. `, link("/termos-do-vendedor.html", `Ler a versão de ${dataVersao(B.banca.termos_versao)}`)]]].map(([t, v]) => h("div", null, h("dt", null, t), h("dd", null, v)))))));
  const f = alvo.querySelector("form"), tipo = f.elements.pix_tipo, chave = $("pix_chave").closest(".campo");
  const ajusta = () => { const proprio = ["CPF", "CNPJ"].includes(tipo.value); chave.hidden = proprio; f.elements.pix_chave.required = !proprio; };
  tipo.addEventListener("change", ajusta);
  ajusta();
  f.elements.cep.addEventListener("input", (x) => { x.target.value = mascaraCep(x.target.value); });
  // Empresa não tem data de nascimento.
  const doc = f.elements.documento, nasc = f.elements.nascimento;
  const pessoa = () => { const cpf = doc.value.replace(/[^0-9A-Za-z]/g, "").length <= 11; nasc.closest(".campo").hidden = !cpf; nasc.required = cpf; };
  doc.addEventListener("input", pessoa);
  pessoa();
  const guiaDados = emEtapas(f, { guiado: !B.dados, inicio });
  ligar(f, async (v) => {
    await rpc("banca_dados_salvar", { p: { nome_legal: v.nome_legal, documento: v.documento, nascimento: v.nascimento, telefone: v.telefone, links: v.links, pix_tipo: v.pix_tipo, pix_chave: ["CPF", "CNPJ"].includes(v.pix_tipo) ? v.documento : v.pix_chave,
      endereco: { cep: v.cep.replace(/\D/g, ""), rua: v.rua, numero: v.numero, complemento: v.complemento, bairro: v.bairro, cidade: v.cidade, uf: v.uf } } });
    toast("Dados salvos.");
    await depois(["rascunho", "ajuste"].includes(B.banca.status) ? "#inicio" : `#dados/${guiaDados.atual()}`);
  });
}

// ---------- Agenda ----------

const DIAS = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado", 0: "Domingo" };
const ordem = (x) => (Number(x.dia) || 7) * 10000 + Number(x.inicio.replace(":", ""));
export function formAgenda(alvo, B, depois) {
  const turnos = B.horarios.map((x) => ({ ...x })), b = B.banca, hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  montar(alvo, h("div", { class: "dois" }, h("form", { class: "pilha", id: "f-agenda" }, h("div", null, h("h2", null, "Horários da semana"), h("p", { class: "medio" }, "Quando você atende por vídeo. O site divide em horários do tamanho de cada anúncio e tira os que já foram vendidos. Horário de Brasília.")),
    h("div", { class: "turnos", id: "turnos" }), h("div", { class: "m-acoes" }, h("button", { class: "btn btn-linha btn-pequeno", type: "button", id: "mais-turno" }, "Pôr um horário"), h("button", { class: "btn btn-linha btn-pequeno", type: "button", id: "copiar-turno" }, "Repetir a segunda até sexta")),
    h("div", { class: "campos" }, seletor("intervalo_min", "Descanso entre atendimentos", { 0: "Nenhum", 10: "10 minutos", 15: "15 minutos", 30: "30 minutos", 60: "1 hora" }, b.intervalo_min ?? 15), seletor("antecedencia_h", "Aceitar marcação até", { 2: "2 horas antes", 6: "6 horas antes", 12: "12 horas antes", 24: "1 dia antes", 48: "2 dias antes", 72: "3 dias antes" }, b.antecedencia_h ?? 12),
      campo("sala_url", "Sala de vídeo fixa (opcional)", { type: "url", maxlength: 240, placeholder: "https://meet.google.com/…", "data-erro": "O link começa com https://" }, { classe: "t", valor: b.sala_url ?? "", ajuda: "Se usar sempre a mesma sala, o link entra sozinho em cada pedido." })), pe("Salvar a agenda")),
    h("aside", { class: "ao-lado" }, lembreteFeriados(B, depois), h("section", { class: "caixa pilha" }, h("h2", null, "Dias sem atender"), B.bloqueios.length ? h("ul", { class: "linhas" }, B.bloqueios.map((x) => h("li", null, h("span", null, x.de === x.ate ? dataCurta(`${x.de}T12:00:00-03:00`) : `De ${dataCurta(`${x.de}T12:00:00-03:00`)} a ${dataCurta(`${x.ate}T12:00:00-03:00`)}`),
      h("button", { class: "btn btn-linha btn-pequeno", type: "button", onclick: async () => { await rpc("banca_bloquear", { p_de: null, p_ate: null, p_apagar: x.id }); await depois(); } }, "Tirar")))) : h("p", { class: "medio" }, "Feriado, viagem ou descanso: bloqueie aqui e ninguém marca."),
      h("form", { class: "campos", id: "f-bloqueio" }, campo("de", "Do dia", { type: "date", min: hoje, required: true }), campo("ate", "Até o dia", { type: "date", min: hoje }), h("p", { class: "aviso-form t", role: "alert" }), h("div", { class: "t" }, h("button", { class: "btn btn-linha", type: "submit" }, "Bloquear")))))));
  const caixa = $("turnos");
  const refaz = () => {
    turnos.sort((x, y) => ordem(x) - ordem(y));
    montar(caixa, turnos.length ? turnos.map((x, i) => h("div", { class: "turno" }, h("select", { "aria-label": "Dia", onchange: (e) => { x.dia = Number(e.target.value); refaz(); } }, Object.keys(DIAS).sort((p, q) => (Number(p) || 7) - (Number(q) || 7)).map((d) => h("option", { value: d, selected: Number(d) === Number(x.dia) }, DIAS[d]))),
      h("input", { type: "time", step: 900, value: x.inicio, "aria-label": `Começa, ${DIAS[x.dia]}`, onchange: (e) => { x.inicio = e.target.value; } }), h("input", { type: "time", step: 900, value: x.fim, "aria-label": `Termina, ${DIAS[x.dia]}`, onchange: (e) => { x.fim = e.target.value; } }),
      h("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-label": `Tirar ${DIAS[x.dia]}`, onclick: () => { turnos.splice(i, 1); refaz(); } }, "×"))) : h("p", { class: "medio" }, "Nenhum horário ainda."));
  };
  refaz();
  $("mais-turno").addEventListener("click", () => {
    const u = turnos.at(-1), livre = [1, 2, 3, 4, 5, 6, 0].find((d) => !turnos.some((x) => Number(x.dia) === d)) ?? 6;
    turnos.push({ dia: livre, inicio: u?.inicio ?? "14:00", fim: u?.fim ?? "18:00" });
    refaz();
  });
  $("copiar-turno").addEventListener("click", () => {
    const seg = turnos.filter((x) => Number(x.dia) === 1);
    if (!seg.length) { toast("Ponha primeiro os horários da segunda.", "erro"); return; }
    turnos.splice(0, turnos.length, ...turnos.filter((x) => [0, 6].includes(Number(x.dia))), ...[1, 2, 3, 4, 5].flatMap((d) => seg.map((x) => ({ ...x, dia: d }))));
    refaz();
  });
  ligar($("f-agenda"), async (v) => {
    if (turnos.some((x) => !x.inicio || !x.fim)) throw new Error("Complete o começo e o fim de cada horário.");
    await rpc("banca_horarios_salvar", { p: turnos.map((x) => ({ dia: Number(x.dia), inicio: x.inicio, fim: x.fim })) });
    await rpc("banca_salvar", { p: { intervalo_min: v.intervalo_min, antecedencia_h: v.antecedencia_h, sala_url: v.sala_url } });
    toast("Agenda salva.");
    await depois(["rascunho", "ajuste"].includes(B.banca.status) ? "#inicio" : null);
  });
  ligar($("f-bloqueio"), async (v) => { await rpc("banca_bloquear", { p_de: v.de, p_ate: v.ate || v.de, p_apagar: null }); toast("Dias bloqueados."); await depois(); });
}

// ---------- Anúncio ----------

// TIPOS fala com quem compra; aqui, com quem vende.
const VENDE = { hora: ["Por vídeo, com hora", "Consulta, aula ou ritual ao vivo", "video"], mensagem: ["Por encomenda", "Leitura ou ritual, com áudio, texto ou fotos", "conversa"], produto: ["Produto físico", "Você envia pelos Correios", "caixa"], arquivo: ["Arquivo digital", "A pessoa baixa ao pagar", "baixar"] };
/** O que costuma vir junto: um toque põe na lista, outro tira. */
const COSTUMA = { hora: ["Encontro por vídeo", "Gravação do encontro", "Resumo por escrito", "Tempo para perguntas"], mensagem: ["Resposta em áudio", "Resposta por escrito", "Foto das cartas", "Uma pergunta depois da leitura"], produto: ["A peça das fotos", "Embalagem para presente", "Cartão com instruções"], arquivo: ["PDF para ler no celular", "Versão para imprimir"] };
const COSTUMA_ROUPA = ["A peça das fotos", "Embalagem para presente", "Cartão com o significado"];
const COSTUMA_RITUAL = { hora: ["Participação por vídeo", "Gravação do ritual", "Orientação de preparo", "Tempo para perguntas"], mensagem: ["Fotos do ritual", "Relato por escrito", "Áudio depois do ritual", "Orientação de preparo"] };
/** A primeira frase da descrição serve de resumo para quem não escreve um. */
const frase = (t) => { const s = String(t ?? "").trim().replace(/\s+/g, " "), p = s.match(/^.{10,}?[.!?](?=\s|$)/)?.[0] ?? s; return p.length <= 160 ? p : `${p.slice(0, 158).replace(/\s+\S*$/, "")}…`; };
const paraCampo = (iso) => new Date(new Date(iso).getTime() - 3 * 36e5).toISOString().slice(0, 16);

/** O cálculo pelo CEP depende de uma chave no servidor: sem ela, fica só o valor único. @type {Promise<boolean> | undefined} */
let cotacao;
const cotacaoLigada = () => cotacao ??= funcao({ acao: "frete" }).then((r) => r.ligado === true, () => false);

/** @type {ReturnType<typeof emEtapas> | null} */
let guia = null;
export const irParaFotos = () => { guia?.ir("fotos"); $("a-fotos")?.querySelector("input")?.focus({ preventScroll: true }); };
/** Anúncio novo segue passo a passo; o que já existe abre em abas. @param {any} alvo @param {any} B @param {any} a @param {any} depois @param {string} [inicio] a parte que abre primeiro */
export function formAnuncio(alvo, B, a, depois, inicio = "", modelo = null) {
  // Duplicar: vem tudo do anúncio modelo, menos o nome, as fotos, o arquivo e as datas.
  const novo = !a, copia = modelo && { ...modelo, ...modelo.revisao, titulo: "", fotos: [], datas: [], arquivo: null, arquivo_nome: null };
  const x = { categoria: B.banca.categoria, inclui: [], fotos: [], datas: [], tipo: "", vagas: 1, duracao_min: 60, prazo_dias: 3, frete: 0, ...copia, ...a, ...a?.revisao }, noAr = a && ["no_ar", "pausado"].includes(a.status), rascunho = novo || ["rascunho", "ajuste", "recusado"].includes(a.status);
  const imagens = [...x.fotos], datas = x.datas.map(paraCampo), arq = { caminho: x.arquivo ?? null, nome: x.arquivo_nome ?? null };
  let marcadas = datas.length > 0, parte = "", toque = false;
  // O que ainda não foi salvo fica neste aparelho: a câmera, uma ligação ou um toque errado não apagam o texto.
  const chave = `agora:mercado:rascunho:${B.banca.id}:${a?.id ?? (modelo ? `novo-${modelo.id}` : "novo")}`, antes = MOCK ? null : memoria.ler(chave), recuperado = antes && Date.now() - antes.em < 7 * 864e5;
  if (recuperado) { Object.assign(x, antes.x); imagens.splice(0, 9, ...antes.imagens); datas.splice(0, 99, ...antes.datas); marcadas = antes.marcadas; Object.assign(arq, antes.arq); }
  if (x.pacote && !x.tamanho) Object.assign(x, { envio: "cep", tamanho: caixaDe(x.pacote), peso: String(x.pacote.peso / 1000), m_c: x.pacote.c, m_l: x.pacote.l, m_a: x.pacote.a });
  let comCep = Boolean(x.pacote);
  abrirOpcoes(x);
  if (x.resumo === frase(x.descricao)) x.resumo = ""; // veio da descrição: continua acompanhando
  const lembrar = () => { const f = $("f-an"); if (!f) return; guarda(f); if (!MOCK) memoria.por(chave, { em: Date.now(), x, imagens, datas, marcadas, arq, parte }); falta(); previa(); };
  /** O cartão da lista, ao lado do formulário, com o que está escrito agora. */
  const previa = () => { const p = $("a-previa"); if (p) montar(p, cartao({ ...x, slug: a.slug, titulo: x.titulo || "O título do anúncio", banca: B.banca.nome, foto: imagens[0], preco: Number(x.preco) || 0, nota: a.nota, avaliacoes: a.avaliacoes })); };
  const comoEsta = () => ({ ...x, descricao: x.descricao ?? "", fotos: imagens, arquivo: arq.caminho, datas: marcadas ? datas.filter(Boolean) : [], ...(temOpcoes(x) ? { variantes: opcoesDe(x, imagens), estoque: totalDe(x) } : { variantes: null, estoque: Number(x.estoque) }) });
  const falta = () => {
    const p = $("a-falta"), semData = x.tipo === "hora" && marcadas && !datas.some(Boolean), t = p && (semData ? "Ponha pelo menos uma data." : faltaNoAnuncio(comoEsta(), B)), onde = p && (semData ? "preco" : parteQueFalta(comoEsta(), B));
    if (p) { p.hidden = !t; montar(p, h("b", null, "Falta para enviar. "), t ?? "", " ", onde && onde !== parte ? h("button", { class: "lk", type: "button", onclick: () => guia?.ir(onde) }, "Ir para lá") : null); }
  };

  const desenha = () => {
    const t = x.tipo, roupa = t === "produto" && x.categoria === "roupas", divide = temOpcoes(x), preco = campo("preco", "Preço (R$)", { inputmode: "decimal", required: true, maxlength: 10, autocomplete: "off" }, { valor: emTexto(x.preco), ajuda: "De R$ 20 a R$ 20.000." });
    const prazo = (rotulo, ajuda) => campo("prazo_dias", rotulo, { type: "number", inputmode: "numeric", min: 1, max: 60, required: true }, { valor: String(x.prazo_dias || 3), ajuda });
    montar(alvo, novo ? null : h("div", { class: "m-cab", style: "margin:0" }, h("div", null, h("h2", null, a.titulo), rascunho ? null : h("p", { class: "medio pq" }, VENDE[t][0])), h("a", { href: "#anuncios" }, "Todos os anúncios")),
      a?.nota_equipe && !a.revisao ? h("div", { class: "dica" }, h("b", null, noAr ? "A mudança não entrou" : "A equipe pediu"), h("p", null, a.nota_equipe),
        noAr ? h("button", { class: "lk", type: "button", onclick: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "desfazer" }); await depois(); } }, "Entendi, deixar como está") : null) : null, a?.revisao ? h("div", { class: "faixa" }, h("p", null, "Esta mudança está em conferência. A versão anterior continua no ar."), h("button", { class: "lk", type: "button", onclick: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "desfazer" }); toast("Mudança desfeita."); await depois(); } }, "Desfazer a mudança")) : null,
      recuperado ? h("div", { class: "faixa" }, h("p", null, novo ? "Você parou aqui da última vez." : "Recuperamos o que você tinha escrito e não salvou."), h("button", { class: "lk", type: "button", onclick: () => { memoria.tirar(chave); formAnuncio(alvo, B, a, depois, "", modelo); } }, novo ? "Começar de novo" : "Descartar")) : modelo ? h("div", { class: "faixa" }, h("p", null, `Cópia de “${modelo.titulo}”. Dê outro nome, ponha as fotos e confira o preço. O resto já veio preenchido.`)) : null,
      a?.status === "em_conferencia" ? h("div", { class: "faixa" }, "Este anúncio está com a equipe. A resposta chega por e-mail em até 2 dias úteis.") : null,
      h("div", { class: novo ? "" : "dois" }, h("form", { class: "etapas caixa", id: "f-an" }, trilha(),
        rascunho ? etapa("tipo", "Tipo", "O que você vai vender?", h("div", { "data-toque": "" }, escolhas("tipo", Object.entries(VENDE).map(([k, v]) => [k, ...v]), t, { required: true, "data-erro": "Escolha uma das opções." }))) : null,
        etapa("texto", "Texto", "Nome e descrição", campo("titulo", "Título", { minlength: 5, maxlength: 80, required: true, placeholder: modelo ? modelo.titulo : roupa ? "Manto ritual de linho" : t === "produto" ? "Vela de lua cheia" : x.categoria === "rituais" ? "Ritual de lua cheia" : "Mapa astral comentado" }, { valor: x.titulo ?? "" }),
          seletor("categoria", "Categoria", { "": "Escolha", ...Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nome])) }, x.categoria ?? "", { required: true }),
          campo("descricao", "Descrição", { rows: 6, minlength: 60, maxlength: 4000, required: true, placeholder: roupa ? "O corte, o caimento e o que a estampa ou o símbolo significa." : t === "produto" ? "Do que é feita, o tamanho e para que serve." : "Para quem é, como acontece e o que esperar." }, { tag: "textarea", valor: x.descricao ?? "", ajuda: "Sem promessa de cura ou resultado. Sem telefone, links ou redes sociais." })),
        etapa("itens", "Itens", "O que a pessoa recebe", h("div", { class: "chips", role: "group", "aria-label": "Sugestões" }, (roupa ? COSTUMA_ROUPA : x.categoria === "rituais" && COSTUMA_RITUAL[t] || COSTUMA[t] || []).map((s) => h("button", { class: "chip", type: "button", "data-item": s, "aria-pressed": "false" }, s))),
          campo("inclui", "Ou escreva, um item por linha", { rows: 4, required: true, maxlength: 900, "data-erro": "Toque numa sugestão ou escreva o que a pessoa recebe." }, { tag: "textarea", valor: x.inclui.join("\n") }),
          t === "produto" ? null : campo("pede", "O que você precisa saber de quem compra", { maxlength: 160, placeholder: x.categoria === "rituais" ? "Opcional. O seu nome e a intenção" : "Opcional. Data, hora e cidade de nascimento" }, { valor: x.pede ?? "" }),
          roupa ? h("div", { class: "campos par" }, campo("detalhe", "Tecido", { maxlength: 60, placeholder: "100% algodão" }, { valor: x.detalhe ?? "" }), campo("cuidado", "Como lavar", { maxlength: 300, placeholder: "À mão, sem alvejante" }, { valor: x.cuidado ?? "" })) : null,
          h("details", null, h("summary", null, "Mais detalhes, se quiser"), h("div", { class: "pilha", style: "padding-top:.75rem" },
            roupa ? null : campo("detalhe", "Medida ou formato", { maxlength: 60, placeholder: t === "produto" ? "Cera de abelha, 220 g" : t === "arquivo" ? "PDF de 48 páginas" : "Pelo Google Meet" }, { valor: x.detalhe ?? "" }),
            campo("resumo", "Resumo para o Google", { maxlength: 160, minlength: 10 }, { valor: x.resumo ?? "", ajuda: "Vazio, usamos a primeira frase da descrição." }),
            t === "produto" && !roupa ? campo("cuidado", "Cuidados com o uso", { maxlength: 300, placeholder: "Nunca deixe a vela acesa sem ninguém por perto." }, { valor: x.cuidado ?? "" }) : null))),
        etapa("fotos", t === "arquivo" ? "Arquivo" : "Fotos", t === "arquivo" ? "O arquivo e a capa" : t === "produto" ? "Fotos da peça" : "Fotos do seu trabalho",
          t === "arquivo" ? h("div", null, h("div", { id: "a-arquivo" }), h("p", { class: "ajuda" }, "PDF, EPUB, ZIP, áudio ou imagem, até 50 MB. Só quem pagou baixa.")) : null,
          h("div", { class: "fotos-form", id: "a-fotos" }), h("p", { class: "ajuda" }, t === "produto" ? "De 1 a 6, com luz do dia e fundo simples. A primeira é a capa." : `Opcional, até 6. ${fotografar(x)}`)),
        divide ? etapa("tamanhos", "Tamanhos", "Tamanhos e cores", h("div", { id: "a-opcoes", class: "pilha opcoes" }), roupa ? null : h("div", null, h("button", { class: "lk", type: "button", id: "a-juntar" }, "Vender sem separar por tamanho ou cor"))) : null,
        etapa("preco", "Preço", t === "arquivo" ? "Preço" : "Preço e prazo",
          t === "hora" ? [h("div", { class: "campos par" }, preco, seletor("duracao_min", "Duração", { 15: "15 minutos", 30: "30 minutos", 45: "45 minutos", 60: "1 hora", 75: "1h15", 90: "1h30", 120: "2 horas", 150: "2h30", 180: "3 horas", 240: "4 horas", 360: "6 horas", 480: "8 horas" }, x.duracao_min ?? 60)),
            h("fieldset", null, h("legend", null, "Quando"), escolhas("quando", [["semana", "Nos meus horários", "Os da agenda da semana"], ["datas", "Em datas marcadas", "Turmas e encontros"]], marcadas ? "datas" : "semana"), h("div", { id: "a-datas", class: "pilha", style: "gap:.5rem;margin-top:.75rem" })),
            campo("vagas", "Pessoas por horário", { type: "number", inputmode: "numeric", min: 1, max: 200, required: true }, { valor: String(x.vagas ?? 1), ajuda: "1 é individual. Mais de 1 vira turma." })]
          : t === "mensagem" ? h("div", { class: "campos par" }, preco, prazo("Prazo (dias úteis)", "Contados do dia seguinte ao pagamento."))
          : t === "produto" ? [h("div", { class: "campos par" }, preco, divide ? null : campo("estoque", "Quantas peças", { type: "number", inputmode: "numeric", min: 0, max: 99999, required: true }, { valor: String(x.estoque ?? 1) })),
            divide ? null : h("div", null, h("button", { class: "lk", type: "button", id: "a-dividir" }, "Tem tamanhos ou cores? Separe as peças")),
            h("div", { id: "a-envio", class: "pilha", style: "gap:1rem" }), h("div", { class: "campos par" }, prazo("Postagem (dias úteis)", "Contados do dia seguinte ao pagamento."))]
          : preco),
        novo || !rascunho ? null : h("p", { class: "dica", id: "a-falta" }),
        acoesEtapa(noAr ? "Salvar mudanças" : "Salvar", rascunho && B.banca.status !== "rascunho" && B.banca.status !== "ajuste" ? h("button", { class: "btn btn-linha", type: "button", id: "a-enviar" }, "Salvar e enviar para a conferência") : null),
        noAr ? h("p", { class: "medio pq" }, "Preço, envio, tamanhos, estoque e prazo mudam na hora. Texto e fotos passam pela equipe.") : null),
      novo ? null : h("aside", { class: "ao-lado gruda" }, h("div", { class: "caixa so-lado" }, h("p", { class: "medio pq", style: "margin-bottom:.8rem" }, "Como aparece na lista"), h("div", { id: "a-previa", inert: true })), h("div", { class: "m-acoes", style: "gap:1.5rem" }, h("a", { href: linkAnuncio(a.slug), target: "_blank" }, "Ver a página do anúncio"), h("a", { href: `#anuncio/novo/${a.id}` }, "Duplicar o anúncio"),
        h("button", { class: "lk", type: "button", onclick: () => dialogo("Apagar o anúncio?", h("p", null, `“${a.titulo}” sai do Mercado. Os pedidos já feitos continuam.`), { botao: "Apagar", cancelar: "Manter", perigo: true, enviar: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "apagar" }); toast("Anúncio apagado."); await depois("#anuncios"); } }) }, "Apagar o anúncio")))));
    vida();
    previa();
  };

  const guarda = (f) => { for (const [k, v] of new FormData(f)) if (typeof v === "string") x[k] = k === "inclui" ? linhas(v) : ["preco", "frete", "peso"].includes(k) ? valor(v) : v; };
  const vida = () => {
    const f = $("f-an");
    // Trocar o tipo muda as outras partes: redesenha e, se foi um toque, segue adiante.
    f.querySelector("[data-toque]")?.addEventListener("click", (e) => { toque = e.detail > 0; });
    for (const r of f.querySelectorAll("[name=tipo]")) r.addEventListener("change", () => { guarda(f); x.tipo = r.value; desenha(); lembrar(); alvo.querySelector("[name=tipo]:checked")?.focus({ preventScroll: true }); if (toque) setTimeout(() => { if (parte === "tipo") guia?.proximo(); }, 200); });
    // Ritual e roupa têm partes próprias: trocar para um deles, ou sair dele, redesenha as partes seguintes.
    const c0 = x.categoria, divideAgora = temOpcoes(x);
    $("categoria").addEventListener("change", () => { guarda(f); if (c0 !== x.categoria && (["rituais", "roupas"].some((c) => c === c0 || c === x.categoria) || divideAgora)) { desenha(); $("categoria").focus({ preventScroll: true }); } lembrar(); });
    const naLista = () => { const l = linhas($("inclui").value); for (const b of f.querySelectorAll("[data-item]")) b.setAttribute("aria-pressed", String(l.includes(b.dataset.item))); };
    for (const b of f.querySelectorAll("[data-item]")) b.addEventListener("click", () => {
      const c = $("inclui"), l = linhas(c.value), s = b.dataset.item;
      c.value = (l.includes(s) ? l.filter((y) => y !== s) : [...l, s]).join("\n");
      c.dispatchEvent(new Event("input", { bubbles: true }));
    });
    $("inclui").addEventListener("input", naLista);
    naLista();
    f.addEventListener("input", lembrar);
    fotos($("a-fotos"), imagens, 6, (y) => enviarFoto(B.banca.id, y), "Pôr foto", () => { lembrar(); opcoes(); });
    opcoes();
    // Separar por tamanho põe uma parte a mais no formulário, e abre nela; juntar volta ao preço.
    const divide = (sim, vai) => { guarda(f); x.dividir = sim; parte = vai; desenha(); lembrar(); };
    $("a-dividir")?.addEventListener("click", () => divide(true, "tamanhos"));
    $("a-juntar")?.addEventListener("click", () => divide(false, "preco"));
    if ($("a-arquivo")) desenhaArquivo();
    if ($("a-datas")) { for (const r of f.elements.quando) r.addEventListener("change", () => { marcadas = r.value === "datas"; if (marcadas && !datas.length) datas.push(""); desenhaDatas(); lembrar(); }); desenhaDatas(); }
    if ($("a-envio")) { desenhaEnvio(); cotacaoLigada().then((sim) => { if (sim && !comCep) { comCep = true; if ($("a-envio")) { guarda($("f-an")); desenhaEnvio(); } } }); }
    // Só a primeira abertura escolhe a parte; depois, a tela fica onde a pessoa estava.
    const abre = parte || inicio || (novo ? recuperado && x.tipo ? antes.parte || "texto" : modelo ? "texto" : "tipo" : (rascunho && parteQueFalta(comoEsta(), B)) || "texto");
    guia = emEtapas(f, { guiado: novo, inicio: abre, pula: modelo ? ["tipo", ...(x.inclui.length ? ["itens"] : [])] : [], aoMudar: (id) => { parte = id; if (novo && x.tipo && f.isConnected && (!modelo || x.titulo)) lembrar(); else falta(); } });
    ligar(f, () => salvar(f));
    $("a-enviar")?.addEventListener("click", () => {
      const envia = () => { enviarDepois = true; f.requestSubmit(); };
      guarda(f);
      // Com campo faltando, o formulário avisa primeiro; a foto fica para quando o resto estiver pronto.
      if (semFoto({ tipo: x.tipo, fotos: imagens }) && f.checkValidity()) pedirFoto([x], irParaFotos, envia); else envia();
    });
  };
  const opcoes = () => { const o = $("a-opcoes"); if (o) desenhaOpcoes(o, x, imagens, { mudou: lembrar, exige: rascunho }); };
  let enviarDepois = false;
  const desenhaArquivo = () => montar($("a-arquivo"), h("div", { class: "m-acoes" }, arq.caminho ? h("b", { class: "nome-arquivo" }, arq.nome) : null, h("label", { class: "btn btn-linha btn-pequeno sobe" }, arq.caminho ? "Trocar" : "Escolher arquivo", h("input", { type: "file", accept: ACEITA, "aria-label": "Escolher arquivo", onchange: async (e) => {
    const y = e.target.files[0], alvo = $("a-arquivo");
    if (!y) return;
    const anda = (n) => montar(alvo, h("div", { class: "subindo", role: "status" }, h("span", null, `Enviando ${y.name}, ${n}%. Fique nesta página até terminar.`), h("progress", { max: 100, value: n })));
    alvo.setAttribute("aria-busy", "true");
    anda(0);
    try { Object.assign(arq, await enviarArquivo(B.banca.id, y, anda)); toast("Arquivo guardado."); } catch (z) { toast(z.message, "erro"); }
    alvo.removeAttribute("aria-busy");
    if ($("a-arquivo")) desenhaArquivo();
    lembrar();
  } }))));
  /** Pelo CEP, o tamanho e o peso do pacote; num valor só, o valor. Anúncio novo já começa pelo CEP. */
  const desenhaEnvio = () => {
    const pelo = comCep && (x.envio ? x.envio === "cep" : novo && !modelo), origem = B.dados?.endereco?.cep;
    montar($("a-envio"), comCep ? h("fieldset", null, h("legend", null, "Envio"), escolhas("envio", [["cep", "O preço dos Correios", "Calculado pelo CEP de quem compra"], ["fixo", "Um valor só", "O mesmo para o Brasil todo"]], pelo ? "cep" : "fixo")) : null,
      pelo ? [h("div", { class: "campos par" }, seletor("tamanho", "Pacote fechado", { "": "Escolha", ...Object.fromEntries(Object.entries(CAIXAS).map(([k, [t]]) => [k, t])), outra: "Outra medida" }, x.tamanho ?? "", { required: true, "data-erro": "Escolha o tamanho do pacote." }),
          campo("peso", "Peso embalado (kg)", { inputmode: "decimal", maxlength: 6, required: true, placeholder: "0,5", autocomplete: "off" }, { valor: String(x.peso ?? "").replace(".", ",") })),
        x.tamanho === "outra" ? h("div", { class: "campos tres" }, [["m_c", "Comprimento"], ["m_l", "Largura"], ["m_a", "Altura"]].map(([k, t]) => campo(k, t, { type: "number", inputmode: "numeric", min: 1, max: 100, required: true }, { valor: String(x[k] ?? "") }))) : null,
        h("p", { class: "ajuda" }, x.tamanho === "outra" ? "Medidas em centímetros, já com a embalagem. " : "", origem ? `Sai do CEP ${mascaraCep(origem)}, o do seu endereço.` : "Sai do CEP do seu endereço, que você preenche em Seus dados.")]
      : h("div", { class: "campos par" }, campo("frete", "Envio (R$)", { inputmode: "decimal", maxlength: 8, required: true }, { valor: emTexto(x.frete ?? 0), ajuda: "O mesmo valor para o Brasil todo. 0 é envio grátis." })));
    for (const c of $("a-envio").querySelectorAll("[name=envio], [name=tamanho]")) c.addEventListener("change", () => {
      guarda($("f-an"));
      desenhaEnvio();
      lembrar();
      /** @type {HTMLElement | null} */ ($("a-envio").querySelector(c.type === "radio" ? "[name=envio]:checked" : "[name=tamanho]"))?.focus({ preventScroll: true });
    });
  };
  const desenhaDatas = () => montar($("a-datas"), marcadas ? [datas.map((d, i) => h("div", { class: "turno", style: "grid-template-columns:1fr auto" }, h("input", { type: "datetime-local", value: d, min: d && new Date(`${d}:00-03:00`) < new Date() ? null : paraCampo(Date.now()), "aria-label": `Data ${i + 1}, horário de Brasília`, oninput: (e) => { datas[i] = e.target.value; } }), h("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-label": `Tirar a data ${i + 1}`, onclick: () => { datas.splice(i, 1); desenhaDatas(); lembrar(); } }, "×"))),
    h("div", null, h("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => { datas.push(datas.at(-1) ? paraCampo(new Date(`${datas.at(-1)}:00-03:00`).getTime() + 7 * 864e5) : ""); desenhaDatas(); lembrar(); } }, datas.length ? "Pôr outra data" : "Pôr uma data")),
    h("p", { class: "medio pq" }, "Horário de Brasília. Quem compra escolhe uma das datas. Se são vários encontros, marque só o primeiro e diga os outros na descrição.")]
    : h("p", { class: "medio pq" }, B.horarios.length ? "Usa os horários que você já marcou na agenda." : "Você ainda não marcou os horários. Salve e vá à Agenda."));

  async function salvar(f) {
    const manda = enviarDepois;
    enviarDepois = false;
    guarda(f);
    const t = x.tipo, quais = t === "hora" && marcadas ? datas.filter(Boolean).map((d) => new Date(`${d}:00-03:00`).toISOString()) : [];
    if (t === "hora" && marcadas && !quais.length) guia?.ir("preco");
    if (t === "hora" && marcadas && !quais.length) throw new Error("Ponha pelo menos uma data.");
    if (!(Number(x.preco) >= 20)) throw new Error("O preço começa em R$ 20.");
    const pacote = t === "produto" && comCep && x.envio === "cep" ? pacoteDe(x) : null;
    const p = { tipo: t, categoria: x.categoria, titulo: x.titulo, resumo: x.resumo || frase(x.descricao), descricao: x.descricao, detalhe: x.detalhe ?? "", inclui: x.inclui, cuidado: t === "produto" ? x.cuidado ?? "" : "", pede: t === "produto" ? "" : x.pede ?? "", fotos: imagens, preco: String(x.preco),
      ...(t === "hora" ? { duracao_min: String(x.duracao_min), vagas: String(x.vagas), datas: quais } : {}), ...(t === "produto" ? { pacote, frete: String(x.frete || 0), ...(temOpcoes(x) ? { variantes: opcoesDe(x, imagens), medidas: medidasDe(x) } : { variantes: null, medidas: null, estoque: String(x.estoque ?? 1) }), prazo_dias: String(x.prazo_dias) } : {}), ...(t === "mensagem" ? { prazo_dias: String(x.prazo_dias) } : {}), ...(t === "arquivo" && arq.caminho ? { arquivo: arq.caminho, arquivo_nome: arq.nome } : {}) };
    const r = await rpc("anuncio_salvar", { p_id: a?.id ?? null, p });
    memoria.tirar(chave);
    let enviado = false;
    if (manda) try { await rpc("anuncio_enviar", { p_id: r.id }); enviado = true; } catch (e) { toast(e.message, "erro"); }
    if (r.alertas.length) dialogo("Confira antes de seguir", [h("p", null, "O texto tem pontos que a equipe costuma barrar:"), h("ul", { class: "regras" }, r.alertas.map((y) => h("li", null, y))), h("p", { class: "medio" }, "O anúncio foi salvo. Mudar isso agora evita ida e volta.")], { cancelar: "Entendi" });
    toast(enviado ? "Enviado. A equipe responde por e-mail." : r.em_revisao ? "Salvo. A mudança no texto vai para a equipe." : "Anúncio salvo.");
    await depois(["rascunho", "ajuste"].includes(B.banca.status) && !r.alertas.length ? "#inicio" : enviado ? "#anuncios" : `#anuncio/${r.id}/${parte || "texto"}`);
  }
  desenha();
}
