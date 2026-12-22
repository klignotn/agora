// @ts-check
// Os formulários de quem vende: a página da banca, os dados e a chave Pix, a agenda e o anúncio.
// O banco confere tudo de novo (banca_salvar, banca_dados_salvar, banca_horarios_salvar, anuncio_salvar).
import { ACEITA, campo, conta, dialogo, escolhas, ligar, mascaraCep, memoria, MOCK, preparar, reduzir, rpc, seletor, sessao, subir, toast, UFS } from "./mercado-base.js";
import { capa, categoria, CATEGORIAS, dataCurta, dia, diaISO, foto, h, linkAnuncio, montar, plural, reais, topoBanca } from "./mercado-vistas.js";
import { emBlocos, feriadosLivres } from "./feriados.js";

export const SITUACAO_ANUNCIO = { rascunho: ["Rascunho", "pede"], em_conferencia: ["Em conferência", ""], ajuste: ["Falta um ajuste", "pede"], no_ar: ["No ar", "bom"], pausado: ["Pausado", ""], recusado: ["Não aprovado", "ruim"], encerrado: ["Encerrado", ""] };
/** A versão de termos-do-vendedor.html que a pessoa aceita ao abrir a banca: a mesma de mercado_termos_versao() no banco. */
const VERSAO_TERMOS = "2026-12-22";
const dataVersao = (v) => v.split("-").reverse().join("/");
const link = (href, texto) => h("a", { href, target: "_blank" }, texto);
/** O contrato antes de a banca existir: o que mais importa, à vista, e o aceite. */
const aceite = () => h("fieldset", { class: "contrato" }, h("legend", null, "O combinado com a Ágora"),
  h("ul", { class: "regras" }, h("li", null, "A Ágora fica com 20% do preço de cada venda. Os outros 80% e o valor do envio são seus."),
    h("li", null, "O valor fica guardado até a pessoa receber. O repasse sai às sextas-feiras, por Pix."), h("li", null, "Quem compra tem 7 dias para desistir, por lei."),
    h("li", null, "Você responde pelo que vende, não promete resultado e não leva a compra para fora daqui.")),
  h("label", { class: "aceite" }, h("input", { type: "checkbox", name: "termos", id: "termos", required: true, "data-erro": "Para abrir a banca, leia e aceite os termos do vendedor." }),
    h("span", null, "Tenho 18 anos ou mais, li e aceito os ", link("/termos-do-vendedor.html", "Termos do vendedor"), " e as ", link("/regras-do-mercado.html", "Regras do Mercado"), ".")));
const linhas = (t) => String(t ?? "").split("\n").map((x) => x.replace(/^\s*[-•*]\s*/, "").trim()).filter(Boolean);
/** "1.200,50", "120,5" e "120.50" viram número; vazio vira "". */
const valor = (t) => { const x = String(t ?? "").replace(/[^\d.,]/g, ""); return !x ? "" : (x.includes(",") ? x.replace(/\./g, "").replace(",", ".") : /\.\d{3}$/.test(x) ? x.replace(/\./g, "") : x).replace(/\.(\d{2})\d+$/, ".$1"); };
const emTexto = (n) => n == null || n === "" ? "" : String(Number(n).toFixed(Number(n) % 1 ? 2 : 0)).replace(".", ",");
const uuid = () => crypto.randomUUID();

/** O mesmo que anuncio_falta() no banco: o que impede o envio para a conferência. */
export function faltaNoAnuncio(a, B) {
  if (a.descricao.length < 60) return "Descreva o anúncio em pelo menos algumas linhas.";
  if (!a.inclui?.length) return "Liste o que a pessoa recebe.";
  if (a.tipo === "produto" && !a.fotos?.length) return "Coloque pelo menos uma foto do produto.";
  if (a.tipo === "produto" && !a.estoque) return "Diga quantas peças você tem.";
  if (a.tipo === "arquivo" && !a.arquivo) return "Envie o arquivo que a pessoa vai baixar.";
  if (a.tipo === "hora" && a.datas?.length && !a.datas.some((d) => new Date(d) > new Date())) return "As datas marcadas já passaram.";
  if (a.tipo === "hora" && !a.datas?.length && !B.horarios.length) return "Marque os seus horários da semana.";
  return null;
}

