// @ts-check
// Minha banca: o painel de quem vende no Mercado. Começa com um roteiro (contar quem é, criar o
// anúncio, marcar horários, dados e Pix, enviar) e, no ar, vira o dia a dia: pedidos, conversa,
// entrega, perguntas, agenda e dinheiro. Os formulários ficam em js/banca-formularios.js.
import { abrirArquivo, ACEITA, anexar, botaoAnexo, cabecalho, campo, dialogo, funcao, ligar, ligarAnexo, memoria, MOCK, rpc, sessao, TEM_BANCA, toast } from "./mercado-base.js";
import { capa, dataCurta, dia, estrelas, h, hora, ic, linkAnuncio, linkBanca, montar, plural, quando, reais, rosto } from "./mercado-vistas.js";
import { esquecerVolta } from "./volta.js";
import { abrindo, faltam, passosDaBanca } from "./banca-passos.js";
import { avisosNoCelular } from "./banca-avisos.js";
import { comoFunciona, ferias, formAgenda, formAnuncio, formBanca, formDados, formSobre, irParaFotos, lembreteFeriados, pedirFoto, semFoto, SITUACAO_ANUNCIO } from "./banca-formularios.js";

const app = /** @type {HTMLElement} */ (document.getElementById("app"));
/** @type {any} */ let B = null;
/** @type {any} */ let K = null;
let relogio = 0, visitante = false;
const $ = (id) => /** @type {any} */ (document.getElementById(id));
const larg = (...f) => h("div", { class: "m-larg m-sec pilha", style: "gap:1.5rem" }, f);
const noAr = () => ["no_ar", "pausada"].includes(B.banca.status);

/** Lê a banca de novo e refaz a tela, ou vai para outra aba. */
async function recarregar(rota) {
  B = await rpc("minha_banca");
  if (rota && location.hash !== rota) location.hash = rota; else await tela();
}

const botao = (texto, f, classe = "btn-linha btn-pequeno") => h("button", { class: `btn ${classe}`, type: "button", onclick: async (e) => {
  const b = e.currentTarget;
  b.disabled = true;
  try { await f(); } catch (x) { toast(x.message, "erro"); } finally { b.disabled = false; }
} }, texto);

// ---------- Pedidos ----------

const passou = (k) => k.fim && new Date(k.fim) < new Date();
/** O que a YouDraw produz e envia não pede nada daqui: o fundador acompanha no painel, em Loja da Ágora. */
const daYouDraw = (k) => k.youdraw && k.youdraw !== "por_fora";
function situacao(k) {
  if (k.status === "pago" && daYouDraw(k)) return k.youdraw === "producao" ? ["Em produção", ""] : ["Ver na loja", "pede"];
  if (k.status === "pago") return k.tipo === "hora" ? (passou(k) ? ["Espera a confirmação", ""] : k.sala ? ["Marcado", "bom"] : ["Pôr o link da sala", "pede"]) : k.tipo === "produto" ? [`Enviar até ${dia(k.prazo_em)}`, "pede"] : [`Entregar até ${dia(k.prazo_em)}`, "pede"];
  return { enviado: ["A caminho", ""], entregue: ["Espera a confirmação", ""], concluido: ["Concluído", "bom"], problema: ["Problema aberto", "ruim"], cancelado: ["Cancelado", ""], devolvido: ["Devolvido", ""] }[k.status] ?? [k.status, ""];
}
/** O que espera uma ação de quem vende: entregar, responder ou pôr a sala. */
const espera = (k) => k.novas > 0 || k.status === "problema" || k.status === "pago" && k.youdraw !== "producao" && (k.tipo !== "hora" || !k.sala && !passou(k));
const linhaPedido = (k) => {
  const [t, c] = situacao(k);
  return h("li", null, h("a", { class: "lp", href: `#pedido/${k.id}` }, h("b", null, k.titulo), h("span", { class: "medio pq" }, `${k.nome}, ${k.inicio ? quando(k.inicio) : `pedido nº ${k.numero}, ${dataCurta(k.criado_em)}`}`)),
    k.novas ? h("span", { class: "estado pede" }, plural(k.novas, "mensagem nova", "mensagens novas")) : null, h("span", { class: `estado ${c}` }, t), h("b", null, reais(k.youdraw ? k.total - (k.devolvido ?? 0) : k.parte)));
};
const lista = (l, vazio) => l.length ? h("ul", { class: "linhas" }, l.map(linhaPedido)) : h("p", { class: "medio" }, vazio);

function vPedidos() {
  const abertos = B.pedidos.filter((k) => ["pago", "enviado", "entregue", "problema"].includes(k.status)), fim = B.pedidos.filter((k) => !abertos.includes(k));
  if (!B.pedidos.length) return h("div", { class: "vazio" }, h("h2", null, "Nenhum pedido ainda"), h("p", null, "Quando alguém comprar, você recebe um e-mail e o pedido aparece aqui."), noAr() ? botao("Copiar o link da banca", copiarBanca, "") : null);
  return [h("section", null, h("h2", null, "Em aberto"), lista([...abertos.filter(espera), ...abertos.filter((k) => !espera(k))], "Tudo entregue e conferido.")), fim.length ? h("section", null, h("h2", null, "Encerrados"), lista(fim, "")) : null];
}

