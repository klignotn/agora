// @ts-check
// A página de um pedido (pedido.html#t=<código>). O código chega por e-mail e abre sem conta.
// Pagamento, entrega, conversa, remarcação, problema, devolução e avaliação acontecem aqui.
import { abrirArquivo, botaoAnexo, cabecalho, campo, dialogo, escolhas, funcao, ligar, ligarAnexo, rpc, seletor, toast } from "./mercado-base.js";
import { capa, CATEGORIAS, dataCurta, dia, ehCasa, estrelas, h, hora, linkAnuncio, linkBanca, montar, plural, quando, reais } from "./mercado-vistas.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
const codigo = /^#t=([0-9a-f]{64})$/.exec(location.hash)?.[1] ?? "";
/** @type {any} */ let k = null;
/** @type {any} */ let pix = null;
let nota = 0, relogio = 0, vezes = 0;
const $ = (id) => /** @type {HTMLElement} */ (document.getElementById(id));

const nada = (t, x) => montar(app, h("div", { class: "m-larg m-sec" }, h("div", { class: "vazio" }, h("h1", null, t), h("p", null, x), h("a", { class: "btn", href: "/meus-pedidos.html" }, "Encontrar um pedido"))));

function passos() {
  const [nomes, feito] = k.tipo === "hora" ? [["Pago", "Marcado", "Realizado", "Concluído"], k.status === "concluido" ? 4 : k.fim < new Date().toISOString() ? 3 : 2]
    : k.tipo === "arquivo" ? [["Pago", "Liberado", "Concluído"], k.status === "concluido" ? 3 : 2]
    : [["Pago", "Em preparo", k.tipo === "produto" ? "Enviado" : "Entregue", "Concluído"], k.status === "concluido" ? 4 : ["enviado", "entregue"].includes(k.status) ? 3 : 2];
  return h("ol", { class: "passos" }, /** @type {string[]} */ (nomes).map((x, i) => h("li", { class: i < Number(feito) ? "f" : "" }, x)));
}
const TITULOS = { aguardando: "Falta pagar", problema: "A equipe está cuidando disso", cancelado: "Pedido cancelado", devolvido: "Valor devolvido", concluido: "Pedido concluído", enviado: "Está a caminho", entregue: "Chegou para você" };
const titulo = () => k.status === "pago" ? (k.tipo === "hora" ? (new Date(k.fim) < new Date() ? "Como foi o encontro?" : "Está marcado") : "Pedido confirmado") : TITULOS[k.status];

function topo() {
  const quandoE = k.tipo === "hora" ? quando(k.inicio, true) : k.status === "pago" && k.prazo_em ? `chega até ${dia(k.prazo_em, true)}` : "";
  montar($("pd-topo"), h("h1", null, titulo()),
    h("p", { class: "medio" }, k.titulo, ", com ", h("a", { href: linkBanca(k.banca.slug) }, k.banca.nome), `. Pedido nº ${k.numero}.`),
    quandoE && !["cancelado", "devolvido", "concluido"].includes(k.status) ? h("p", { class: "abre" }, k.tipo === "produto" && k.status === "pago" ? `Quem vende posta até ${dia(k.prazo_em, true)}` : quandoE[0].toUpperCase() + quandoE.slice(1), k.tipo === "hora" ? " (horário de Brasília)" : "") : null,
    ["aguardando", "cancelado", "devolvido"].includes(k.status) ? null : passos());
}

function conversa() {
  const c = $("pd-conversa"), fim = c.scrollHeight - c.scrollTop - c.clientHeight < 60;
  montar(c, k.mensagens.map((m) => h("div", { class: `msg ${m.autor === "comprador" ? "eu" : m.autor === "sistema" ? "sistema" : m.autor === "equipe" ? "equipe-ag" : ""}` },
    m.autor === "equipe" ? h("b", null, "Equipe da Ágora\n") : null, m.texto, m.arquivo ? h("button", { class: "lk", type: "button", onclick: () => abrirArquivo({ codigo, mensagem: m.id }) }, `Abrir ${m.nome}`) : null,
    m.autor === "sistema" ? null : h("small", null, `${dataCurta(m.em)}, ${hora(m.em)}`))));
  if (fim) c.scrollTop = c.scrollHeight;
}