// O que fotografar quando não há uma peça para mostrar.
const FOTO = { hora: "Você atendendo, a sua mesa ou o seu material, com luz do dia.", mensagem: "As suas cartas, as suas runas ou a mesa em que você trabalha, com luz do dia.", arquivo: "A capa ou uma página do arquivo." };
export const semFoto = (a) => a.tipo !== "produto" && !(a.revisao?.fotos ?? a.fotos ?? []).length;
/** Serviço e arquivo podem ir sem foto, mas ficam iguais aos outros da categoria: pergunta antes de enviar. */
export function pedirFoto(l, por, seguir) {
  const [a] = l, c = categoria(a.categoria), varios = l.length > 1;
  const d = dialogo(varios ? "Estes anúncios estão sem foto" : "Este anúncio está sem foto", [
    h("div", { class: "sem-foto" }, h("div", { class: "capa", style: `--c:${c?.cor}` }, capa({ categoria: a.categoria })),
      h("p", null, varios ? `${l.map((x) => `“${x.titulo}”`).join(", ")} aparecem na lista só com o desenho da categoria, como este, igual aos de outras bancas.` : `“${a.titulo}” aparece na lista com este desenho, igual aos outros de ${c?.nome}.`)),
    h("p", { class: "medio" }, h("b", null, "O que fotografar: "), FOTO[a.tipo][0].toLowerCase() + FOTO[a.tipo].slice(1)),
    h("div", null, h("button", { class: "lk", type: "button", onclick: () => { d.close(); seguir(); } }, "Enviar sem foto"))],
  { botao: "Pôr foto", enviar: () => { setTimeout(por); } });
}

