// @ts-check
// Finalizar a compra (comprar.html?a=<anúncio>&i=<horário>&n=<quantidade>&s=<cor e tamanho>). Preço e horário são
// conferidos de novo no servidor; daqui saem só os dados de quem compra.
import { cabecalho, campo, CEP, escolhas, funcao, ligar, mascaraCep, mascaraCpf, memoria, MOCK, rpc, seletor, temConta, UFS } from "./mercado-base.js";
import { capa, chegaEm, comoChega, h, linkAnuncio, montar, nomeDaEscolha, quando, reais, SEM_ENTREGA } from "./mercado-vistas.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
const p = new URLSearchParams(location.search);
const slug = p.get("a") ?? "", inicio = p.get("i"), sku = p.get("s") ?? undefined, n = Math.max(1, Math.min(20, Number(p.get("n")) || 1));
const mock = MOCK ? "?mock=1" : "";

const aviso = (titulo, texto, volta = "/mercado") => montar(app, h("div", { class: "m-larg m-sec" }, h("div", { class: "vazio" }, h("h1", null, titulo), h("p", null, texto), h("a", { class: "btn", href: volta }, volta === "/mercado" ? "Ir para o Mercado" : "Voltar ao anúncio"))));

function tela(a, eu) {
  const qtd = a.tipo === "produto" ? n : 1, itens = a.preco * qtd;
  // Pelo CEP, o envio só tem valor depois que a pessoa diz para onde vai; antes disso, o total é sem ele.
  /** @type {any} */ let envio = null;
  const valorDoEnvio = () => a.tipo !== "produto" ? 0 : a.por_cep ? envio?.preco ?? 0 : Number(a.frete);
  const soma = () => `${reais(itens + valorDoEnvio())}${a.por_cep && !envio ? " + envio" : ""}`;
  const total = () => h("span", { "data-total": "" }, soma());
  const doEnvio = () => a.por_cep ? envio ? reais(envio.preco) : "Pelo seu CEP" : Number(a.frete) ? reais(a.frete) : "Incluído";
  const c = eu?.endereco ?? {};
  montar(app, h("div", { class: "m-larg m-sec" }, h("h1", null, "Finalizar a compra"), temConta ? null : h("p", { class: "medio" }, "Não precisa criar conta. O link do pedido chega no seu e-mail."),
    h("p", { class: "medio so-fino" }, `${a.titulo}, com ${a.quem.nome}${inicio && a.tipo === "hora" ? `, ${quando(inicio, true)}` : ""}. Total: `, total(), "."),
    h("form", { class: "dois", style: "margin-top:1.5rem" },
      h("div", { class: "pilha" },
        h("div", { class: "campos" },
          campo("nome", "Nome completo", { autocomplete: "name", minlength: 5, maxlength: 120, required: true }, { classe: "t", valor: eu?.name ?? "" }),
          campo("email", "E-mail", { type: "email", autocomplete: "email", maxlength: 160, required: true, readonly: Boolean(eu?.email) }, { valor: eu?.email ?? "", ajuda: eu ? "O e-mail da sua conta." : "É por ele que você abre o pedido." }),
          eu?.cadastro ? null : campo("cpf", "CPF", { inputmode: "numeric", maxlength: 14, required: true, autocomplete: "off", "data-erro": "Confira o CPF." }, { ajuda: a.encomenda ? "Para a cobrança e para o envio." : temConta ? "Só na primeira compra, para o Asaas emitir a cobrança." : "Só para o Asaas emitir a cobrança." })),
        a.tipo === "produto" ? h("section", { class: "pilha" }, h("h2", null, "Onde entregar"), h("div", { class: "campos" },
          campo("cep", "CEP", { inputmode: "numeric", autocomplete: "postal-code", maxlength: 9, minlength: 9, required: true, "data-erro": "Confira o CEP." }, { valor: mascaraCep(c.cep ?? (a.por_cep ? memoria.ler(CEP) : null) ?? "") }),
          campo("bairro", "Bairro", { autocomplete: "address-level3", maxlength: 80, required: true }, { valor: c.bairro ?? "" }),
          campo("rua", "Rua", { autocomplete: "address-line1", minlength: 3, maxlength: 120, required: true }, { classe: "t", valor: c.logradouro ?? c.rua ?? "" }),
          campo("numero", "Número", { maxlength: 20, required: true, placeholder: "Sem número: S/N" }, { valor: c.numero ?? "" }),
          campo("complemento", "Complemento (opcional)", { autocomplete: "address-line2", maxlength: 60 }, { valor: c.complemento ?? "" }),
          campo("cidade", "Cidade", { autocomplete: "address-level2", minlength: 2, maxlength: 80, required: true }, { valor: c.cidade ?? eu?.city ?? "" }),
          seletor("uf", "Estado", UFS, c.uf ?? "", { required: true, autocomplete: "address-level1" })), a.por_cep ? h("div", { id: "envios", role: "status" }) : null) : null,
        a.pede ? campo("respostas", a.pede, { rows: 3, maxlength: 1000 }, { tag: "textarea", ajuda: `Só ${a.quem.nome} vê. Se preferir, preencha depois, na página do pedido.` }) : null,
        h("fieldset", null, h("legend", null, "Como você quer pagar"), escolhas("metodo", [["pix", "Pix", "Confirma na hora"], ["cartao", "Cartão de crédito", "À vista, na página segura do Asaas"]], "pix")),
        // O que é opcional fica fechado: o caminho até o botão é curto.
        h("details", null, h("summary", null, "Recado e WhatsApp (opcional)"), h("div", { class: "pilha", style: "padding-block:.5rem 1.25rem" },
          campo("recado", `Recado para ${a.quem.nome}`, { rows: 2, maxlength: 1000 }, { tag: "textarea" }),
          campo("whatsapp", "WhatsApp com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", maxlength: 20 }, { valor: (eu?.whatsapp ?? "").replace(/^55/, ""), ajuda: "Usado só pela equipe da Ágora, se houver problema com o pagamento." })))),
      h("aside", { class: "caixa gruda pilha" },
        h("div", { class: "item-compra so-lado" }, h("div", { class: "capa" }, capa(a)), h("div", null, h("h3", null, a.titulo), h("p", { class: "medio pq" }, a.quem.nome), h("p", { class: "medio pq" }, inicio && a.tipo === "hora" ? quando(inicio, true) : comoChega(a)))),
        h("ul", { class: "conta" }, h("li", null, h("span", null, qtd > 1 ? `${qtd} unidades` : a.tipo === "produto" || a.tipo === "arquivo" ? "Produto" : "Serviço"), reais(itens)),
          a.tipo === "produto" ? h("li", null, h("span", { id: "envio-nome" }, "Envio"), h("span", { id: "envio-valor" }, doEnvio())) : null, h("li", { class: "tot" }, h("span", null, "Total"), h("b", null, total()))),
        // No celular este bloco fica preso embaixo, com o total sempre à vista.
        h("div", { class: "pagar" }, h("p", { class: "aviso-form", role: "alert" }), h("p", { class: "so-fino" }, "Total", h("b", null, total())),
          h("button", { class: "btn btn-largo", type: "submit" }, h("span", null, "Pagar", h("span", { class: "so-lado" }, " ", total())))),
        h("p", { class: "medio pq" }, "O valor fica guardado com a Ágora até você receber. Ao pagar, você concorda com as ", h("a", { href: "/regras-do-mercado.html", target: "_blank" }, "regras do Mercado"), "."),
        h("a", { class: "pq", href: linkAnuncio(a.slug) }, "Voltar ao anúncio")))));
  const form = /** @type {HTMLFormElement} */ (app.querySelector("form"));
  for (const [id, m] of /** @type {[string, Function][]} */ ([["cpf", mascaraCpf], ["cep", mascaraCep]])) form.elements[id]?.addEventListener("input", (e) => { e.target.value = m(e.target.value); });

  // ---------- O envio pelo CEP ----------
  const escolher = (/** @type {any} */ o) => {
    envio = o;
    for (const x of app.querySelectorAll("[data-total]")) x.textContent = soma();
    /** @type {HTMLElement} */ (document.getElementById("envio-nome")).textContent = o ? `Envio, ${o.nome}` : "Envio";
    /** @type {HTMLElement} */ (document.getElementById("envio-valor")).textContent = doEnvio();
  };
  let vez = 0;
  /** Busca as opções para o CEP do formulário; quem digitou outro no meio do caminho fica com o último. */
  const calcular = async () => {
    const alvo = /** @type {HTMLElement} */ (document.getElementById("envios")), cep = form.elements["cep"].value, minha = ++vez, antes = envio?.id;
    escolher(null);
    if (cep.length !== 9) { montar(alvo, h("p", { class: "medio" }, "Preencha o CEP para ver as opções de envio.")); return; }
    montar(alvo, h("p", { class: "medio" }, "Calculando o envio…"));
    try {
      const { opcoes } = await funcao({ acao: "frete", anuncio: slug, cep, quantidade: qtd, sku });
      if (minha !== vez) return;
      memoria.por(CEP, cep);
      if (!opcoes.length) { montar(alvo, h("p", { class: "aviso-form" }, SEM_ENTREGA)); return; }
      const o = opcoes.find((/** @type {any} */ x) => x.id === antes) ?? opcoes[0];
      montar(alvo, h("fieldset", null, h("legend", null, "Como quer receber"), escolhas("envio", opcoes.map((/** @type {any} */ x) => [String(x.id), `${x.nome}, ${reais(x.preco)}`, chegaEm(a, x)]), String(o.id))));
      for (const r of /** @type {NodeListOf<HTMLInputElement>} */ (alvo.querySelectorAll("input"))) r.addEventListener("change", () => escolher(opcoes.find((/** @type {any} */ x) => String(x.id) === r.value)));
      escolher(o);
    } catch (x) {
      if (minha === vez) montar(alvo, h("p", { class: "aviso-form" }, x.message), h("button", { class: "btn btn-linha btn-pequeno", type: "button", onclick: calcular }, "Tentar de novo"));
    }
  };
  if (a.por_cep) { form.elements["cep"].addEventListener("input", calcular); calcular(); }

  ligar(form, async (v) => {
    if (a.por_cep && !envio) { form.elements["cep"].focus(); throw new Error("Falta o envio: confira o CEP e escolha como quer receber."); }
    if (form.elements["cpf"] && v.cpf.replace(/\D/g, "").length !== 11) { form.elements["cpf"].setAttribute("aria-invalid", "true"); form.elements["cpf"].focus(); throw new Error("Confira o CPF: são 11 números."); }
    const { codigo } = await funcao({ acao: "comprar", envio: envio && { id: envio.id, preco: envio.preco }, anuncio: slug, sku, quantidade: qtd, inicio: a.tipo === "hora" ? inicio : null, nome: v.nome, email: v.email, cpf: v.cpf, whatsapp: v.whatsapp, metodo: v.metodo, respostas: v.respostas, recado: v.recado,
      endereco: a.tipo === "produto" ? { cep: v.cep, rua: v.rua, numero: v.numero, complemento: v.complemento, bairro: v.bairro, cidade: v.cidade, uf: v.uf } : null })
      .catch(async (/** @type {any} */ x) => { if (a.por_cep && x.status === 409) await calcular(); throw x; });
    location.href = `/pedido.html${mock}#t=${codigo}`;
  });
}