const acao = (texto, f, classe = "btn-linha") => h("button", { class: `btn ${classe}`, type: "button", onclick: async (e) => {
  const b = e.currentTarget; b.disabled = true;
  try { await f(); } catch (x) { toast(x.message, "erro"); } finally { b.disabled = false; }
} }, texto);

function pagar() {
  if (k.metodo === "cartao") return [h("h2", null, "Pagar com cartão"), h("p", { class: "medio" }, "O pagamento abre na página segura do Asaas, em outra aba. Volte aqui depois: a confirmação aparece sozinha."),
    k.fatura ? h("a", { class: "btn btn-largo", href: k.fatura, target: "_blank", rel: "noopener" }, `Pagar ${reais(k.total)}`) : null];
  if (!pix) return [h("h2", null, "Pagar com Pix"), h("p", { class: "medio", role: "status" }, "Gerando o código…")];
  if (pix.erro) return [h("h2", null, "Pagar com Pix"), h("p", null, pix.erro), k.fatura ? h("a", { class: "btn", href: k.fatura, target: "_blank", rel: "noopener" }, "Abrir a cobrança") : null, acao("Tentar de novo", pedirPix)];
  return [h("h2", null, `Pague ${reais(k.total)} com Pix`), h("div", { class: "pix" }, h("img", { src: `data:image/png;base64,${pix.imagem}`, alt: "QR Code do Pix", width: 224, height: 224 }),
    acao("Copiar o código", async () => { await navigator.clipboard.writeText(pix.texto).then(() => toast("Código copiado. Cole no aplicativo do seu banco."), () => dialogo("Código do Pix", campo("cod", "Copie o código", { rows: 5, readonly: true }, { tag: "textarea", valor: pix.texto }))); }, ""),
    h("p", { class: "medio pq" }, "No aplicativo do banco, escolha Pix e leia o QR Code ou cole o código."))];
}