/** Os feriados em que a banca aparece livre, para bloquear de uma vez. "Vou atender" fica guardado neste aparelho. */
export function lembreteFeriados(B, depois) {
  const chave = `agora:mercado:feriados:${B.banca.id}`, vai = memoria.ler(chave) ?? [], l = feriadosLivres(B, diaISO(Date.now()), vai);
  if (!l.length) return null;
  const atende = (dias) => memoria.por(chave, [...vai, ...dias].slice(-40));
  const marcados = (d) => B.pedidos.filter((k) => k.status === "pago" && k.inicio && diaISO(k.inicio) === d).length;
  return h("section", { class: "caixa", style: "max-width:46rem" }, h("form", { class: "pilha", onsubmit: async (e) => {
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
  h("div", { class: "pilha", style: "gap:.7rem" }, l.map((x) => { const n = marcados(x.dia); return h("label", { class: "aceite" }, h("input", { type: "checkbox", value: x.dia, checked: true }),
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
    andamento ? h("div", { class: "enviando", role: "status" }, andamento) : lista.length < max ? h("label", null, rotulo, h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: max > 1, "aria-label": rotulo, onchange: async (e) => {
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
const desenhos = (nome, valor, classe, por = "arte") => h("div", { class: `desenhos ${classe}`, id: `b-${nome}` }, CATEGORIAS.map((c) => h("label", null,
  h("input", { type: "radio", name: nome, value: c[por], checked: c[por] === valor, required: true, "data-erro": "Escolha o que você mais oferece." }),
  h("img", { src: `/img/mercado/${c.arte}.svg`, alt: por === "arte" ? c.nome : "", width: 400, height: 300 }), por === "slug" ? h("span", null, c.nome) : null)));

export function formBanca(alvo, B, depois) {
  // Antes do primeiro "Continuar" nada foi para o servidor: o texto fica neste aparelho.
  const chave = "agora:mercado:rascunho:banca", antes = B || MOCK ? null : memoria.ler(chave);
  const b = B ? { ...B.banca, ...B.banca.revisao } : antes && Date.now() - antes.em < 7 * 864e5 ? antes.v : {}, noAr = B && ["no_ar", "pausada"].includes(B.banca.status);
  const foto1 = [b.foto].filter(Boolean), fotoCapa = [b.foto_capa].filter(Boolean), amostra = h("div", { class: "previa-topo", id: "b-previa", role: "img", "aria-label": "Prévia do alto da sua página", hidden: true });
  montar(alvo, B?.banca.revisao ? h("div", { class: "faixa" }, "A sua última mudança está em conferência. A versão anterior continua no ar.") : null,
    h("form", { class: "pilha", style: "max-width:46rem" },
      B ? [h("div", null, h("h2", null, "Retrato e capa"), h("p", { class: "medio" }, "É assim que a sua página abre.")), amostra,
        seletor("categoria", "O que você mais oferece", Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nome])), b.categoria, { ajuda: "Ao trocar, os desenhos que você não mexeu acompanham." }),
        h("fieldset", null, h("legend", null, "Retrato"), h("p", { class: "ajuda" }, "Um desenho, ou uma foto do seu rosto, ateliê ou marca."), desenhos("retrato", b.retrato, "redondos"), h("div", { class: "fotos-form", id: "b-foto" })),
        h("fieldset", null, h("legend", null, "Capa"), h("p", { class: "ajuda" }, "Um desenho, ou uma foto larga: ela aparece como uma faixa."), desenhos("capa", b.capa, ""), h("div", { class: "fotos-form", id: "b-foto-capa" })),
        h("h2", { style: "margin-top:1rem" }, "Quem é você")] : null,
      h("div", { class: "campos" },
        campo("nome", "Nome da banca", { minlength: 2, maxlength: 80, required: true, autocomplete: "organization" }, { valor: b.nome ?? "", ajuda: "O seu nome ou o do seu ateliê." }), campo("oficio", "O que você faz", { minlength: 3, maxlength: 60, required: true, placeholder: "Taróloga, astrólogo, velas artesanais" }, { valor: b.oficio ?? "" }),
        campo("cidade", "Cidade", { minlength: 2, maxlength: 80, required: true, autocomplete: "address-level2" }, { valor: b.cidade ?? "" }), seletor("uf", "Estado", UFS, b.uf ?? "", { required: true, autocomplete: "address-level1" })),
      B ? null : [h("fieldset", null, h("legend", null, "O que você mais oferece"), h("p", { class: "ajuda" }, "O desenho já vira o seu retrato e a capa da sua página. Depois você troca por outro ou por fotos suas."), desenhos("categoria", b.categoria, "com-nome", "slug")), amostra],
      campo("bio", "Quem é você e como trabalha", { rows: 6, minlength: 40, maxlength: 1500, required: true }, { tag: "textarea", valor: b.bio ?? "", ajuda: "Há quanto tempo, com o quê e como é um atendimento ou uma peça sua. Sem telefone, links ou redes sociais: quem compra fala com você por aqui." }),
      B ? campo("destaques", "Destaques, um por linha (opcional)", { rows: 3, maxlength: 300 }, { tag: "textarea", valor: (b.destaques ?? []).join("\n"), ajuda: "Até 5. Exemplos: Feito à mão; Atende à noite; Baralho de Marselha." }) : null,
      B ? null : aceite(),
      pe(B ? "Salvar" : "Criar a minha banca", noAr ? h("span", { class: "medio pq" }, "Nome, texto e fotos novas passam pela equipe antes de trocar. Os desenhos trocam na hora.") : null)),
    noAr ? h("section", { class: "caixa pilha" }, h("h3", null, "Férias ou agenda cheia"), h("p", { class: "medio" }, "Pausar esconde o botão de compra. Os pedidos já feitos continuam."), h("div", null, h("button", { class: "btn btn-linha", type: "button", onclick: () => dialogo("Pausar as vendas", campo("ate", "Voltar sozinha depois de (opcional)", { type: "date" }), { botao: "Pausar", enviar: async (v) => { await rpc("banca_pausar", { p_sim: true, p_ate: v.ate || null }); toast("Vendas pausadas."); await depois("#inicio"); } }) }, "Pausar as vendas"))) : null);
  const form = alvo.querySelector("form"), quadro = $("b-previa");
  let visto = "";
  const previa = () => {
    const v = Object.fromEntries(new FormData(form)), arte = categoria(v.categoria)?.arte;
    const p = { nome: String(v.nome).trim() || "O nome da sua banca", oficio: v.oficio, cidade: v.cidade, uf: v.uf, retrato: v.retrato ?? arte, capa: v.capa ?? arte, foto: foto1[0], foto_capa: fotoCapa[0] };
    const igual = JSON.stringify(p);
    if (!p.capa || igual === visto) return;
    visto = igual;
    quadro.hidden = false;
    montar(quadro, topoBanca(p, "p"));
  };
  form.addEventListener("input", previa);
  if (B) {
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
  ligar(form, async (v) => {
    await rpc("banca_salvar", { p: { nome: v.nome, oficio: v.oficio, cidade: v.cidade, uf: v.uf, bio: v.bio, categoria: v.categoria, ...(B ? { destaques: linhas(v.destaques), retrato: v.retrato, capa: v.capa, foto: foto1[0] ?? "", foto_capa: fotoCapa[0] ?? "" } : { termos: v.termos ? VERSAO_TERMOS : "" }) } });
    if (!B) memoria.tirar(chave);
    toast(!B ? "A sua banca foi criada." : noAr ? "Salvo. O que mudou no texto vai para a equipe." : "Salvo.");
    await depois(B ? null : "#inicio");
  });
}

// ---------- Dados e Pix ----------

const PIX = { CPF: "O meu CPF", CNPJ: "O CNPJ da banca", EMAIL: "E-mail", PHONE: "Celular", EVP: "Chave aleatória" };
export function formDados(alvo, B, depois) {
  const d = B.dados ?? {}, e = d.endereco ?? {}, travado = Boolean(B.dados && B.banca.aprovada_em);
  montar(alvo, h("form", { class: "pilha", style: "max-width:46rem" }, h("div", null, h("h2", null, "Dados de quem vende"), h("p", { class: "medio" }, "A lei pede que a loja virtual mostre quem vende. O nome, o CPF ou CNPJ e o endereço aparecem para quem compra. O telefone e a chave Pix, só para a equipe.")),
    h("div", { class: "campos" }, campo("nome_legal", "Nome completo ou razão social", { minlength: 5, maxlength: 160, required: true, autocomplete: "name" }, { classe: "t", valor: d.nome_legal ?? "" }),
      campo("documento", "CPF ou CNPJ", { maxlength: 18, minlength: 11, required: true, readonly: travado, autocomplete: "off" }, { valor: d.documento ?? "", ajuda: travado ? "Para trocar, fale com a equipe." : "" }), campo("nascimento", "Data de nascimento", { type: "date" }, { valor: d.nascimento ?? "", ajuda: "Só para CPF. É preciso ter 18 anos." }),
      campo("telefone", "Celular com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", minlength: 10, maxlength: 20, required: true }, { valor: d.telefone ?? "" }), campo("cep", "CEP", { inputmode: "numeric", minlength: 9, maxlength: 9, required: true, autocomplete: "postal-code" }, { valor: mascaraCep(e.cep ?? "") }),
      campo("rua", "Rua", { minlength: 3, maxlength: 120, required: true, autocomplete: "address-line1" }, { classe: "t", valor: e.rua ?? "" }), campo("numero", "Número", { maxlength: 20, required: true }, { valor: e.numero ?? "" }), campo("complemento", "Complemento (opcional)", { maxlength: 60 }, { valor: e.complemento ?? "" }),
      campo("bairro", "Bairro", { maxlength: 80, required: true }, { valor: e.bairro ?? "" }), campo("cidade", "Cidade", { minlength: 2, maxlength: 80, required: true }, { valor: e.cidade ?? B.banca.cidade ?? "" }), seletor("uf", "Estado", UFS, e.uf ?? B.banca.uf ?? "", { required: true })),
    campo("links", "Onde a equipe pode ver o seu trabalho", { rows: 3, maxlength: 600 }, { tag: "textarea", valor: d.links ?? "", ajuda: "Instagram, site ou outra loja. Só a equipe vê, para conferir." }),
    h("div", null, h("h2", null, "Para onde vai o seu dinheiro"), h("p", { class: "medio" }, "A conta precisa estar no mesmo nome dos dados acima. Repasse toda sexta-feira por Pix.")),
    h("div", { class: "campos" }, seletor("pix_tipo", "Tipo da chave Pix", PIX, d.pix_tipo ?? "CPF"), campo("pix_chave", "Chave Pix", { maxlength: 140, autocomplete: "off", autocapitalize: "off", spellcheck: "false" }, { valor: ["CPF", "CNPJ"].includes(d.pix_tipo) ? "" : d.pix_chave ?? "" })),
    B.dados ? h("p", { class: "medio pq" }, d.pix_conferido_em ? "Trocar a chave segura o próximo repasse até a equipe conferir a nova." : "A chave está em conferência.") : null,
    pe("Salvar"), h("p", { class: "medio pq" }, `Você aceitou os `, link("/termos-do-vendedor.html", "Termos do vendedor"), ` em ${dataCurta(B.banca.termos_em)} (versão de ${dataVersao(B.banca.termos_versao)}).`)));
  const f = alvo.querySelector("form"), tipo = f.elements.pix_tipo, chave = $("pix_chave").closest(".campo");
  const ajusta = () => { const proprio = ["CPF", "CNPJ"].includes(tipo.value); chave.hidden = proprio; f.elements.pix_chave.required = !proprio; };
  tipo.addEventListener("change", ajusta);
  ajusta();
  f.elements.cep.addEventListener("input", (x) => { x.target.value = mascaraCep(x.target.value); });
  ligar(f, async (v) => {
    await rpc("banca_dados_salvar", { p: { nome_legal: v.nome_legal, documento: v.documento, nascimento: v.nascimento, telefone: v.telefone, links: v.links, pix_tipo: v.pix_tipo, pix_chave: ["CPF", "CNPJ"].includes(v.pix_tipo) ? v.documento : v.pix_chave,
      endereco: { cep: v.cep.replace(/\D/g, ""), rua: v.rua, numero: v.numero, complemento: v.complemento, bairro: v.bairro, cidade: v.cidade, uf: v.uf } } });
    toast("Dados salvos.");
    await depois(["rascunho", "ajuste"].includes(B.banca.status) ? "#inicio" : null);
  });
}

// ---------- Agenda ----------

const DIAS = { 1: "Segunda", 2: "Terça", 3: "Quarta", 4: "Quinta", 5: "Sexta", 6: "Sábado", 0: "Domingo" };
const ordem = (x) => (Number(x.dia) || 7) * 10000 + Number(x.inicio.replace(":", ""));
export function formAgenda(alvo, B, depois) {
  const turnos = B.horarios.map((x) => ({ ...x })), b = B.banca, hoje = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);
  montar(alvo, lembreteFeriados(B, depois), h("form", { class: "pilha", id: "f-agenda", style: "max-width:46rem" }, h("div", null, h("h2", null, "Horários da semana"), h("p", { class: "medio" }, "Quando você atende por vídeo. O site divide em horários do tamanho de cada anúncio e tira os que já foram vendidos. Horário de Brasília.")),
    h("div", { class: "turnos", id: "turnos" }), h("div", { class: "m-acoes" }, h("button", { class: "btn btn-linha btn-pequeno", type: "button", id: "mais-turno" }, "Pôr um horário"), h("button", { class: "btn btn-linha btn-pequeno", type: "button", id: "copiar-turno" }, "Repetir a segunda até sexta")),
    h("div", { class: "campos" }, seletor("intervalo_min", "Descanso entre atendimentos", { 0: "Nenhum", 10: "10 minutos", 15: "15 minutos", 30: "30 minutos", 60: "1 hora" }, b.intervalo_min ?? 15), seletor("antecedencia_h", "Aceitar marcação até", { 2: "2 horas antes", 6: "6 horas antes", 12: "12 horas antes", 24: "1 dia antes", 48: "2 dias antes", 72: "3 dias antes" }, b.antecedencia_h ?? 12),
      campo("sala_url", "Sala de vídeo fixa (opcional)", { type: "url", maxlength: 240, placeholder: "https://meet.google.com/…", "data-erro": "O link começa com https://" }, { classe: "t", valor: b.sala_url ?? "", ajuda: "Se usar sempre a mesma sala, o link entra sozinho em cada pedido." })), pe("Salvar a agenda")),
    h("section", { class: "pilha", style: "max-width:46rem" }, h("h2", null, "Dias sem atender"), B.bloqueios.length ? h("ul", { class: "linhas" }, B.bloqueios.map((x) => h("li", null, h("span", null, x.de === x.ate ? dataCurta(`${x.de}T12:00:00-03:00`) : `De ${dataCurta(`${x.de}T12:00:00-03:00`)} a ${dataCurta(`${x.ate}T12:00:00-03:00`)}`),
      h("button", { class: "btn btn-linha btn-pequeno", type: "button", onclick: async () => { await rpc("banca_bloquear", { p_de: null, p_ate: null, p_apagar: x.id }); await depois(); } }, "Tirar")))) : h("p", { class: "medio" }, "Feriado, viagem ou descanso: bloqueie aqui e ninguém marca."),
      h("form", { class: "campos", id: "f-bloqueio" }, campo("de", "Do dia", { type: "date", min: hoje, required: true }), campo("ate", "Até o dia", { type: "date", min: hoje }), h("p", { class: "aviso-form t", role: "alert" }), h("div", { class: "t" }, h("button", { class: "btn btn-linha", type: "submit" }, "Bloquear")))));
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
const VENDE = { hora: ["Por vídeo, com hora", "Consulta, aula ou turma"], mensagem: ["Por áudio, texto ou PDF", "Você responde no seu tempo"], produto: ["Produto físico", "Você envia pelos Correios"], arquivo: ["Arquivo digital", "A pessoa baixa ao pagar"] };
const EXEMPLO = { hora: "60 minutos por vídeo\nFoto da tiragem\nResumo por escrito", mensagem: "Áudio de 15 minutos\nFoto das cartas", produto: "Vela de 220 g\nPires de cerâmica", arquivo: "PDF de 48 páginas\nVersão para imprimir" };
const paraCampo = (iso) => new Date(new Date(iso).getTime() - 3 * 36e5).toISOString().slice(0, 16);

export const irParaFotos = () => { $("a-fotos")?.closest("fieldset").scrollIntoView({ block: "center" }); $("a-fotos")?.querySelector("input")?.focus({ preventScroll: true }); };
export function formAnuncio(alvo, B, a, depois) {
  const novo = !a, x = { categoria: B.banca.categoria, inclui: [], fotos: [], datas: [], tipo: "", vagas: 1, duracao_min: 60, prazo_dias: 3, frete: 0, ...a, ...a?.revisao }, noAr = a && ["no_ar", "pausado"].includes(a.status), rascunho = novo || ["rascunho", "ajuste", "recusado"].includes(a.status);
  const imagens = [...x.fotos], datas = x.datas.map(paraCampo), arq = { caminho: x.arquivo ?? null, nome: x.arquivo_nome ?? null };
  let marcadas = datas.length > 0;
  // O que ainda não foi salvo fica neste aparelho: a câmera, uma ligação ou um toque errado não apagam o texto.
  const chave = `agora:mercado:rascunho:${B.banca.id}:${a?.id ?? "novo"}`, antes = MOCK ? null : memoria.ler(chave), recuperado = antes && Date.now() - antes.em < 7 * 864e5;
  if (recuperado) { Object.assign(x, antes.x); imagens.splice(0, 9, ...antes.imagens); datas.splice(0, 99, ...antes.datas); marcadas = antes.marcadas; Object.assign(arq, antes.arq); }
  const lembrar = () => { const f = $("f-an"); if (!f) return; guarda(f); if (!MOCK) memoria.por(chave, { em: Date.now(), x, imagens, datas, marcadas, arq }); falta(); };
  const falta = () => {
    const p = $("a-falta"), t = p && (x.tipo === "hora" && marcadas && !datas.some(Boolean) ? "Ponha pelo menos uma data." : null) || p && faltaNoAnuncio({ ...x, descricao: x.descricao ?? "", fotos: imagens, arquivo: arq.caminho, datas: marcadas ? datas.filter(Boolean) : [], estoque: Number(x.estoque) }, B);
    if (p) { p.hidden = !t; montar(p, h("b", null, "Falta para enviar. "), t ?? ""); }
  };

  const desenha = () => {
    const t = x.tipo;
    montar(alvo, h("div", { class: "m-cab", style: "margin:0" }, h("h2", null, novo ? "Criar anúncio" : a.titulo), h("a", { href: "#anuncios" }, "Todos os anúncios")),
      a?.nota_equipe && !a.revisao ? h("div", { class: "dica" }, h("b", null, noAr ? "A mudança não entrou" : "A equipe pediu"), h("p", null, a.nota_equipe),
        noAr ? h("button", { class: "lk", type: "button", onclick: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "desfazer" }); await depois(); } }, "Entendi, deixar como está") : null) : null, a?.revisao ? h("div", { class: "faixa" }, h("p", null, "Esta mudança está em conferência. A versão anterior continua no ar."), h("button", { class: "lk", type: "button", onclick: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "desfazer" }); toast("Mudança desfeita."); await depois(); } }, "Desfazer a mudança")) : null,
      recuperado ? h("div", { class: "faixa" }, h("p", null, "Recuperamos o que você tinha escrito e não salvou."), h("button", { class: "lk", type: "button", onclick: () => { memoria.tirar(chave); formAnuncio(alvo, B, a, depois); } }, "Descartar")) : null,
      a?.status === "em_conferencia" ? h("div", { class: "faixa" }, "Este anúncio está com a equipe. A resposta chega por e-mail em até 2 dias úteis.") : null,
      h("form", { class: "dois", id: "f-an" }, h("div", { class: "pilha" },
        h("fieldset", { disabled: !rascunho }, h("legend", null, "O que você vai vender"), escolhas("tipo", Object.entries(VENDE).map(([k, [nome, como]]) => [k, nome, como]), t)),
        !t ? h("p", { class: "medio" }, "Escolha uma opção para continuar.") : [
          h("div", { class: "campos" }, campo("titulo", "Título", { minlength: 5, maxlength: 80, required: true, placeholder: t === "produto" ? "Vela de lua cheia" : "Mapa astral comentado" }, { classe: "t", valor: x.titulo ?? "" }), seletor("categoria", "Categoria", { "": "Escolha", ...Object.fromEntries(CATEGORIAS.map((c) => [c.slug, c.nome])) }, x.categoria ?? "", { required: true }),
            campo("detalhe", "Detalhe curto (opcional)", { maxlength: 60, placeholder: t === "produto" ? "Cera de abelha, 220 g" : t === "arquivo" ? "PDF de 48 páginas" : "" }, { valor: x.detalhe ?? "" })),
          campo("resumo", "Em uma frase", { maxlength: 160, minlength: 10, required: true }, { valor: x.resumo ?? "", ajuda: "É o que aparece no Google, embaixo do título." }),
          campo("descricao", "Descrição", { rows: 8, minlength: 60, maxlength: 4000, required: true }, { tag: "textarea", valor: x.descricao ?? "", ajuda: "Conte para quem é, como acontece e o que esperar. Não prometa cura, resultado nem data: a equipe não aprova. Sem telefone, links ou redes sociais." }),
          campo("inclui", "O que a pessoa recebe, um item por linha", { rows: 4, required: true, maxlength: 900, placeholder: EXEMPLO[t] }, { tag: "textarea", valor: x.inclui.join("\n") }),
          t === "produto" ? null : campo("pede", "O que você precisa saber de quem compra (opcional)", { maxlength: 160, placeholder: "Data, hora e cidade de nascimento" }, { valor: x.pede ?? "", ajuda: "Aparece na compra. A resposta chega junto com o pedido." }),
          t === "produto" ? campo("cuidado", "Cuidados com o uso (opcional)", { maxlength: 300, placeholder: "Nunca deixe a vela acesa sem ninguém por perto." }, { valor: x.cuidado ?? "" }) : null,
          h("fieldset", null, h("legend", null, t === "produto" ? "Fotos da peça (de 1 a 6)" : "Fotos do seu trabalho (até 6)"), h("div", { class: "fotos-form", id: "a-fotos" }), h("p", { class: "ajuda" }, t === "produto" ? "Fotos suas, com luz do dia e fundo simples. A primeira é a capa." : `${FOTO[t]} Sem foto, o anúncio fica com o mesmo desenho dos outros da categoria.`)),
          t === "arquivo" ? h("fieldset", null, h("legend", null, "O arquivo que a pessoa baixa"), h("div", { id: "a-arquivo" }), h("p", { class: "ajuda" }, "PDF, EPUB, ZIP, áudio ou imagem, até 50 MB. Só quem pagou consegue baixar.")) : null]),
      t ? h("aside", { class: "caixa pilha gruda" }, h("h3", null, "Preço e entrega"), campo("preco", "Preço (R$)", { inputmode: "decimal", required: true, maxlength: 10, autocomplete: "off" }, { valor: emTexto(x.preco), ajuda: "De R$ 20 a R$ 20.000." }), h("p", { id: "a-recebe", role: "status" }),
        t === "hora" ? [seletor("duracao_min", "Duração", { 15: "15 minutos", 30: "30 minutos", 45: "45 minutos", 60: "1 hora", 75: "1h15", 90: "1h30", 120: "2 horas", 150: "2h30", 180: "3 horas", 240: "4 horas", 360: "6 horas", 480: "8 horas" }, x.duracao_min ?? 60),
          campo("vagas", "Vagas por horário", { type: "number", min: 1, max: 200, required: true }, { valor: String(x.vagas ?? 1), ajuda: "1 é atendimento individual. Mais de 1 vira turma." }),
          h("fieldset", null, h("legend", null, "Quando"), escolhas("quando", [["semana", "Nos meus horários", "Os da agenda da semana"], ["datas", "Em datas marcadas", "Turmas e encontros"]], marcadas ? "datas" : "semana"), h("div", { id: "a-datas", class: "pilha", style: "gap:.5rem;margin-top:.75rem" }))] : null,
        t === "mensagem" ? campo("prazo_dias", "Entrega em até quantos dias", { type: "number", min: 1, max: 60, required: true }, { valor: String(x.prazo_dias || 3), ajuda: "Contados do pagamento, com fim de semana. Atraso baixa a sua posição." }) : null,
        t === "produto" ? [campo("frete", "Envio (R$)", { inputmode: "decimal", maxlength: 8, required: true }, { valor: emTexto(x.frete ?? 0), ajuda: "Valor único para o Brasil todo. Ponha 0 se já está no preço. Este valor é todo seu, sem comissão." }), campo("estoque", "Quantas peças você tem", { type: "number", min: 0, max: 99999, required: true }, { valor: String(x.estoque ?? 1) }), campo("prazo_dias", "Posta em até quantos dias", { type: "number", min: 1, max: 60, required: true }, { valor: String(x.prazo_dias || 3), ajuda: "Contados do pagamento, com fim de semana." })] : null,
        novo || !rascunho ? null : h("p", { class: "dica", id: "a-falta" }),
        h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn btn-largo", type: "submit", value: "salvar" }, noAr ? "Salvar mudanças" : rascunho ? "Salvar" : "Salvar mudanças"),
        rascunho && B.banca.status !== "rascunho" && B.banca.status !== "ajuste" ? h("button", { class: "btn btn-linha btn-largo", type: "button", id: "a-enviar" }, "Salvar e enviar para a conferência") : null,
        noAr ? h("p", { class: "medio pq" }, "Preço, envio, estoque e prazo mudam na hora. Texto e fotos passam pela equipe.") : null,
        novo ? null : h("a", { href: linkAnuncio(a.slug), target: "_blank" }, "Ver como fica"),
        novo ? null : h("button", { class: "lk", type: "button", onclick: () => dialogo("Apagar o anúncio?", h("p", null, `“${a.titulo}” sai do Mercado. Os pedidos já feitos continuam.`), { botao: "Apagar", cancelar: "Manter", perigo: true, enviar: async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: "apagar" }); toast("Anúncio apagado."); await depois("#anuncios"); } }) }, "Apagar o anúncio")) : null));
    vida();
  };

  const guarda = (f) => { for (const [k, v] of new FormData(f)) if (typeof v === "string") x[k] = k === "inclui" ? linhas(v) : k === "preco" || k === "frete" ? valor(v) : v; };
  const vida = () => {
    const f = $("f-an");
    for (const r of f.elements.tipo) r.addEventListener("change", () => { guarda(f); x.tipo = r.value; desenha(); });
    if (!x.tipo) return;
    f.addEventListener("input", lembrar);
    fotos($("a-fotos"), imagens, 6, (y) => enviarFoto(B.banca.id, y), "Pôr foto", lembrar);
    const recebe = () => { const p = Number(valor(f.elements.preco.value)) || 0; montar($("a-recebe"), p ? ["Você recebe ", h("b", null, reais(Math.round(p * 80) / 100)), " por venda."] : "Você recebe 80% de cada venda."); };
    f.elements.preco.addEventListener("input", recebe);
    recebe();
    if ($("a-arquivo")) desenhaArquivo();
    if ($("a-datas")) { for (const r of f.elements.quando) r.addEventListener("change", () => { marcadas = r.value === "datas"; if (marcadas && !datas.length) datas.push(""); desenhaDatas(); lembrar(); }); desenhaDatas(); }
    falta();
    ligar(f, () => salvar(f));
    $("a-enviar")?.addEventListener("click", () => {
      const envia = () => { enviarDepois = true; f.requestSubmit(); };
      guarda(f);
      // Com campo faltando, o formulário avisa primeiro; a foto fica para quando o resto estiver pronto.
      if (semFoto({ tipo: x.tipo, fotos: imagens }) && f.checkValidity()) pedirFoto([x], irParaFotos, envia); else envia();
    });
  };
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
  const desenhaDatas = () => montar($("a-datas"), marcadas ? [datas.map((d, i) => h("div", { class: "turno", style: "grid-template-columns:1fr auto" }, h("input", { type: "datetime-local", value: d, min: d && new Date(`${d}:00-03:00`) < new Date() ? null : paraCampo(Date.now()), "aria-label": `Data ${i + 1}, horário de Brasília`, oninput: (e) => { datas[i] = e.target.value; } }), h("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-label": `Tirar a data ${i + 1}`, onclick: () => { datas.splice(i, 1); desenhaDatas(); lembrar(); } }, "×"))),
    h("div", null, h("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => { datas.push(datas.at(-1) ? paraCampo(new Date(`${datas.at(-1)}:00-03:00`).getTime() + 7 * 864e5) : ""); desenhaDatas(); lembrar(); } }, datas.length ? "Pôr outra data" : "Pôr uma data")),
    h("p", { class: "medio pq" }, "Horário de Brasília. Quem compra escolhe uma das datas. Se são vários encontros, marque só o primeiro e diga os outros na descrição.")]
    : h("p", { class: "medio pq" }, B.horarios.length ? "Usa os horários que você já marcou na agenda." : "Você ainda não marcou os horários. Salve e vá à Agenda."));

  async function salvar(f) {
    const manda = enviarDepois;
    enviarDepois = false;
    guarda(f);
    const t = x.tipo, quais = t === "hora" && marcadas ? datas.filter(Boolean).map((d) => new Date(`${d}:00-03:00`).toISOString()) : [];
    if (t === "hora" && marcadas && !quais.length) throw new Error("Ponha pelo menos uma data.");
    if (!(Number(x.preco) >= 20)) throw new Error("O preço começa em R$ 20.");
    const p = { tipo: t, categoria: x.categoria, titulo: x.titulo, resumo: x.resumo, descricao: x.descricao, detalhe: x.detalhe ?? "", inclui: x.inclui, cuidado: t === "produto" ? x.cuidado ?? "" : "", pede: t === "produto" ? "" : x.pede ?? "", fotos: imagens, preco: String(x.preco),
      ...(t === "hora" ? { duracao_min: String(x.duracao_min), vagas: String(x.vagas), datas: quais } : {}), ...(t === "produto" ? { frete: String(x.frete || 0), estoque: String(x.estoque), prazo_dias: String(x.prazo_dias) } : {}), ...(t === "mensagem" ? { prazo_dias: String(x.prazo_dias) } : {}), ...(t === "arquivo" && arq.caminho ? { arquivo: arq.caminho, arquivo_nome: arq.nome } : {}) };
    const r = await rpc("anuncio_salvar", { p_id: a?.id ?? null, p });
    memoria.tirar(chave);
    let enviado = false;
    if (manda) try { await rpc("anuncio_enviar", { p_id: r.id }); enviado = true; } catch (e) { toast(e.message, "erro"); }
    if (r.alertas.length) dialogo("Confira antes de seguir", [h("p", null, "O texto tem pontos que a equipe costuma barrar:"), h("ul", { class: "regras" }, r.alertas.map((y) => h("li", null, y))), h("p", { class: "medio" }, "O anúncio foi salvo. Mudar isso agora evita ida e volta.")], { cancelar: "Entendi" });
    toast(enviado ? "Enviado. A equipe responde por e-mail." : r.em_revisao ? "Salvo. A mudança no texto vai para a equipe." : "Anúncio salvo.");
    await depois(["rascunho", "ajuste"].includes(B.banca.status) && !r.alertas.length ? "#inicio" : enviado ? "#anuncios" : `#anuncio/${r.id}`);
  }
  desenha();
}