cabecalho();
try {
  const [a, eu] = await Promise.all([rpc("mercado_anuncio", { p_slug: slug }), temConta ? Promise.all([rpc("my_profile"), rpc("mercado_comprador")]).then(([x, y]) => ({ ...x, ...y })).catch(() => null) : null]);
  if (!a || a.encerrado || a.previa) aviso("Este anúncio saiu do ar", "Procure outro parecido no Mercado.");
  else if (a.minha) aviso("Este anúncio é da sua banca", "Para testar a compra, use outra conta.", linkAnuncio(slug));
  else if (a.esgotado) aviso("Esgotado por enquanto", "Pergunte à banca quando volta.", linkAnuncio(slug));
  else if (a.tipo === "hora" && !inicio) aviso("Falta escolher o horário", "Volte ao anúncio e escolha o dia e a hora.", linkAnuncio(slug));
  else if (a.variantes && !a.encomenda && sku && n > (a.variantes.find((/** @type {any} */ v) => v.sku === sku)?.qtd ?? n)) aviso("Não há tantas peças assim", "Volte ao anúncio e escolha uma quantidade menor.", linkAnuncio(slug));
  else if (a.variantes && !a.variantes.some((/** @type {any} */ v) => v.sku === sku && v.tem)) aviso(sku ? "Esta opção esgotou" : "Falta escolher", sku ? "Volte ao anúncio e escolha outra cor ou outro tamanho." : "Volte ao anúncio e escolha a cor e o tamanho.", linkAnuncio(slug));
  else {
    const v = a.variantes?.find((/** @type {any} */ x) => x.sku === sku);
    if (v) Object.assign(a, { titulo: nomeDaEscolha(v) ? `${a.titulo} (${nomeDaEscolha(v)})` : a.titulo, foto: v.foto ?? a.foto });
    tela(a, eu); rpc("mercado_registrar", { p_evento: "escolheu", p_slug: slug }).catch(() => {}); }
} catch (e) { aviso("A compra não abriu", e.message); }