const PROBLEMA = { nao_chegou: "não chegou", diferente: "veio diferente do anúncio", nao_aconteceu: "o encontro não aconteceu", desisti: "desistiu da compra", comportamento: "comportamento", outro: "outro motivo" };
function vPedido() {
  const k = K, [t, c] = situacao(k), e = k.endereco, lado = [];
  if (k.problema && k.status === "problema") lado.push(h("div", { class: "dica" }, h("p", null, h("b", null, `${k.nome} abriu um problema: ${PROBLEMA[k.problema.motivo] ?? ""}.`)), h("p", null, `“${k.problema.texto}”`), h("p", { class: "pq" }, `Responda pela conversa até ${dia(k.problema.prazo_banca, true)}. Depois a equipe decide. O valor continua guardado.`)));
  if (k.recado) lado.push(h("div", null, h("b", null, "Recado"), h("p", { class: "medio" }, k.recado)));
  if (k.pede) lado.push(h("div", null, h("b", null, k.pede), h("p", { class: "medio" }, k.respostas || "Ainda não respondeu. Um lembrete por e-mail já foi com o pedido.")));
  if (e) lado.push(h("div", null, h("b", null, "Enviar para"), h("p", { class: "medio" }, k.nome, h("br"), `${e.rua}, ${e.numero}${e.complemento ? `, ${e.complemento}` : ""}`, h("br"), `${e.bairro}, ${e.cidade}/${e.uf}`, h("br"), `CEP ${String(e.cep).replace(/(\d{5})(\d{3})/, "$1-$2")}`),
    botao("Copiar o endereço", async () => { await navigator.clipboard.writeText(`${k.nome}\n${e.rua}, ${e.numero}${e.complemento ? `, ${e.complemento}` : ""}\n${e.bairro}, ${e.cidade}/${e.uf}\nCEP ${e.cep}`); toast("Endereço copiado."); })));
  if (daYouDraw(k) && ["pago", "enviado"].includes(k.status)) lado.push(h("div", null, h("b", null, "A YouDraw produz e envia"), h("p", { class: "medio" }, "O rastreio entra sozinho no pedido."), h("a", { class: "btn btn-linha btn-pequeno", href: "admin.html#mercado" }, "Abrir a Loja da Ágora")));
  else if (k.envio && k.status === "pago") lado.push(h("div", null, h("b", null, `Mande por ${k.envio.nome}`), h("p", { class: "medio" }, `Quem comprou escolheu e pagou ${reais(k.envio.preco)} de envio. Esse é o preço da etiqueta feita no Melhor Envio; no balcão da agência costuma ser mais caro.`),
    h("a", { class: "btn btn-linha btn-pequeno", href: "https://melhorenvio.com.br/", target: "_blank", rel: "noopener noreferrer" }, "Fazer a etiqueta")));
  if (k.rastreio) lado.push(h("p", null, `${k.transportadora ?? "Envio"}: `, h("b", null, k.rastreio)));
  if (["pago", "enviado", "entregue"].includes(k.status)) {
    if (k.tipo === "hora" && !passou(k)) lado.push(h("form", { class: "pilha", id: "f-entrega" }, campo("sala", "Link da sala de vídeo", { type: "url", required: true, maxlength: 240, placeholder: "https://meet.google.com/…", "data-erro": "O link começa com https://" }, { valor: k.sala ?? "", ajuda: "Google Meet, Zoom ou outro. Aparece no pedido e vai por e-mail." }), h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn", type: "submit" }, k.sala ? "Trocar o link" : "Pôr no pedido")));
    if (k.tipo === "produto" && !daYouDraw(k) && (k.status === "pago" || k.status === "enviado")) lado.push(h("form", { class: "pilha", id: "f-entrega" }, h("h3", null, k.status === "pago" ? "Já postou?" : "Corrigir o rastreio"), campo("transportadora", "Por onde foi", { maxlength: 60, required: true }, { valor: k.transportadora ?? (k.envio ? `${k.envio.empresa}, ${k.envio.nome}` : "Correios") }), campo("rastreio", "Código de rastreio", { maxlength: 60, autocapitalize: "characters", required: true }, { valor: k.rastreio ?? "" }), h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn", type: "submit" }, k.status === "pago" ? "Avisar que foi enviado" : "Salvar")));
    if (k.tipo === "mensagem" && k.status === "pago") lado.push(h("form", { class: "pilha", id: "f-entrega" }, h("h3", null, "Fazer a entrega"), campo("texto", "Texto da entrega", { rows: 6, maxlength: 4000 }, { tag: "textarea", ajuda: "Escreva aqui, envie um arquivo ou os dois." }), campo("arquivo", "Arquivo (áudio, PDF ou imagem, até 50 MB)", { type: "file", accept: ACEITA }, { ajuda: "Áudio em MP3 ou M4A abre em qualquer celular." }), h("p", { class: "aviso-form", role: "alert" }), h("button", { class: "btn", type: "submit" }, "Entregar")));
  }
  lado.push(h("ul", { class: "conta" }, h("li", null, h("span", null, k.quantidade > 1 ? `${k.quantidade} unidades` : k.frete > 0 ? "Produto" : "Valor pago"), reais(k.total - (k.frete ?? 0))), k.frete > 0 ? h("li", null, h("span", null, k.envio ? `Envio, ${k.envio.nome}` : "Envio"), reais(k.frete)) : null, k.devolvido > 0 ? h("li", null, h("span", null, "Devolvido a quem comprou"), `− ${reais(k.devolvido)}`) : null, k.youdraw ? h("li", { class: "tot" }, h("span", null, "Fica com a Ágora"), h("b", null, reais(k.total - (k.devolvido ?? 0)))) : [h("li", null, h("span", null, "Comissão da Ágora"), `− ${reais(k.comissao)}`), h("li", { class: "tot" }, h("span", null, "A sua parte"), h("b", null, reais(k.parte)))]));
  if (["pago", "enviado", "entregue"].includes(k.status)) lado.push(k.youdraw ? null : h("p", { class: "medio pq" }, k.conclui_em ? `Liberada quando ${k.nome.split(" ")[0]} confirmar ou, sem resposta, ${dia(k.conclui_em, true)}.` : `Liberada depois que ${k.nome.split(" ")[0]} confirmar o recebimento.`),
    h("button", { class: "lk", type: "button", onclick: desistir }, k.tipo === "hora" ? "Não posso atender" : "Não consigo entregar"));
  if (k.motivo && ["cancelado", "devolvido"].includes(k.status)) lado.push(h("p", { class: "medio" }, k.motivo));
  return [h("a", { href: "#pedidos" }, "Todos os pedidos"), h("div", { class: "m-cab" }, h("div", null, h("h2", null, k.titulo), h("p", { class: "medio" }, `${k.nome}, pedido nº ${k.numero}${k.inicio ? `, ${quando(k.inicio, true)}` : ""}`)), h("span", { class: `estado ${c}` }, t)),
    h("div", { class: "dois dois-acao" }, h("aside", { class: "caixa pilha gruda" }, lado), h("section", { class: "caixa pilha" }, h("h3", null, "Conversa"), h("div", { class: "conversa", id: "conversa", tabindex: "0", "aria-label": "Mensagens", "aria-live": "polite" }),
      h("form", { class: "escreve", id: "f-msg" }, campo("texto", `Escreva para ${k.nome.split(" ")[0]}`, { rows: 3, maxlength: 4000, required: true }, { tag: "textarea" }), h("p", { class: "aviso-form", role: "alert" }), h("div", { class: "m-acoes" }, h("button", { class: "btn btn-pequeno", type: "submit" }, "Enviar"), botaoAnexo()))))];
}
function conversa() {
  const c = $("conversa");
  if (!c) return;
  montar(c, K.mensagens.map((m) => h("div", { class: `msg ${m.autor === "banca" ? "eu" : m.autor === "sistema" ? "sistema" : m.autor === "equipe" ? "equipe-ag" : ""}` }, m.autor === "equipe" ? h("b", null, "Equipe da Ágora\n") : null, m.texto,
    m.arquivo ? h("button", { class: "lk", type: "button", onclick: () => abrirArquivo({ pedido: K.id, mensagem: m.id }) }, `Abrir ${m.nome}`) : null, m.autor === "sistema" ? null : h("small", null, `${dataCurta(m.em)}, ${hora(m.em)}`))));
  c.scrollTop = c.scrollHeight;
}
const desistir = () => dialogo(K.tipo === "hora" ? "Cancelar este encontro?" : "Cancelar este pedido?", [h("p", null, `${K.nome} recebe ${reais(K.total - K.devolvido)} de volta. Cancelar muito baixa a sua posição no Mercado. ${K.tipo === "hora" ? "Se só precisa mudar a hora, combine pela conversa: quem comprou remarca sem custo." : ""}`), campo("motivo", "Explique para quem comprou", { rows: 3, minlength: 5, maxlength: 500, required: true }, { tag: "textarea" })],
  { botao: "Cancelar e devolver", cancelar: "Manter", perigo: true, enviar: async (v) => { await funcao({ acao: "devolver", pedido: K.id, motivo: v.motivo }); toast("Pedido cancelado. O valor está voltando para quem comprou."); await abrirPedido(K.id); } });

async function abrirPedido(id) {
  K = await rpc("banca_pedido", { p_id: id });
  const r = B.pedidos.find((k) => k.id === id);
  if (r) r.novas = 0;
  casca("pedidos", vPedido());
  conversa();
  ligar($("f-msg"), async (v, f) => { K.mensagens = await rpc("banca_escrever", { p_id: id, p_texto: v.texto }); f.reset(); conversa(); });
  ligarAnexo({ pedido: id }, async () => { K = await rpc("banca_pedido", { p_id: id }); conversa(); });
  if ($("f-entrega")) ligar($("f-entrega"), async (v, f) => {
    if (v.arquivo?.size) {
      const b = f.querySelector("button[type=submit]");
      try { await anexar({ pedido: id }, v.arquivo, (n) => { b.textContent = `Enviando o arquivo, ${n}%`; }); f.elements.arquivo.value = ""; } finally { b.textContent = "Entregar"; }
    }
    await rpc("banca_entregar", { p_id: id, p: K.tipo === "hora" ? { sala: v.sala } : K.tipo === "produto" ? { transportadora: v.transportadora, rastreio: v.rastreio } : { texto: v.texto } });
    toast(K.tipo === "hora" ? "Link no pedido." : K.tipo === "produto" ? "Pronto. Quem comprou foi avisado." : "Entrega feita.");
    B = await rpc("minha_banca");
    await abrirPedido(id);
  });
}

// ---------- Início ----------

const copiarBanca = async () => { await navigator.clipboard.writeText(`https://novaagora.org${linkBanca(B.banca.slug)}`); toast("Link copiado. Ponha na bio e mande para quem já conhece o seu trabalho."); };

/** No roteiro do celular só a primeira palavra fica à vista: "Criar", "Marcar". */
const botaoPasso = (p, classe) => { const [a, ...b] = p.botao.split(" "); return h("a", { class: `btn btn-pequeno ${classe}`, href: p.link, "aria-label": `${p.botao}: ${p.titulo}` }, h("span", null, a, b.length ? h("span", { class: "resto" }, ` ${b.join(" ")}`) : null)); };
/** O roteiro de quem está abrindo a banca: cada passo com o seu botão, e o próximo em destaque. */
function roteiro() {
  const b = B.banca, falta = faltam(B), proximo = falta[0]?.link;
  return h("section", { class: "caixa pilha" }, h("div", null, h("h2", null, b.status === "ajuste" ? "Falta um ajuste" : "O que falta para ir ao ar"), h("p", { class: "medio" }, b.status === "ajuste" ? "Mude o que a equipe pediu e envie de novo." : "Você pode parar e voltar quando quiser: tudo fica salvo.")),
    b.status === "ajuste" && b.nota_equipe ? h("div", { class: "dica" }, h("b", null, "A equipe pediu"), h("p", null, b.nota_equipe)) : null,
    h("ol", { class: "roteiro" }, passosDaBanca(B).map((p) => h("li", { class: p.ok ? "f" : "" }, h("div", null, h("b", null, p.titulo, p.ok ? h("span", { class: "sr-only" }, " (pronto)") : null), h("p", { class: "medio pq" }, p.texto)), botaoPasso(p, p.link === proximo ? "" : "btn-linha")))),
    falta.length ? h("p", { class: "medio" }, `${falta.length === 1 ? "Falta 1 passo" : `Faltam ${falta.length} passos`}. Depois, o botão de enviar para a conferência aparece aqui.`)
      : h("div", { class: "m-acoes" }, h("button", { class: "btn", type: "button", onclick: async (e) => {
        const b = e.currentTarget, sem = B.anuncios.filter(semFoto);
        const envia = async () => { b.disabled = true; try { await rpc("banca_enviar"); toast("Enviada. A equipe responde por e-mail."); await recarregar(); } catch (x) { toast(x.message, "erro"); b.disabled = false; } };
        if (sem.length) pedirFoto(sem, () => { location.hash = `#anuncio/${sem[0].id}/fotos`; }, envia); else await envia();
      } }, "Enviar para a conferência")));
}
/** Fora do Início, quem está abrindo a banca vê sempre o próximo passo. */
function proximoPasso(aba) {
  if (aba === "inicio" || !abrindo(B)) return null;
  const falta = faltam(B), aqui = falta.find((p) => p.abas.includes(aba)), p = aqui ?? falta[0], nome = p && `${p.titulo[0].toLowerCase()}${p.titulo.slice(1)}`, ver = h("a", { href: "#inicio" }, "Ver todos os passos");
  const [texto, ...acoes] = !falta.length ? [B.banca.status === "ajuste" ? "A equipe pediu um ajuste na sua banca." : "Está tudo preenchido. Falta enviar para a conferência.", h("a", { class: "btn btn-pequeno", href: "#inicio" }, B.banca.status === "ajuste" ? "Ver o pedido" : "Ir para o envio")]
    : aqui ? [`Para ir ao ar: ${nome}.`, ver] : [falta.length === 1 ? `Falta 1 passo para ir ao ar: ${nome}.` : `Faltam ${falta.length} passos para ir ao ar. O próximo: ${nome}.`, botaoPasso(p, ""), ver];
  return h("div", { class: "proximo" }, h("p", null, texto), h("div", { class: "m-acoes" }, acoes));
}

function aviso() {
  const b = B.banca;
  if (b.status === "em_conferencia") return h("div", { class: "caixa pilha" }, h("h2", null, "A sua banca está com a equipe"), h("p", null, "Conferimos os seus dados, o seu trabalho e cada anúncio. A resposta chega por e-mail em até 2 dias úteis."), h("p", { class: "medio" }, "Enquanto isso, você pode criar outros anúncios e acertar a agenda."));
  if (b.status === "suspensa") return h("div", { class: "faixa" }, h("b", null, "Banca suspensa. "), b.nota_equipe ?? "", " Os pedidos já pagos continuam: responda a eles por aqui.");
  if (b.status === "encerrada") return h("div", { class: "faixa" }, h("b", null, "Banca encerrada. "), b.nota_equipe ?? "");
  if (b.status === "pausada" || b.pausada_ate) return h("div", { class: "faixa" }, h("p", null, b.pausada_ate ? `As vendas voltam depois de ${dia(`${b.pausada_ate}T12:00:00-03:00`, true)}.` : "As vendas estão pausadas."), botao("Voltar a vender agora", async () => { await rpc("banca_pausar", { p_sim: false }); await recarregar(); }));
  if (b.nota_equipe && !b.revisao) return h("div", { class: "faixa" }, h("b", null, "Recado da equipe. "), b.nota_equipe);
  return null;
}

const barra = (nome, n, max) => h("div", { class: "hb" }, h("span", null, nome), h("div", { class: "trilho" }, h("i", { style: `width:${max ? Math.max(n ? 2 : 0, Math.round(n / max * 100)) : 0}%` })), h("span", null, Number(n).toLocaleString("pt-BR")));
/** A equipe devolveu a mudança; o anúncio segue no ar com o texto anterior. */
const mudancaRecusada = (a) => Boolean(a.nota_equipe && !a.revisao && ["no_ar", "pausado"].includes(a.status));
function vInicio() {
  const b = B.banca;
  if (abrindo(B)) return roteiro();
  const fazer = B.pedidos.filter(espera), n = B.numeros, sem = n.semanas ?? [], alto = Math.max(1, ...sem.map((s) => s.n)), perguntas = B.perguntas.filter((q) => !q.resposta), proximos = B.pedidos.filter((k) => k.inicio && k.status === "pago" && !passou(k)).sort((x, y) => x.inicio < y.inicio ? -1 : 1).slice(0, 5);
  const recusadas = B.anuncios.filter(mudancaRecusada), parados = B.anuncios.filter((a) => a.status === "ajuste" || a.status === "recusado" || a.status === "rascunho"), acabou = B.anuncios.filter((a) => a.status === "no_ar" && a.tipo === "produto" && a.estoque === 0);
  const semDados = b.casa && !B.dados ? [h("li", null, h("a", { class: "lp", href: "#dados" }, h("b", null, "Endereço e chave Pix"), h("span", { class: "medio pq" }, "Só fazem falta quando a Ágora for vender por aqui, com anúncio próprio.")), h("span", { class: "estado pede" }, "Completar"))] : [];
  const tarefas = [...semDados, ...fazer.map(linhaPedido), ...perguntas.map((q) => h("li", null, h("a", { class: "lp", href: "#perguntas" }, h("b", null, `Pergunta em ${q.anuncio}`), h("span", { class: "medio pq" }, q.texto)), h("span", { class: "estado pede" }, "Responder"))),
    ...parados.map((a) => h("li", null, h("a", { class: "lp", href: `#anuncio/${a.id}` }, h("b", null, a.titulo), h("span", { class: "medio pq" }, a.nota_equipe ?? "Ainda não foi para a conferência.")), h("span", { class: "estado pede" }, SITUACAO_ANUNCIO[a.status][0]))),
    ...recusadas.map((a) => h("li", null, h("a", { class: "lp", href: `#anuncio/${a.id}` }, h("b", null, a.titulo), h("span", { class: "medio pq" }, `A mudança não entrou. ${a.nota_equipe}`)), h("span", { class: "estado pede" }, "Ver recado"))),
    ...acabou.map((a) => h("li", null, h("a", { class: "lp", href: `#anuncio/${a.id}` }, h("b", null, a.titulo), h("span", { class: "medio pq" }, "Acabou o estoque. O anúncio aparece como esgotado.")), h("span", { class: "estado ruim" }, "Esgotado")))];
  return [aviso(), b.status === "em_conferencia" ? null : h("section", { class: "kpi", "aria-label": "Últimos 30 dias" }, [[reais(n.parte), "a sua parte em 30 dias"], [String(n.pedidos), "pedidos em 30 dias"], [b.nota ? Number(b.nota).toFixed(1).replace(".", ",") : "—", b.avaliacoes ? plural(b.avaliacoes, "avaliação", "avaliações") : "ainda sem avaliação"], [reais(B.dinheiro.disponivel), "sai no próximo repasse"]].map(([x, t]) => h("div", null, h("b", null, x), h("span", { class: "medio pq" }, t)))),
    h("section", null, h("h2", null, "Para fazer agora"), tarefas.length ? h("ul", { class: "linhas" }, tarefas) : h("p", { class: "medio" }, "Nada pendente.")),
    ["suspensa", "encerrada"].includes(b.status) ? null : h("section", { id: "avisos", hidden: true }),
    noAr() ? lembreteFeriados(B, recarregar) : null,
    proximos.length ? h("section", null, h("h2", null, "Próximos encontros"), lista(proximos, "")) : null,
    b.status === "em_conferencia" ? null : h("div", { class: "dois" }, h("section", { class: "pilha" }, h("h2", null, "Do anúncio ao pedido"), h("div", null, barra("Apareceu na lista", n.apareceu, n.apareceu), barra("Abriram o anúncio", n.abriu, n.apareceu), barra("Foram para a compra", n.escolheu, n.apareceu), barra("Pagaram", n.pagou, n.apareceu)),
      h("p", { class: "medio pq" }, n.apareceu < 30 ? "Os números crescem com os dias. Divulgar o link da banca é o que mais ajuda no começo." : n.abriu / n.apareceu < .05 ? "Pouca gente abre o anúncio. A foto e o título são o que se vê na lista: comece por eles." : n.escolheu / Math.max(1, n.abriu) < .05 ? "Muita gente abre e não segue. Conte melhor o que a pessoa recebe e responda às perguntas." : "O caminho está bom. Mais anúncios trazem mais gente.")),
      h("section", { class: "pilha" }, h("h2", null, "Pedidos por semana"), h("div", { class: "semana", role: "img", "aria-label": sem.map((s) => `semana de ${dataCurta(`${s.de}T12:00:00-03:00`)}: ${s.n}`).join("; ") }, sem.map((s) => h("div", null, s.n ? h("b", null, String(s.n)) : null, h("i", { style: `height:${(s.n / alto * 6.5).toFixed(2)}rem` }), h("span", null, dataCurta(`${s.de}T12:00:00-03:00`).slice(0, 5))))))),
    n.termos?.length ? h("section", null, h("h2", null, "O que procuravam quando acharam você"), h("p", { class: "medio" }, "Use estas palavras no título e na descrição."), h("div", { class: "chips", style: "margin-top:.75rem" }, n.termos.map((t) => h("span", { class: "chip" }, `${t.termo} (${t.n})`)))) : null,
    noAr() ? h("section", { class: "caixa pilha" }, h("h2", null, "Divulgue a sua banca"), h("p", { class: "medio" }, "O link abre a sua página, com todos os seus anúncios: ", h("b", null, `novaagora.org${linkBanca(b.slug)}`)), h("div", { class: "m-acoes" }, botao("Copiar o link", copiarBanca, ""),
      h("a", { class: "btn btn-linha", target: "_blank", rel: "noopener", href: `https://wa.me/?text=${encodeURIComponent(`Agora você encontra o meu trabalho no Mercado da Ágora, com pagamento protegido: https://novaagora.org${linkBanca(b.slug)}`)}` }, "Mandar no WhatsApp"))) : null];
}

// ---------- Anúncios, perguntas e dinheiro ----------

/** @param {boolean} [naPagina] dentro de "Editar a página": só links, porque pausar recarrega a tela e apagaria o que a pessoa escreveu. */
function vAnuncios(naPagina = false) {
  const acao = (a, x, ok) => async () => { await rpc("anuncio_acao", { p_id: a.id, p_acao: x }); toast(ok); await recarregar(); };
  return [h("div", { class: "m-cab" }, h("h2", null, naPagina ? "Os anúncios da sua página" : "Anúncios"), h("a", { class: "btn", href: "#anuncio/novo" }, "Criar anúncio")), B.anuncios.length ? h("ul", { class: "linhas" }, B.anuncios.map((a) => {
    const [t, c] = a.revisao ? ["Mudança em conferência", "pede"] : mudancaRecusada(a) ? ["Recado da equipe", "pede"] : a.tipo === "produto" && a.status === "no_ar" && !a.estoque ? ["Esgotado", "ruim"] : SITUACAO_ANUNCIO[a.status];
    const edita = a.youdraw ? "admin.html#mercado" : `#anuncio/${a.id}`;
    return h("li", null, h("a", { class: "item-compra lp2", href: edita }, h("span", { class: "capa" }, capa({ ...a, foto: a.fotos?.[0] })), h("span", null, h("b", null, a.titulo), h("br"), h("span", { class: "medio pq" }, a.youdraw ? `${reais(a.preco)}, feito pela YouDraw` : a.tipo === "produto" ? `${plural(a.estoque ?? 0, "peça", "peças")} a ${reais(a.preco)}` : `${reais(a.preco)}${a.avaliacoes ? `, nota ${String(a.nota).replace(".", ",")}` : ["no_ar", "pausado"].includes(a.status) ? ", ainda sem avaliação" : ""}`))),
      h("span", { class: `estado ${c}` }, t), h("span", { class: "m-acoes" }, h("a", { class: "btn btn-linha btn-pequeno", href: edita, "aria-label": `Editar ${a.titulo}` }, "Editar"), semFoto(a) ? h("a", { class: "btn btn-linha btn-pequeno", href: `#anuncio/${a.id}/fotos`, "aria-label": `Pôr foto em ${a.titulo}` }, "Pôr foto") : null, a.publicado_em ? h("a", { class: "btn btn-linha btn-pequeno", href: linkAnuncio(a.slug), target: "_blank" }, "Ver") : null,
        naPagina || a.youdraw ? null : h("a", { class: "btn btn-linha btn-pequeno", href: `#anuncio/novo/${a.id}`, "aria-label": `Duplicar ${a.titulo}` }, "Duplicar"),
        naPagina ? null : a.status === "no_ar" ? botao("Pausar", acao(a, "pausar", "Anúncio pausado.")) : a.status === "pausado" ? botao("Voltar", acao(a, "retomar", "Anúncio no ar.")) : null));
  })) : h("div", { class: "vazio" }, h("h3", null, "O primeiro anúncio"), h("p", null, "Escolha o que você faz melhor. Dá para criar outros depois."), h("a", { class: "btn", href: "#anuncio/novo" }, "Criar anúncio"))];
}

const responder = (x, nome, f) => h("form", { class: "pilha responde", "data-id": x.id, "data-f": nome }, campo(`r-${x.id}`, "Sua resposta", { rows: 3, minlength: 2, maxlength: 1000, required: true }, { tag: "textarea" }), h("p", { class: "aviso-form", role: "alert" }), h("div", null, h("button", { class: "btn btn-pequeno", type: "submit" }, f)));
const vPerguntas = () => h("div", { class: "cols" }, h("section", { class: "pilha" }, h("h2", null, "Perguntas"), h("p", { class: "medio" }, "A resposta aparece no anúncio e vai por e-mail para quem perguntou."), B.perguntas.length ? B.perguntas.map((q) => h("article", { class: "caixa pilha" }, h("div", null, h("p", { class: "medio pq" }, `${q.anuncio}, ${dia(q.em)}`), h("p", null, q.texto)), q.resposta ? h("div", { class: "resp" }, h("b", null, "Você respondeu"), h("p", null, q.resposta)) : responder(q, "banca_responder", "Responder"))) : h("p", null, "Nenhuma pergunta por enquanto.")),
  h("section", { class: "pilha" }, h("h2", null, "Avaliações"), B.avaliacoes.length ? B.avaliacoes.map((v) => h("article", { class: "caixa pilha" }, h("div", null, estrelas(v.nota), h("p", { class: "medio pq" }, `${v.nome}, ${v.anuncio ?? ""}, ${dataCurta(v.em)}`), v.texto ? h("p", null, v.texto) : null), v.resposta ? h("div", { class: "resp" }, h("b", null, "Você respondeu"), h("p", null, v.resposta)) : v.texto ? responder(v, "banca_responder_avaliacao", "Responder em público") : null)) : h("p", null, "As avaliações aparecem quando os primeiros pedidos forem concluídos.")));

const LANCAMENTO = { venda: "Venda", repasse: "Repasse", devolucao: "Devolução", ajuste: "Ajuste" };
const REPASSE = { preparado: ["Em conferência", ""], enviado: ["Enviado ao banco", ""], pago: ["Pago", "bom"], falhou: ["Não saiu", "ruim"], cancelado: ["Cancelado", ""] };
function vDinheiro() {
  const d = B.dinheiro, meio = (x) => dataCurta(`${x}T12:00:00-03:00`);
  return [h("h2", null, "Dinheiro"), h("section", { class: "kpi" }, [[d.disponivel, "disponível, sai no próximo repasse"], [d.a_liberar, d.proxima ? `liberado, cai a partir de ${meio(d.proxima)}` : "liberado, esperando o prazo do cartão"], [d.guardado, "guardado até a entrega ser confirmada"], [d.recebido, "já recebido"]].map(([x, t]) => h("div", null, h("b", null, reais(x)), h("span", { class: "medio pq" }, t)))),
    h("div", { class: "dois" }, h("div", { class: "pilha", style: "gap:2rem" }, h("section", null, h("h3", null, "Repasses"), B.repasses.length ? h("ul", { class: "linhas" }, B.repasses.map((r) => h("li", null, h("span", null, h("b", null, `Repasse nº ${r.numero}`), h("br"), h("span", { class: "medio pq" }, dataCurta(r.em))), h("span", { class: `estado ${REPASSE[r.status][1]}` }, REPASSE[r.status][0]), h("b", null, reais(r.valor)), r.comprovante ? h("a", { href: r.comprovante, target: "_blank", rel: "noopener" }, "Comprovante") : null))) : h("p", { class: "medio" }, "O primeiro aparece aqui depois da primeira venda concluída.")),
      h("section", null, h("h3", null, "Extrato"), B.extrato.length ? h("ul", { class: "linhas" }, B.extrato.map((l) => h("li", null, h("span", null, h("b", null, LANCAMENTO[l.tipo] ?? l.tipo), l.nota ? ` ${l.nota}` : "", h("br"), h("span", { class: "medio pq" }, `${dataCurta(l.em)}${l.valor > 0 ? `, disponível em ${meio(l.disponivel_em)}` : ""}`)), h("b", null, `${l.valor < 0 ? "− " : ""}${reais(Math.abs(l.valor))}`)))) : h("p", { class: "medio" },"Ainda sem movimento."))),
    h("aside", { class: "caixa pilha antes" }, h("h3", null, "Como o dinheiro sai"), h("p", { class: "medio" }, "Os repasses saem toda sexta-feira por Pix, a partir de R$ 20. No Pix, o valor fica disponível assim que quem comprou confirma. No cartão, cerca de 32 dias depois do pagamento, que é quando o banco paga."), Number(d.em_repasse) ? h("p", null, `${reais(d.em_repasse)} já estão num repasse em andamento.`) : null,
      B.dados && !B.dados.pix_conferido_em && B.banca.status !== "rascunho" ? h("div", { class: "faixa", style: "margin:0" }, "A sua chave Pix está em conferência. O repasse sai depois que a equipe conferir.") : null,
      h("p", null, h("a", { href: "#dados" }, "Mudar a chave Pix ou os meus dados"))))];
}

// ---------- Casca e rotas ----------

const ABAS = [["inicio", "Início", "casa"], ["pedidos", "Pedidos", "sacola"], ["anuncios", "Anúncios", "etiqueta"], ["agenda", "Agenda", "agenda"], ["dinheiro", "Dinheiro", "moeda"]];
/** O que mora dentro de outra aba: aparece como um segundo menu no alto dela. */
const DENTRO = { anuncios: [["anuncios", "Anúncios"], ["perguntas", "Perguntas e avaliações"]], dinheiro: [["dinheiro", "Saldo e repasses"], ["dados", "Dados e Pix"]] };
function casca(aba, ...conteudo) {
  const b = B.banca, novas = B.pedidos.filter(espera).length, perg = B.perguntas.filter((q) => !q.resposta).length;
  const [grupo, dentro] = Object.entries(DENTRO).find(([, l]) => l.some(([id]) => id === aba)) ?? [aba === "anuncio" ? "anuncios" : aba, null];
  const conta = { pedidos: novas, anuncios: perg, perguntas: perg }, bolha = (id) => conta[id] ? h("span", { class: "bolha" }, String(conta[id])) : null;
  // No celular o alto é uma linha só: o nome, a situação e Editar. Criar anúncio fica na aba Anúncios.
  montar(app, larg(h("div", { class: "m-cab cab-banca" }, h("div", { class: "item-compra" }, rosto(b), h("div", null, h("h1", null, b.nome), h("p", { class: "medio pq" }, { rascunho: "Ainda não foi para a conferência", em_conferencia: "Em conferência", ajuste: "Falta um ajuste", no_ar: b.pausada_ate ? "Pausada" : "No ar", pausada: "Pausada", suspensa: "Suspensa", encerrada: "Encerrada" }[b.status], noAr() ? h("span", { class: "so-celular" }, ". ", h("a", { href: linkBanca(b.slug), target: "_blank" }, "Ver a página")) : null))),
    h("div", { class: "m-acoes" }, noAr() ? h("a", { class: "btn btn-linha btn-pequeno nao-celular", href: linkBanca(b.slug), target: "_blank" }, "Ver a minha página") : null, h("a", { class: "btn btn-linha btn-pequeno", href: "#banca", "aria-label": "Editar a página", "aria-current": aba === "banca" ? "page" : null }, h("span", null, "Editar", h("span", { class: "nao-celular" }, " a página"))),
      // Nas telas que já têm este botão, e com a banca fechada, ele não se repete aqui.
      ["anuncios", "anuncio"].includes(aba) || ["suspensa", "encerrada"].includes(b.status) || abrindo(B) && !B.anuncios.length ? null : h("a", { class: "btn btn-linha btn-pequeno nao-celular", href: "#anuncio/novo" }, "Criar anúncio"))),
    h("nav", { class: "abas-m abas-banca", "aria-label": "Minha banca" }, ABAS.map(([id, t, i]) => h("a", { href: `#${id}`, "aria-current": id === grupo ? id === aba ? "page" : "true" : null }, ic(i), t, bolha(id)))),
    dentro ? h("nav", { class: "chips", "aria-label": ABAS.find(([id]) => id === grupo)?.[1] }, dentro.map(([id, t]) => h("a", { class: "chip", href: `#${id}`, "aria-current": id === aba ? "page" : null }, t, id === grupo ? null : bolha(id)))) : null, proximoPasso(aba), h("div", { class: "pilha", style: "gap:2rem", id: "corpo" }, conteudo)));
}

/** Preencher pede a tela inteira: sem as abas nem o alto da banca, só o assunto e a saída. */
const soUm = (titulo, sair) => montar(app, h("div", { class: "m-larg m-sec so-um" }, h("div", { class: "m-cab" }, h("h1", null, titulo), h("a", { href: sair }, "Sair")), h("div", { class: "pilha", id: "corpo" })));

async function tela() {
  clearTimeout(relogio);
  document.title = `${B ? "Minha banca" : "Abra a sua banca"} · Mercado da Ágora`;
  const [aba, id, parte] = (location.hash.slice(1) || "inicio").split("/");
  if (!B) { montar(app, h("div", { class: "m-larg m-sec so-um" }, h("div", null, h("h1", null, "Abra a sua banca"), h("p", { class: "medio" }, "O básico para começar. Depois você muda tudo quando quiser.", visitante ? [" Já tem uma banca? ", h("a", { href: "/entrar.html?volta=minha-banca.html" }, "Entre"), "."] : null)), comoFunciona(), h("div", { class: "caixa", id: "corpo" }))); formBanca($("corpo"), null, recarregar, { visitante }); return; }
  if (aba === "pedido") await abrirPedido(id);
  else if (aba === "pedidos") casca("pedidos", vPedidos());
  else if (aba === "anuncios") casca("anuncios", vAnuncios());
  else if (aba === "anuncio") {
    // #anuncio/novo/<id> começa com uma cópia do anúncio que já existe.
    const a = B.anuncios.find((x) => x.id === id), modelo = a ? null : B.anuncios.find((x) => x.id === parte);
    if (a?.youdraw) { location.replace("admin.html#mercado"); return; } // muda no painel, com o custo à vista
    if (a) casca("anuncio"); else soUm(modelo ? "Duplicar anúncio" : "Criar anúncio", abrindo(B) ? "#inicio" : "#anuncios");
    formAnuncio($("corpo"), B, a, recarregar, a ? parte : "", modelo);
    if (a && parte === "fotos") setTimeout(irParaFotos);
  }
  else if (aba === "agenda") { casca("agenda"); formAgenda($("corpo"), B, recarregar); }
  else if (aba === "perguntas") { casca("perguntas", vPerguntas()); for (const f of /** @type {NodeListOf<any>} */ (document.querySelectorAll(".responde"))) ligar(f, async (v) => { await rpc(f.dataset.f, { p_id: f.dataset.id, p_texto: Object.values(v)[0] }); toast("Resposta publicada."); await recarregar(); }); }
  else if (aba === "dinheiro") casca("dinheiro", vDinheiro());
  else if (aba === "banca" && id === "apresentacao" && abrindo(B) && B.banca.bio.length < 40) { soUm("Conte quem você é", "#inicio"); formSobre($("corpo"), B, recarregar); }
  else if (aba === "banca") { casca("banca", h("div", { id: "pagina" }), abrindo(B) && !B.anuncios.length ? null : h("div", { class: noAr() ? "dois" : "" }, h("section", null, vAnuncios(true)), noAr() ? ferias(recarregar) : null)); formBanca($("pagina"), B, recarregar, { inicio: id }); }
  else if (aba === "dados") { if (B.dados) casca("dados"); else soUm("Seus dados e Pix", "#inicio"); formDados($("corpo"), B, recarregar, id); }
  else { casca("inicio", vInicio()); avisosNoCelular($("avisos")); }
  if (["inicio", "pedidos", "pedido"].includes(aba)) relogio = setTimeout(vigiar, 30000);
}
/** De tempos em tempos olha se chegou pedido ou mensagem, sem apagar o que a pessoa escreve. */
async function vigiar() {
  const [aba, id] = (location.hash.slice(1) || "inicio").split("/");
  try {
    if (document.hidden) return;
    if (aba === "pedido") { const n = await rpc("banca_pedido", { p_id: id }); if (n.status !== K?.status) await abrirPedido(id); else if (n.mensagens.length !== K.mensagens.length) { K = n; conversa(); } }
    else { const n = await rpc("minha_banca"); if (JSON.stringify(n) !== JSON.stringify(B)) { B = n; await tela(); return; } }
  } catch { /* tenta de novo depois */ } finally { clearTimeout(relogio); if (["inicio", "pedidos", "pedido"].includes(aba)) relogio = setTimeout(vigiar, 30000); }
}

cabecalho();
try {
  // /vender abre esta página: quem ainda não tem conta preenche primeiro e cria a conta depois.
  const vender = location.pathname === "/vender";
  visitante = !await sessao();
  if (visitante && !vender && !MOCK) location.replace("/entrar.html?volta=minha-banca.html");
  else {
    if (!visitante) { esquecerVolta(); B = await rpc("minha_banca"); if (B) memoria.por(TEM_BANCA, 1); else memoria.tirar(TEM_BANCA); }
    if (B && vender) history.replaceState(null, "", `/minha-banca.html${location.hash}`);
    await tela();
    addEventListener("hashchange", () => { tela().catch((e) => montar($("corpo") ?? app, h("p", { class: "aviso-form" }, e.message))).then(() => scrollTo({ top: 0, behavior: "instant" })); });
  }
} catch (e) { montar(app, larg(h("h1", null, "A banca não abriu"), h("p", null, e.message), h("a", { class: "btn", href: "/minha-banca.html" }, "Tentar de novo"))); }