function lado() {
  const s = k.status, partes = [];
  if (s === "aguardando") partes.push(...pagar(), h("p", { class: "medio pq", role: "status" }, k.tipo === "arquivo" || k.tipo === "mensagem" ? "Assim que o pagamento cair, esta página muda sozinha." : `Reservado para você até ${hora(k.reserva_ate)}. Assim que o pagamento cair, esta página muda sozinha.`));
  if (s === "cancelado") partes.push(h("p", null, k.motivo || "O prazo para pagar acabou e a reserva foi liberada."), k.devolvido < k.total && k.pago_em ? h("p", { class: "medio" }, "O valor está voltando para você.") : null, k.anuncio ? h("a", { class: "btn", href: linkAnuncio(k.anuncio) }, "Voltar ao anúncio") : null);
  if (s === "devolvido") partes.push(h("p", null, `Devolvemos ${reais(k.devolvido)} pelo mesmo meio do pagamento.`), k.motivo ? h("p", { class: "medio" }, k.motivo) : null, h("p", { class: "medio pq" }, k.metodo === "pix" ? "No Pix, costuma chegar no mesmo dia." : "No cartão, aparece na fatura em até 10 dias úteis."));
  // O que chegou vem antes de perguntar se chegou.
  const chegou = ["entregue", "concluido", "problema"].includes(s) ? k.mensagens.filter((m) => m.entrega && m.autor === "banca") : [];
  if (chegou.length) partes.push(h("h2", null, "O que você recebeu"), chegou.map((m) => m.arquivo ? acao(`Abrir ${m.nome}`, () => abrirArquivo({ codigo, mensagem: m.id }), "btn-largo") : m.texto ? h("p", { style: "white-space:pre-line" }, m.texto) : null));
  if (k.arquivo) partes.push(h("h2", null, "Seu arquivo"), acao(`Baixar ${k.arquivo_nome ?? ""}`, () => abrirArquivo({ codigo }), ""));
  if (k.tipo === "hora" && ["pago", "entregue"].includes(s) && new Date(k.fim) > new Date()) partes.push(h("h2", null, "O encontro"),
    k.sala ? h("a", { class: "btn btn-largo", href: k.sala, target: "_blank", rel: "noopener noreferrer" }, "Entrar na sala") : h("p", { class: "medio" }, "O link da sala aparece aqui e chega por e-mail antes do horário."));
  if (k.rastreio) partes.push(h("h2", null, "Envio"), h("p", null, `${k.transportadora ?? "Correios"}: `, h("b", null, k.rastreio)), /^https:\/\//.test(k.envio?.link ?? "") ? h("a", { href: k.envio.link, target: "_blank", rel: "noopener noreferrer" }, "Acompanhar a entrega") : /correios|sedex|pac/i.test(k.transportadora ?? "correios") ? h("a", { href: "https://rastreamento.correios.com.br/app/index.php", target: "_blank", rel: "noopener" }, "Rastrear nos Correios") : null, k.envio && !k.envio.fim && s === "enviado" ? h("p", { class: "medio pq" }, `Costuma chegar em até ${plural(k.envio.dias, "dia útil", "dias úteis")} depois da postagem.`) : null);
  if (k.pede && (s === "pago" || k.respostas && s === "entregue")) partes.push(k.respostas ? h("div", null, h("b", null, k.pede), h("p", { class: "medio" }, k.respostas), h("button", { class: "lk", type: "button", onclick: dados }, "Mudar")) : h("div", { class: "dica" }, h("p", null, `${k.banca.nome} precisa saber: ${k.pede}`), h("button", { class: "btn btn-pequeno", type: "button", onclick: dados }, "Preencher agora")));
  if (k.pode.confirmar) partes.push(h("h2", null, k.tipo === "hora" ? "Aconteceu?" : "Chegou?"), h("p", { class: "medio" }, ehCasa(k.banca) ? `Confirme para encerrar o pedido. Se você não disser nada, ele se encerra${k.conclui_em ? ` ${dia(k.conclui_em, true)}` : " em alguns dias"}.` : `Quando você confirma, o pagamento é liberado para ${k.banca.nome}. Se você não disser nada, ele é liberado${k.conclui_em ? ` ${dia(k.conclui_em, true)}` : " em alguns dias"}.`),
    acao("Confirmar que recebi", async () => { await rpc("pedido_confirmar", { p_codigo: codigo }); toast("Confirmado. Obrigado!"); await ler(); }, chegou.some((m) => m.arquivo) ? "btn-linha btn-largo" : "btn-largo"));
  if (s === "problema") partes.push(h("h2", null, "Problema aberto"), h("p", { class: "medio" }, `O valor de ${reais(k.total)} continua guardado. A banca responde até ${dia(k.problema.prazo_banca, true)} e a equipe decide até ${dia(k.problema.prazo, true)}. Se tiver fotos, mande pela conversa.`));
  if (k.pode.avaliar) partes.push(avaliar());
  if (k.avaliacao) partes.push(h("h2", null, "Sua avaliação"), estrelas(k.avaliacao.nota), k.avaliacao.texto ? h("p", null, k.avaliacao.texto) : null, k.avaliacao.resposta ? h("div", { class: "resp" }, h("b", null, `${k.banca.nome} respondeu`), h("p", null, k.avaliacao.resposta)) : null);
  const mais = [k.pode.remarcar && k.anuncio ? acao("Remarcar", remarcar) : null, k.pode.cancelar ? acao("Cancelar e receber de volta", cancelar) : null, k.pode.problema ? acao("Tive um problema", problema) : null].filter(Boolean);
  if (mais.length) partes.push(h("div", { class: "m-acoes" }, mais));
  const cat = CATEGORIAS.find((c) => c.arte === k.arte)?.slug, e = k.endereco;
  partes.push(h("ul", { class: "conta" }, h("li", null, h("span", { class: "item-compra" }, h("span", { class: "capa" }, capa({ foto: k.foto, categoria: cat })), k.quantidade > 1 ? `${k.quantidade} unidades` : k.titulo), reais(k.preco * k.quantidade)), Number(k.frete) ? h("li", null, h("span", null, k.envio ? `Envio, ${k.envio.nome}` : "Envio"), reais(k.frete)) : null,
    h("li", { class: "tot" }, h("span", null, `Total, ${k.metodo === "pix" ? "no Pix" : "no cartão"}`), h("b", null, reais(k.total)))));
  if (e) partes.push(h("p", { class: "medio pq" }, h("b", null, "Entrega: "), [e.rua, e.numero, e.complemento, e.bairro, `${e.cidade}/${e.uf}`, e.cep].filter(Boolean).join(", ")));
  if (k.vendedor) partes.push(h("details", null, h("summary", null, "Dados de quem vende"), h("p", null, `${k.vendedor.nome}, ${k.vendedor.tipo.toUpperCase()} ${k.vendedor.documento}`), k.vendedor.endereco ? h("p", null, k.vendedor.endereco) : null));
  montar($("pd-lado"), partes);
}

function avaliar() {
  const f = h("form", { class: "pilha", id: "f-avaliar" }, h("h2", null, "Como foi?"), h("div", { class: "dar-nota", role: "group", "aria-label": "Nota" }, [1, 2, 3, 4, 5].map((n) => h("button", { type: "button", "aria-pressed": String(n === nota), "aria-label": `${n} de 5`, onclick: () => { const t = /** @type {any} */ ($("f-avaliar")).elements.texto.value; nota = n; lado(); /** @type {any} */ ($("f-avaliar")).elements.texto.value = t; /** @type {HTMLElement} */ ($("f-avaliar").querySelectorAll(".dar-nota button")[n - 1]).focus(); } },
    h("svg", { class: n <= nota ? "est" : "est v", viewBox: "0 0 24 24", "aria-hidden": "true" }, h("path", { d: "M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.7L12 17.5l-5.9 3.3 1.3-6.7L2.5 9.5l6.6-.8z" }))))),
    campo("texto", "Conte para quem vem depois (opcional)", { rows: 4, maxlength: 1500 }, { tag: "textarea", ajuda: "Aparece no anúncio com o seu primeiro nome." }), h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn", type: "submit" }, "Publicar a avaliação"));
  queueMicrotask(() => { const x = $("f-avaliar"); if (x) ligar(x, async (v) => { if (!nota) throw new Error("Escolha de 1 a 5 estrelas."); await rpc("pedido_avaliar", { p_codigo: codigo, p_nota: nota, p_texto: v.texto }); toast("Avaliação publicada."); await ler(); }); });
  return f;
}
const dados = () => dialogo("O que a banca precisa saber", campo("t", k.pede, { rows: 4, maxlength: 1000, required: true }, { tag: "textarea", valor: k.respostas ?? "", ajuda: "Só quem vai atender você vê. É apagado 90 dias depois do pedido." }), { botao: "Salvar", enviar: async (v) => { await rpc("pedido_responder_dados", { p_codigo: codigo, p_texto: v.t }); await ler(); } });
const cancelar = () => dialogo("Cancelar o pedido?", h("p", null, `Devolvemos ${reais(k.total)} pelo mesmo meio do pagamento. ${k.tipo === "hora" ? "O horário volta para a agenda." : "Quem vende é avisado na hora."}`), { botao: "Cancelar e receber de volta", cancelar: "Manter o pedido", enviar: async () => { await funcao({ acao: "cancelar", codigo }); toast("Pedido cancelado. O valor está voltando para você."); await ler(); } });
const problema = () => dialogo("O que aconteceu?", [escolhas("motivo", [["nao_chegou", "Não chegou", ""], ["diferente", "Veio diferente do anúncio", ""], ["nao_aconteceu", "O encontro não aconteceu", ""], ["desisti", "Desisti da compra", ""], ["comportamento", "Comportamento de quem atendeu", ""], ["outro", "Outra coisa", ""]], k.tipo === "hora" ? "nao_aconteceu" : k.status === "pago" ? "nao_chegou" : "diferente"),
  campo("texto", "Conte com as suas palavras", { rows: 5, minlength: 10, maxlength: 2000, required: true }, { tag: "textarea", ajuda: "Quem vende lê e responde em até 2 dias. Depois a equipe decide. Fotos vão pela conversa." })], { botao: "Abrir o problema", enviar: async (v) => { await rpc("pedido_problema", { p_codigo: codigo, p_motivo: v.motivo, p_texto: v.texto }); await ler(); } });
async function remarcar() {
  const dias = await rpc("mercado_horarios", { p_slug: k.anuncio });
  const op = Object.fromEntries(dias.flatMap((d) => d.horas.map((x) => [x.inicio, quando(x.inicio, true)])));
  if (!Object.keys(op).length) throw new Error("Não há outro horário livre agora. Combine pela conversa.");
  dialogo("Remarcar", [h("p", { class: "medio" }, `Hoje está para ${quando(k.inicio, true)}.`), seletor("ini", "Novo horário (Brasília)", op, "")], { botao: "Remarcar", enviar: async (v) => { await rpc("pedido_remarcar", { p_codigo: codigo, p_inicio: v.ini }); toast("Remarcado."); await ler(); } });
}

async function pedirPix() {
  try { pix = await funcao({ acao: "pix", codigo }); } catch (e) { pix = { erro: e.message }; }
  if (k.status === "aguardando") lado();
}

function moldura() {
  montar(app, h("div", { class: "m-larg m-sec pilha", style: "gap:1.75rem" }, h("div", { id: "pd-topo", class: "pilha", "aria-live": "polite" }), h("div", { class: "dois dois-acao" },
    // Antes da conversa no código (e no celular): pagar, baixar e confirmar vêm primeiro.
    h("aside", { class: "caixa pilha gruda", id: "pd-lado" }),
    h("section", { class: "caixa pilha", id: "pd-falar" }, h("h2", null, `Conversa com ${k.banca.nome}`), h("div", { class: "conversa", id: "pd-conversa", "aria-live": "polite", tabindex: "0", "aria-label": "Mensagens" }),
      h("form", { class: "escreve", id: "f-msg" }, campo("texto", "Escreva uma mensagem", { rows: 3, maxlength: 4000, required: true }, { tag: "textarea" }), h("p", { class: "aviso-form", role: "alert" }),
        h("div", { class: "m-acoes" }, h("button", { class: "btn btn-pequeno", type: "submit" }, "Enviar"), botaoAnexo())),
      h("p", { class: "fraco pq" }, "Combine tudo por aqui. Se algo der errado, é esta conversa que a equipe lê para decidir.")),
    h("section", { class: "pilha", id: "pd-depois" }, h("h2", null, "Depois do pagamento"), h("ol", { class: "depois" }, h("li", null, `${k.banca.nome} recebe o seu pedido na hora.`), h("li", null, "A conversa com quem vende abre nesta página, e o link dela chega no seu e-mail."),
      h("li", null, "O valor fica guardado com a Ágora e só é liberado quando você recebe."), h("li", null, "Se algo sair errado, a equipe entra e decide com você."))))));
  ligar($("f-msg"), async (v, f) => { k.mensagens = await rpc("pedido_escrever", { p_codigo: codigo, p_texto: v.texto }); f.reset(); conversa(); $("pd-conversa").scrollTop = 1e6; });
  ligarAnexo({ codigo }, ler);
}

async function ler() {
  const novo = await rpc("pedido_ver", { p_codigo: codigo });
  if (!novo) { nada("Não encontramos este pedido", "Confira se o link do e-mail veio inteiro."); return; }
  const antes = k;
  k = novo;
  if (!antes) moldura();
  if (antes && JSON.stringify(antes) === JSON.stringify(k)) return;
  document.title = `${titulo()} · Pedido nº ${k.numero}`;
  $("pd-falar").hidden = !k.pago_em;
  $("pd-depois").hidden = k.status !== "aguardando";
  topo();
  conversa();
  // Quem está escrevendo a avaliação não perde o texto quando chega uma mensagem.
  if (!antes || !k.pode.avaliar || !antes.pode.avaliar) lado();
  if (antes?.status === "aguardando" && k.pago_em) toast("Pagamento confirmado.");
  if (k.status === "aguardando" && k.metodo === "pix" && !pix) pedirPix();
}
/** Olha de novo de tempos em tempos: depressa enquanto espera o pagamento, devagar depois. */
function vigiar() {
  clearTimeout(relogio);
  relogio = setTimeout(async () => {
    vezes++;
    if (!document.hidden && !["devolvido"].includes(k?.status)) await ler().catch(() => {});
    if (k) vigiar();
  }, k?.status === "aguardando" ? (vezes < 40 ? 4000 : 12000) : 30000);
}
document.addEventListener("visibilitychange", () => { if (!document.hidden && k) { ler().catch(() => {}); vigiar(); } });
addEventListener("hashchange", () => location.reload());

cabecalho();
if (!codigo) nada("Falta o código do pedido", "Abra esta página pelo link que chegou no seu e-mail.");
else try { await ler(); if (k) vigiar(); } catch (e) { nada("O pedido não abriu", e.message); }
