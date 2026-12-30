// @ts-check
// Painel, aba Mercado (papel mercado): a fila de conferência (bancas, anúncios, problemas, atrasos e
// denúncias), as bancas, os repasses por Pix (só o fundador) e os números. Toda decisão passa pelas
// funções staff_* do banco, que conferem o papel; devolução e repasse passam pela Edge Function mercado.
import { el, formatDate, formatDateTime, openFile } from "./sb.js";
import { can, dialog, rpc, run, select, table } from "./painel-comum.js";
import { abrirArquivo, funcao } from "./mercado-base.js";
import { loja, precisaDeMim } from "./painel-youdraw.js";
import { categoria, duracao, foto, linkAnuncio, linkBanca, lugar, plural, quando, reais } from "./mercado-vistas.js";

const BANCA = { rascunho: "Rascunho", em_conferencia: "Em conferência", ajuste: "Esperando ajuste", no_ar: "No ar", pausada: "Em pausa", suspensa: "Suspensa", encerrada: "Encerrada" };
const ANUNCIO = { rascunho: "Rascunho", em_conferencia: "Em conferência", ajuste: "Esperando ajuste", no_ar: "No ar", pausado: "Pausado", recusado: "Não aprovado", encerrado: "Encerrado" };
const PEDIDO = { aguardando: "Esperando pagamento", pago: "Pago", enviado: "A caminho", entregue: "Entregue", concluido: "Concluído", problema: "Problema aberto", cancelado: "Cancelado", devolvido: "Devolvido" };
const TIPO = { hora: "Por vídeo", mensagem: "Por áudio, texto ou PDF", produto: "Produto físico", arquivo: "Arquivo digital" };
const REPASSE = { preparado: "Para pagar", enviado: "Enviado ao Asaas", pago: "Pago", falhou: "Não saiu", cancelado: "Cancelado" };
const PROBLEMA = { nao_chegou: "Não chegou", diferente: "Veio diferente do anúncio", nao_aconteceu: "O encontro não aconteceu", desisti: "Desistiu da compra", comportamento: "Comportamento de quem atendeu", outro: "Outra coisa" };
const MOTIVO_FILA = { nova: "Banca nova", texto: "Mudou o texto ou a foto", pix: "Mudou os dados ou a chave Pix" };
const PRONTOS = [
  ["", "Recados prontos"],
  ["O texto promete resultado. Conte o que você faz e como é o trabalho, sem garantir o que vai acontecer.", "Promete resultado"],
  ["O texto fala de cura ou de doença. A lei não permite: tire essa parte e fale da prática como cultura e contemplação.", "Fala de cura"],
  ["Falta dizer o que está incluído: duração, formato, o que a pessoa recebe e em quanto tempo.", "Falta o que inclui"],
  ["Use fotos suas, com boa luz, mostrando o seu trabalho. Fotos de banco de imagens ou de outra loja não passam.", "Foto que não é sua"],
  ["Tire telefone, link e rede social do texto. Aqui a conversa e o pagamento acontecem pelo site, que é o que protege os dois lados.", "Contato fora do site"],
  ["Não encontramos sinais públicos do seu trabalho. Mande um link em que dê para ver o que você já fez.", "Falta referência"],
];

const tag = (texto, tom = "") => el("span", { class: `tag${tom ? ` tag-${tom}` : ""}` }, texto);
const tomDe = (s) => ["no_ar", "pago", "concluido"].includes(s) ? "ok" : ["em_conferencia", "problema", "preparado"].includes(s) ? "ouro" : "";
const p = (...x) => el("p", {}, ...x);
const fino = (...x) => el("p", { class: "ajuda" }, ...x);
const btn = (texto, onclick, classe = "btn-linha btn-pequeno") => el("button", { type: "button", class: `btn ${classe}`, onclick }, texto);
const abre = (href, texto) => el("a", { href, target: "_blank", rel: "noopener" }, texto);
const texto = (t) => el("p", { class: "texto-livre" }, t || "(vazio)");
const dado = (rotulo, ...v) => el("div", {}, el("dt", { class: "rotulo" }, rotulo), el("dd", {}, ...v));
const documento = (d) => d?.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : d?.length === 14 ? d.replace(/(.{2})(.{3})(.{3})(.{4})(.{2})/, "$1.$2.$3/$4-$5") : d;

/** Quanto tempo está esperando: passa do prazo prometido (2 dias úteis) em vermelho. */
function espera(iso) {
  const h = (Date.now() - new Date(iso).getTime()) / 36e5;
  return el("span", { class: h > 48 ? "prazo-curto" : "ajuda" }, h < 1 ? "chegou agora" : h < 24 ? `há ${plural(Math.floor(h), "hora", "horas")}` : `há ${plural(Math.floor(h / 24), "dia", "dias")}`);
}

let aba = "fila";
/** Por que o Melhor Envio não ligou (supabase/functions/mercado, voltouDoEnvio). @type {Record<string, string>} */
const VOLTA = { negado: "A autorização não foi dada no Melhor Envio.", vencido: "O pedido de autorização venceu. Ligue de novo.", erro: "O Melhor Envio não concluiu a ligação. Confira o Client ID, o Secret e o endereço de volta." };

export async function renderMercadoAdmin(area) {
  const [d, esperas, envio, casa] = await Promise.all([rpc("staff_mercado"), rpc("staff_mercado_esperas").catch(() => []), rpc("staff_mercado_envio").catch(() => null), can("fundador") ? rpc("staff_youdraw").catch(() => null) : null]);
  Object.assign(d, { esperas, envio });
  // Perguntar já renova a chave do Melhor Envio, mesmo em semana sem nenhuma cotação.
  if (envio?.desde) funcao({ acao: "frete" }).catch(() => {});
  // De volta da página de autorização do Melhor Envio.
  const volta = new URLSearchParams(location.search).get("envio");
  if (volta) {
    history.replaceState(null, "", `${location.pathname}#mercado`);
    aba = "bancas";
    run(() => { if (volta !== "ligado") throw new Error(VOLTA[volta] ?? VOLTA.erro); }, "Melhor Envio ligado.");
  }
  const recarregar = () => renderMercadoAdmin(area).catch((e) => run(() => { throw e; }));
  const naFila = d.bancas_fila.length + d.anuncios_fila.length + d.problemas.length + d.atrasados.length + d.denuncias.length;
  const aPagar = (d.repasses ?? []).filter((r) => r.status === "preparado" || r.sem_retorno).length;
  const abas = [["fila", "Para conferir", naFila, fila], ["bancas", "Bancas", 0, bancas], ...(can("fundador") && d.repasses ? [["repasses", "Repasses", aPagar, repasses]] : []), ...(casa ? [["loja", "Loja da Ágora", precisaDeMim(casa), () => loja(casa, recarregar, verPedido)]] : []), ["numeros", "Números", 0, numeros]];
  const corpo = el("div", {});
  const barra = el("div", { class: "abas abas-dentro", role: "tablist", "aria-label": "Partes do Mercado" });
  const mostrar = (id) => {
    const a = abas.find((x) => x[0] === id) ?? abas[0];
    aba = a[0];
    for (const b of barra.children) b.setAttribute("aria-selected", String(b.getAttribute("data-parte") === aba));
    corpo.replaceChildren(...[a[3](d, recarregar)].flat());
  };
  for (const [id, rotulo, n] of abas) barra.append(el("button", { type: "button", role: "tab", "data-parte": id, onclick: () => mostrar(id) }, rotulo, n ? el("span", { class: "conta" }, String(n)) : null));
  area.replaceChildren(el("div", { class: "linha-acao" }, el("h2", {}, "Mercado"), abre("/mercado", "Abrir o Mercado")), barra, corpo);
  mostrar(aba);
}

// ---------- Para conferir ----------

const item = (titulo, sub, direita, ...acoes) => el("li", { class: "linha-acao" }, el("div", {}, el("strong", {}, titulo), el("span", { class: "ajuda bloco-linha" }, sub)), el("div", { class: "lado" }, direita, ...acoes));
const bloco = (titulo, l, vazio, linha) => el("section", { class: "bloco" }, el("h3", {}, titulo, l.length ? ` (${l.length})` : ""), l.length ? el("ul", { class: "lista-filetes" }, l.map(linha)) : fino(vazio));

function fila(d, recarregar) {
  return [
    bloco("Bancas", d.bancas_fila, "Nenhuma banca esperando.", (b) => item(b.nome, [b.oficio, lugar(b), b.motivo === "nova" ? plural(b.anuncios, "anúncio", "anúncios") : ""].filter(Boolean).join(", "),
      [tag(MOTIVO_FILA[b.motivo], b.motivo === "nova" ? "ouro" : ""), espera(b.desde)], btn("Conferir", () => verBanca(b.id, recarregar), "btn-pequeno"))),
    bloco("Anúncios", d.anuncios_fila, "Nenhum anúncio esperando.", (a) => item(a.titulo, `${a.banca}, ${TIPO[a.tipo].toLowerCase()}, ${reais(a.preco)}`,
      [...a.alertas.map((x) => el("span", { class: "tag tag-alerta" }, x)), tag(a.novo ? "Anúncio novo" : "Mudança"), espera(a.revisao_em ?? a.enviado_em)], btn("Conferir", () => verAnuncio(a, recarregar), "btn-pequeno"))),
    bloco("Problemas abertos", d.problemas, "Nenhum problema aberto.", (k) => item(`Pedido nº ${k.numero}: ${k.titulo}`, `${k.nome} comprou de ${k.banca}, ${reais(k.total)}. ${PROBLEMA[k.problema.motivo] ?? ""}`,
      [el("span", { class: new Date(k.problema.prazo) < new Date(Date.now() + 864e5) ? "prazo-curto" : "ajuda" }, `Decidir até ${formatDate(k.problema.prazo)}`)], btn("Decidir", () => verPedido(k.id, recarregar), "btn-pequeno"))),
    bloco("Atrasados", d.atrasados, "Tudo dentro do prazo.", (k) => item(`Pedido nº ${k.numero}: ${k.titulo}`, `${k.banca} para ${k.nome}, ${reais(k.total)}`,
      [el("span", { class: "prazo-curto" }, `Prazo era ${formatDate(k.prazo_em)}`)], btn("Ver", () => verPedido(k.id, recarregar)))),
    bloco("Denúncias", d.denuncias, "Nenhuma denúncia.", (x) => item(x.anuncio, `${x.banca}. ${x.motivo}${x.texto ? `: “${x.texto}”` : ""}`, [espera(x.em)], abre(linkAnuncio(x.slug), "Ver o anúncio"), btn("Encerrar", () => denuncia(x, recarregar)))),
  ];
}

function denuncia(x, recarregar) {
  const nota = el("textarea", { rows: "3", id: "dn-nota" });
  const dlg = dialog("Encerrar a denúncia", el("div", { class: "ficha" }, p(el("strong", {}, x.anuncio), `, de ${x.banca}`), texto(`${x.motivo}. ${x.texto ?? ""}`), x.email ? fino(`Quem avisou: ${x.email}`) : null,
    el("div", {}, el("label", { for: "dn-nota" }, "O que foi decidido"), nota), fino("Para tirar o anúncio do ar, abra a banca e pause o anúncio antes de encerrar.")),
    [btn("Encerrar a denúncia", async () => { if (await run(() => rpc("staff_denuncia_resolver", { p_id: x.id, p_decisao: nota.value.trim() || "Sem problema." }), "Denúncia encerrada.")) { dlg.close(); recarregar(); } }, "")]);
}

/** Pergunta antes de fazer. Com rotulo, pede um texto e o entrega a fazer. */
function perguntar(titulo, explica, botao, fazer, rotulo = "") {
  const c = el("input", { id: "pg-texto", type: "text", maxlength: "200" });
  const dlg = dialog(titulo, el("div", { class: "ficha" }, p(explica), rotulo ? el("div", {}, el("label", { for: "pg-texto" }, rotulo), c) : null),
    [btn("Voltar", () => dlg.close()), btn(botao, (ev) => { ev.currentTarget.disabled = true; dlg.close(); fazer(c.value.trim()); }, "")]);
}

/** Campo de recado com textos prontos. Devolve [nó, () => valor].
 * @returns {[HTMLElement, () => string | null]} */
function recado(rotulo) {
  const t = el("textarea", { rows: "4", id: "mk-recado", maxlength: "1000" });
  const s = select(PRONTOS, "", { "aria-label": "Recados prontos", onchange: (e) => { if (e.target.value) t.value = [t.value.trim(), e.target.value].filter(Boolean).join("\n\n"); e.target.value = ""; t.focus(); } });
  return [el("div", { class: "recado" }, el("div", { class: "linha-acao" }, el("label", { for: "mk-recado" }, rotulo), s), t), () => t.value.trim() || null];
}

// ---------- Uma banca ----------

async function verBanca(id, recarregar) {
  const x = await run(() => rpc("staff_mercado_banca", { p_id: id }));
  if (!x?.banca) return;
  const b = x.banca, v = x.dados, r = b.revisao;
  const [campo, nota] = recado("Recado para quem vende (vai por e-mail no ajuste, na recusa e na suspensão)");
  const age = (acao, ok) => async () => { if (await run(() => rpc("staff_banca_decidir", { p_id: id, p_acao: acao, p_nota: nota() }), ok)) { dlg.close(); recarregar(); } };
  const e = v?.endereco ?? {};
  const prontos = x.anuncios.filter((a) => a.status === "em_conferencia" && !a.alertas.length).length;
  const comAlerta = x.anuncios.filter((a) => a.status === "em_conferencia" && a.alertas.length).length;
  const mesmaChave = v && ["CPF", "CNPJ"].includes(v.pix_tipo) && v.pix_chave.replace(/\W/g, "") === v.documento;
  const acoes = {
    em_conferencia: [btn("Pedir ajuste", age("ajuste", "Pedido de ajuste enviado.")), btn(prontos ? `Aprovar a banca e ${plural(prontos, "anúncio", "anúncios")}` : "Aprovar a banca", age("aprovar", "A banca está no ar."), "")],
    ajuste: [btn("Aprovar assim mesmo", age("aprovar", "A banca está no ar."))],
    no_ar: [btn("Suspender", age("suspender", "Banca suspensa.")), btn("Encerrar", age("encerrar", "Banca encerrada."))],
    pausada: [btn("Suspender", age("suspender", "Banca suspensa.")), btn("Encerrar", age("encerrar", "Banca encerrada."))],
    suspensa: [btn("Encerrar", age("encerrar", "Banca encerrada.")), btn("Voltar ao ar", age("reativar", "A banca voltou ao ar."), "")],
  }[b.status] ?? [];
  if (r) acoes.push(btn("Recusar a mudança", age("recusar_texto", "A versão anterior continua no ar.")), btn("Aceitar a mudança", age("aprovar_texto", "Mudança no ar."), ""));
  if (v && !v.pix_conferido_em && ["no_ar", "pausada"].includes(b.status)) acoes.push(btn("Dados e Pix conferidos", age("conferir_pix", "Conferido. Os repasses voltam a sair."), ""));

  const dlg = dialog(b.nome, el("div", { class: "ficha" },
    el("div", { class: "ficha-topo" }, b.foto ? el("img", { class: "mk-foto", src: foto(b.foto, true), alt: "" }) : null, el("div", {}, p(tag(BANCA[b.status], tomDe(b.status)), " ", [b.oficio, lugar(b)].filter(Boolean).join(", ")),
      b.status === "rascunho" ? null : p(abre(linkBanca(b.slug), "Ver a página da banca")), b.nota_equipe ? fino(`Último recado: ${b.nota_equipe}`) : null)),
    x.alertas.length ? el("div", { class: "mk-alerta" }, p(el("strong", {}, "O texto pede atenção: "), x.alertas.join("; ").toLowerCase(), ".")) : null,
    r ? mudancas(b, r, { nome: "Nome", oficio: "O que faz", bio: "Apresentação", destaques: "Destaques", foto: "Foto do retrato", foto_capa: "Foto da capa" })
      : el("section", {}, el("h3", {}, "Apresentação"), b.foto_capa ? el("img", { class: "mk-capa", src: foto(b.foto_capa), alt: "Foto da capa" }) : null, texto(b.bio), b.destaques.length ? el("ul", {}, b.destaques.map((t) => el("li", {}, t))) : null),
    v ? el("section", {}, el("h3", {}, "Quem vende"), el("dl", { class: "ficha-dados" },
      dado("Nome", v.nome_legal), dado(v.tipo_documento.toUpperCase(), documento(v.documento)), v.nascimento ? dado("Nascimento", formatDate(`${v.nascimento}T12:00:00-03:00`)) : null,
      dado("E-mail da conta", x.email), v.telefone ? dado("Telefone", v.telefone) : null,
      dado("Endereço", `${e.rua}, ${e.numero}${e.complemento ? `, ${e.complemento}` : ""}. ${e.bairro}, ${e.cidade}/${e.uf}. CEP ${e.cep}`),
      dado("Onde se vê o trabalho", v.links ? v.links.split(/[\s,;]+/).filter(Boolean).map((l) => el("span", { class: "bloco-linha" }, /^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/i.test(l) ? abre(/^https?:/i.test(l) ? l : `https://${l}`, l) : l)) : "Não informou"),
      dado("Chave Pix", v.pix_chave, el("span", { class: "ajuda bloco-linha" }, mesmaChave ? "É o mesmo documento da banca." : "Antes de cada repasse, o Asaas confere se a chave é da mesma pessoa."), v.pix_conferido_em ? null : tag("Falta conferir", "ouro")))) : fino("Ainda não preencheu os dados e a chave Pix."),
    b.casa ? fino("É a banca da casa: os termos do vendedor não se aplicam.") : fino(`Aceitou os termos do vendedor em ${formatDateTime(b.termos_em)} (versão de ${b.termos_versao.split("-").reverse().join("/")}).`),
    el("section", {}, el("h3", {}, "Anúncios"), comAlerta ? fino(`${plural(comAlerta, "anúncio com alerta fica", "anúncios com alerta ficam")} na fila para decidir um a um.`) : null,
      x.anuncios.length ? el("ul", { class: "lista-filetes" }, x.anuncios.map((a) => item(a.titulo, `${TIPO[a.tipo]}, ${reais(a.preco)}`, [...a.alertas.map((t) => el("span", { class: "tag tag-alerta" }, t)), tag(ANUNCIO[a.status], tomDe(a.status)), a.destaque ? tag("Nos destaques", "ouro") : null],
        a.destaque || a.status === "no_ar" ? btn(a.destaque ? "Tirar dos destaques" : "Pôr nos destaques", async () => {
          if (await run(() => rpc("staff_mercado_destacar", { p_anuncio: a.id, p_sim: !a.destaque }), a.destaque ? "Saiu dos destaques." : "Entrou nos destaques do início do Mercado.")) { dlg.close(); verBanca(id, recarregar); }
        }) : null,
        btn("Ver", () => { dlg.close(); verAnuncio({ ...a, banca: b.nome, banca_status: b.status, novo: a.status === "em_conferencia" }, () => { recarregar(); verBanca(id, recarregar); }); })))) : fino("Nenhum anúncio.")),
    x.pedidos.length ? el("section", {}, el("h3", {}, "Dinheiro e pedidos"), el("dl", { class: "ficha-dados" }, dado("Guardado", reais(x.dinheiro.guardado)), dado("Disponível", reais(x.dinheiro.disponivel)), dado("Esperando o cartão", reais(x.dinheiro.a_liberar)), dado("Já recebido", reais(x.dinheiro.recebido))),
      el("ul", { class: "lista-filetes" }, x.pedidos.map((k) => item(`Nº ${k.numero}: ${k.titulo}`, `${k.nome}, ${formatDate(k.pago_em)}, ${reais(k.total)}`, [tag(PEDIDO[k.status], tomDe(k.status))], btn("Ver", () => { dlg.close(); verPedido(k.id, recarregar); }))))) : null,
    x.avaliacoes.length ? el("section", {}, el("h3", {}, "Avaliações"), fino("Só sai do ar avaliação com ofensa, dado pessoal ou fraude. Nota baixa fica."),
      el("ul", { class: "lista-filetes" }, x.avaliacoes.map((a) => item(`${a.nota} de 5, ${a.nome}`, a.texto || "Sem comentário", [a.oculta ? tag("Escondida") : null], btn(a.oculta ? "Mostrar de novo" : "Esconder", async () => {
        const motivo = a.oculta ? null : nota();
        if (await run(() => rpc("staff_avaliacao_ocultar", { p_id: a.id, p_sim: !a.oculta, p_motivo: motivo }), "Pronto.")) { dlg.close(); verBanca(id, recarregar); }
      }))))) : null,
    acoes.length || x.avaliacoes.length ? campo : null), acoes);
}

/** O que está no ar ao lado do que a pessoa quer pôr. */
function mudancas(antes, depois, nomes) {
  const mostra = (k, v) => k === "foto_capa" && v ? el("img", { class: "mk-capa", src: foto(v), alt: "" }) : ["foto", "foto_capa", "fotos"].includes(k) ? [v].flat().some(Boolean) ? el("div", { class: "mk-fotos" }, [v].flat().filter(Boolean).map((f) => el("img", { src: foto(f, true), alt: "" }))) : fino("Sem foto: aparece o desenho.") : texto(Array.isArray(v) ? v.join("\n") : String(v ?? ""));
  return el("section", {}, el("h3", {}, "O que mudou"), Object.keys(nomes).filter((k) => k in depois && JSON.stringify(depois[k]) !== JSON.stringify(antes[k])).map((k) => el("div", { class: "mk-dupla" }, el("h4", {}, nomes[k]),
    el("div", {}, el("span", { class: "ajuda" }, "No ar"), mostra(k, antes[k])), el("div", {}, el("span", { class: "ajuda" }, "Como quer deixar"), mostra(k, depois[k])))));
}

// ---------- Um anúncio ----------

function verAnuncio(a, recarregar) {
  const [campo, nota] = recado("Recado para quem vende (vai por e-mail no ajuste e na recusa)");
  const age = (acao, ok) => async () => { if (await run(() => rpc("staff_anuncio_decidir", { p_id: a.id, p_acao: acao, p_nota: nota() }), ok)) { dlg.close(); recarregar(); } };
  const decide = a.status === "em_conferencia" || a.revisao;
  const esperaBanca = a.status === "em_conferencia" && !["no_ar", "pausada"].includes(a.banca_status);
  const acoes = decide ? [btn("Recusar", age("recusar", "Recusado.")), btn("Pedir ajuste", age("ajuste", "Pedido de ajuste enviado.")), esperaBanca ? null : btn(a.revisao ? "Aceitar a mudança" : "Aprovar", age("aprovar", "No ar."), "")]
    : ["no_ar", "pausado"].includes(a.status) ? [btn("Tirar do ar", age("pausar", "Fora do ar."))] : [];
  const arquivo = a.revisao?.arquivo ?? a.arquivo;
  const dlg = dialog(a.titulo, el("div", { class: "ficha" },
    p(tag(ANUNCIO[a.status], tomDe(a.status)), ` ${a.banca}`),
    a.alertas.length ? el("div", { class: "mk-alerta" }, p(el("strong", {}, "O texto pede atenção: "), a.alertas.join("; ").toLowerCase(), ".")) : null,
    a.revisao ? mudancas(a, a.revisao, { titulo: "Título", categoria: "Categoria", resumo: "Resumo", descricao: "Descrição", detalhe: "Detalhe", inclui: "O que inclui", cuidado: "Cuidados", pede: "O que pergunta a quem compra", fotos: "Fotos", arquivo_nome: "Arquivo" }) : el("div", { class: "mk-an" },
      a.fotos.length ? el("div", { class: "mk-fotos" }, a.fotos.map((f) => el("a", { href: foto(f), target: "_blank", rel: "noopener" }, el("img", { src: foto(f, true), alt: "Foto do anúncio" })))) : fino("Sem fotos: aparece com a gravura da categoria."),
      el("h3", {}, "Resumo"), texto(a.resumo), el("h3", {}, "Descrição"), texto(a.descricao),
      a.inclui.length ? [el("h3", {}, "O que inclui"), el("ul", {}, a.inclui.map((t) => el("li", {}, t)))] : null, a.cuidado ? [el("h3", {}, "Cuidados"), texto(a.cuidado)] : null),
    el("dl", { class: "ficha-dados" }, dado("Preço", reais(a.preco), a.pacote ? ` + envio pelo CEP (${a.pacote.peso / 1000} kg, ${a.pacote.c} × ${a.pacote.l} × ${a.pacote.a} cm)` : a.frete > 0 ? ` + ${reais(a.frete)} de envio` : ""), dado("Categoria", categoria(a.categoria)?.nome ?? a.categoria), dado("Tipo", TIPO[a.tipo]),
      a.duracao_min ? dado("Duração", duracao(a.duracao_min)) : null, a.vagas > 1 ? dado("Vagas por horário", String(a.vagas)) : null, a.datas.length ? dado("Datas", a.datas.map((t) => quando(t)).join("; ")) : null,
      a.tipo === "produto" ? dado("Estoque", a.variantes && !a.youdraw ? a.variantes.map((v) => `${[v.cor, v.tamanho].filter(Boolean).join(" ")}: ${v.qtd}`).join(", ") : String(a.estoque)) : null, ["mensagem", "produto"].includes(a.tipo) ? dado("Prazo", `Até ${plural(a.prazo_dias, "dia útil", "dias úteis")}`) : null, a.pede ? dado("Pergunta a quem compra", a.pede) : null,
      arquivo ? dado("Arquivo à venda", el("button", { type: "button", class: "link", onclick: (ev) => openFile(ev, "mercado-arquivos", arquivo) }, a.revisao?.arquivo_nome ?? a.arquivo_nome ?? "Abrir")) : null),
    ["no_ar", "em_conferencia", "pausado", "ajuste"].includes(a.status) ? p(abre(linkAnuncio(a.slug), "Ver como fica na página")) : null,
    esperaBanca ? fino("Este anúncio espera a banca ser aprovada.") : null,
    acoes.length ? campo : null), acoes);
}

// ---------- Um pedido ----------

const QUEM = { comprador: "Quem comprou", banca: "Quem vende", equipe: "Equipe da Ágora", sistema: "Registro" };

async function verPedido(id, recarregar) {
  const k = await run(() => rpc("staff_pedido", { p_id: id }));
  if (!k?.id) return;
  const nota = el("textarea", { rows: "4", id: "pd-nota", maxlength: "2000" });
  const valor = el("input", { id: "pd-valor", inputmode: "decimal", placeholder: "Ex.: 50,00" });
  const aberto = ["pago", "enviado", "entregue", "problema"].includes(k.status);
  const resta = k.total - k.devolvido;
  const fim = async (f, ok) => { if (await run(f, ok)) { dlg.close(); recarregar(); } };
  const decisao = () => { const t = nota.value.trim(); if (t.length < 5) throw new Error("Escreva a decisão: os dois lados recebem."); return t; };
  const devolver = (v) => () => run(() => {
    const t = decisao();
    perguntar("Devolver o valor", `Devolver ${reais(v ?? resta)} a ${k.nome}? O valor sai da conta do Asaas e não dá para desfazer.`, "Devolver", () => fim(async () => {
      await funcao({ acao: "devolver", pedido: id, equipe: true, motivo: t, valor: v ?? undefined });
      if (v && v < resta) await rpc("staff_pedido_liberar", { p_id: id, p_nota: "O restante do valor fica com quem vendeu, e o pedido está encerrado." });
    }, "Decisão registrada. Os dois lados foram avisados."));
  });
  const parte = () => {
    const v = Number(valor.value.replace(/\./g, "").replace(",", "."));
    if (!(v > 0) || v >= resta) return run(() => { throw new Error(`Escreva um valor entre R$ 0,01 e ${reais(resta - .01)}.`); });
    return devolver(v)();
  };
  const dlg = dialog(`Pedido nº ${k.numero}`, el("div", { class: "ficha" },
    p(tag(PEDIDO[k.status], tomDe(k.status)), ` ${k.titulo}`),
    k.problema ? el("div", { class: "mk-alerta" }, p(el("strong", {}, `${PROBLEMA[k.problema.motivo] ?? "Problema"}. `), `“${k.problema.texto}”`), fino(`A banca responde até ${formatDate(k.problema.prazo_banca)}; a equipe decide até ${formatDate(k.problema.prazo)}.`)) : null,
    el("dl", { class: "ficha-dados" }, dado("Quem comprou", k.nome, el("span", { class: "ajuda bloco-linha" }, k.email)), dado("Quem vende", k.banca), dado("Valor", reais(k.total), el("span", { class: "ajuda bloco-linha" }, `${k.metodo === "pix" ? "Pix" : "Cartão"}, ${formatDate(k.pago_em)}`)),
      dado("Parte da banca", reais(k.parte)), dado("Comissão", reais(k.comissao)), k.devolvido > 0 ? dado("Já devolvido", reais(k.devolvido)) : null, k.inicio ? dado("Horário", quando(k.inicio, true)) : null, k.prazo_em ? dado("Prazo de entrega", formatDate(k.prazo_em)) : null,
      k.rastreio ? dado("Rastreio", `${k.transportadora ?? ""} ${k.rastreio}`) : null, k.tipo === "arquivo" ? dado("Baixou o arquivo", k.baixado_em ? formatDateTime(k.baixado_em) : "Ainda não") : null, k.motivo ? dado("Motivo", k.motivo) : null),
    el("section", {}, el("h3", {}, "Conversa"), k.mensagens.length ? el("ol", { class: "mk-conversa" }, k.mensagens.map((m) => el("li", { class: `de-${m.autor}` }, el("span", { class: "ajuda" }, `${QUEM[m.autor]}, ${formatDateTime(m.em)}`), m.texto ? texto(m.texto) : null,
      m.arquivo ? el("button", { type: "button", class: "link", onclick: () => abrirArquivo({ pedido: id, mensagem: m.id }) }, m.nome ?? "Abrir o arquivo") : null))) : fino("Ninguém escreveu ainda.")),
    aberto || k.status === "concluido" ? el("section", {}, el("h3", {}, aberto ? "Escrever ou decidir" : "Devolver depois de concluído"),
      el("label", { for: "pd-nota" }, "Mensagem (os dois lados recebem)"), nota,
      aberto ? el("div", { class: "linha-campos mk-parte" }, el("div", {}, el("label", { for: "pd-valor" }, "Devolver só uma parte (R$)"), valor), btn("Devolver a parte e liberar o resto", parte)) : fino("O valor já lançado para a banca é descontado do próximo repasse dela.")) : null),
    [aberto ? btn("Só escrever", () => fim(() => rpc("staff_pedido_escrever", { p_id: id, p_texto: nota.value }), "Mensagem enviada aos dois.")) : null,
      aberto ? btn("Liberar para a banca", () => fim(() => rpc("staff_pedido_liberar", { p_id: id, p_nota: nota.value }), "Pedido concluído e valor liberado.")) : null,
      aberto || k.status === "concluido" ? btn(`Devolver ${reais(resta)}`, devolver(null), "") : null].filter(Boolean));
}

// ---------- Bancas ----------

function bancas(d, recarregar) {
  const alvo = el("div", {});
  const busca = el("input", { type: "search", placeholder: "Nome da banca", "aria-label": "Procurar banca", oninput: () => pinta() });
  const st = select([["", "Todas as situações"], ...Object.entries(BANCA).filter(([k]) => k !== "encerrada")], "", { "aria-label": "Situação", onchange: () => pinta() });
  const pinta = () => alvo.replaceChildren(table([
    { label: "Banca", render: (b) => el("button", { type: "button", class: "link", onclick: () => verBanca(b.id, recarregar) }, b.nome) },
    { label: "Situação", render: (b) => tag(BANCA[b.status], tomDe(b.status)) },
    { label: "Anúncios no ar", render: (b) => String(b.anuncios) },
    { label: "Vendas", render: (b) => String(b.vendas) },
    { label: "Nota", render: (b) => b.nota ? `${Number(b.nota).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} (${b.avaliacoes})` : "Sem nota" },
    { label: "No prazo", render: (b) => b.no_prazo == null ? "Ainda sem dados" : `${b.no_prazo}%` },
  ], d.bancas.filter((b) => (!st.value || b.status === st.value) && b.nome.toLowerCase().includes(busca.value.trim().toLowerCase())), "Nenhuma banca aqui."));
  pinta();
  return el("section", { class: "bloco" }, fino("Para convidar alguém, mande o endereço novaagora.org/vender. A pessoa cria a conta e a banca, e tudo passa por aqui antes de ir ao ar."), el("div", { class: "filtros" }, busca, st), alvo, d.envio ? correios(d.envio) : null);
}

/** A cotação pelo CEP: uma autorização só, do fundador, e o servidor cuida do resto. */
function correios(e) {
  const ligar = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    const r = await run(() => funcao({ acao: "ligar-envio" }));
    if (r?.url) location.assign(r.url); else b.disabled = false;
  };
  return el("section", { class: "bloco envio-cep" }, el("div", { class: "linha-acao" }, el("h3", {}, "Envio pelo CEP"), tag(e.ligado ? "Ligado" : "Desligado", e.ligado ? "ok" : "ouro")),
    fino(e.ligado ? `Ligado ao Melhor Envio desde ${formatDate(e.desde)}. A chave se renova sozinha.` : "Sem a ligação com o Melhor Envio, quem vende só tem a opção de um valor único para o Brasil todo.", e.anuncios ? ` ${plural(e.anuncios, "anúncio no ar usa", "anúncios no ar usam")} o preço dos Correios.` : ""),
    can("fundador") ? btn(e.ligado ? "Ligar de novo" : "Ligar o Melhor Envio", ligar) : e.ligado ? null : fino("Só o fundador pode ligar."));
}

// ---------- Repasses ----------

function repasses(d, recarregar) {
  const x = d.a_repassar, pagar = d.repasses.filter((r) => r.status === "preparado"), soma = pagar.reduce((n, r) => n + Number(r.valor), 0);
  const enviar = async (l) => {
    let bons = 0;
    for (const r of l) if (await run(() => funcao({ acao: "repassar", repasse: r.id }))) bons++;
    if (bons) await run(async () => {}, bons === 1 ? "Repasse enviado ao Asaas." : `${bons} repasses enviados ao Asaas.`);
    recarregar();
  };
  const confirmar = (l, total) => {
    const dlg = dialog(l.length === 1 ? `Repasse nº ${l[0].numero}` : `${l.length} repasses`, el("div", { class: "ficha" }, p("Vai sair da conta do Asaas por Pix: ", el("strong", {}, reais(total)), "."),
      el("ul", { class: "lista-filetes" }, l.map((r) => item(r.banca, `Chave ${r.pix_chave}`, [el("strong", {}, reais(r.valor))]))), fino("Se a conta do Asaas pede autorização para transferir, o Pix só sai depois que ela for dada lá.")),
      [btn("Enviar ao Asaas", (ev) => { ev.currentTarget.disabled = true; dlg.close(); enviar(l); }, "")]);
  };
  const marcar = (r, acao, titulo, explica, rotulo, ok) => () => perguntar(titulo, `Repasse nº ${r.numero}, ${r.banca}, ${reais(r.valor)}. ${explica}`, titulo, async (nota) => {
    if (await run(() => rpc("staff_repasse", { p_id: r.id, p_acao: acao, p_nota: nota || null }), ok)) recarregar();
  }, rotulo);
  const topo = el("div", { class: "numeros mk-numeros" }, cartaoNumero(reais(x.disponivel), "liberado e ainda sem repasse"), cartaoNumero(reais(soma), `em ${plural(pagar.length, "repasse para pagar", "repasses para pagar")}`), cartaoNumero(reais(d.guardado), "guardado até a entrega ser confirmada"));
  // Os que já saíram: o Asaas diz se o Pix foi feito (agora, em 5 e em 25 segundos), e a lista se acerta sozinha.
  const olhar = async (esperas) => {
    const r = await funcao({ acao: "conferir" }).catch(() => null);
    if (r?.mudaram) recarregar();
    else if (esperas.length) setTimeout(() => { if (topo.isConnected) olhar(esperas.slice(1)); }, esperas[0]);
  };
  if (d.repasses.some((r) => r.status === "enviado")) olhar([5000, 20000]);
  return [
    topo,
    el("section", { class: "bloco mk-repasses" }, el("div", { class: "linha-acao" }, el("h3", {}, "Repasses por Pix"), el("div", { class: "lado" },
      btn("Preparar agora", async () => { const n = await run(() => rpc("staff_repasses_preparar")); if (n !== false) { await run(async () => {}, Number(n) > 0 ? `${plural(Number(n), "repasse preparado", "repasses preparados")}.` : "Nenhuma banca com R$ 20 ou mais liberados."); recarregar(); } }),
      pagar.length > 1 ? btn(`Enviar os ${pagar.length} ao Asaas`, () => confirmar(pagar, soma), "btn-pequeno") : null)),
      fino("O site prepara os repasses toda sexta-feira, a partir de R$ 20 por banca.", x.sem_pix ? ` ${plural(x.sem_pix, "banca espera", "bancas esperam")} a conferência da chave Pix para receber.` : ""),
      table([
        { label: "Nº", render: (r) => String(r.numero) },
        { label: "Banca", render: (r) => el("span", {}, r.banca, el("span", { class: "ajuda bloco-linha" }, r.pix_chave)) },
        { label: "Valor", render: (r) => reais(r.valor) },
        { label: "Situação", render: (r) => el("span", {}, tag(r.sem_retorno ? "Sem resposta" : REPASSE[r.status], tomDe(r.status)), el("span", { class: "ajuda bloco-linha" }, r.pago_em ? formatDate(r.pago_em) : r.enviado_em ? `Enviado em ${formatDate(r.enviado_em)}` : `Preparado em ${formatDate(r.criado_em)}`, r.motivo ? `. ${r.motivo}` : "")) },
        { label: "", render: (r) => el("div", { class: "lado" }, r.status === "preparado" ? [btn("Pagar", () => confirmar([r], r.valor), "btn-pequeno"), btn("Já foi pago", marcar(r, "pago_por_fora", "Marcar como pago", "Use quando o Pix foi feito direto no Asaas ou em outra conta.", "Como foi pago (data e banco)", "Marcado como pago.")), btn("Cancelar", marcar(r, "cancelar", "Cancelar o repasse", "O valor volta ao saldo da banca.", "Motivo", "Cancelado. O valor voltou ao saldo."))]
          : r.sem_retorno ? [btn("Saiu no Asaas", marcar(r, "pago_por_fora", "Marcar como pago", "Confira antes em Transferências, no Asaas.", "Data em que saiu", "Marcado como pago.")), btn("Não saiu", marcar(r, "nao_saiu", "Marcar que não saiu", "Confira antes em Transferências, no Asaas: se marcar errado, a banca recebe duas vezes. O valor volta ao saldo dela.", "O que o Asaas mostrou", "O valor voltou ao saldo."))]
          : /^https:\/\//.test(r.comprovante ?? "") ? abre(r.comprovante, "Comprovante") : null) },
      ], d.repasses, "Nenhum repasse ainda.")),
    contas(),
  ];
}

/** A planilha do contador: uma linha por venda paga no período. */
function contas() {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const de = el("input", { type: "date", id: "ct-de", value: `${hoje.slice(0, 8)}01` }), ate = el("input", { type: "date", id: "ct-ate", value: hoje });
  const baixar = async () => {
    const l = await run(() => rpc("staff_mercado_contas", { p_de: de.value, p_ate: ate.value }));
    if (!l || l === true) return;
    if (!l.length) return run(() => { throw new Error("Nenhuma venda paga neste período."); });
    const num = (v) => v == null ? "" : Number(v).toFixed(2).replace(".", ",");
    // Texto que começa com = + - @ viraria fórmula na planilha: ganha um apóstrofo.
    const txt = (v) => `"${String(v ?? "").replace(/^[=+\-@\t]/, "'$&").replace(/"/g, '""')}"`;
    const linhas = [["Pedido", "Pago em", "Banca", "Nome ou razão social", "CPF ou CNPJ", "Anúncio", "Pagamento", "Total", "Envio", "Devolvido", "Comissão da Ágora", "Parte da banca", "Taxa do Asaas", "Situação"].map(txt),
      ...l.map((k) => [k.numero ?? "Curso", k.pago_em.split("-").reverse().join("/"), txt(k.banca), txt(k.nome_legal), txt(documento(k.documento)), txt(k.anuncio), k.metodo === "pix" ? "Pix" : k.metodo ? "Cartão" : "", num(k.total), num(k.frete), num(k.devolvido), num(k.comissao), num(k.parte_banca), num(k.taxa_asaas), PEDIDO[k.situacao]])];
    const url = URL.createObjectURL(new Blob(["\ufeff" + linhas.map((c) => c.join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
    el("a", { href: url, download: `mercado-${de.value}-a-${ate.value}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    return true;
  };
  return el("section", { class: "bloco" }, el("h3", {}, "Planilha para o contador"), fino("Uma linha por venda paga, do Mercado e dos cursos: total, comissão da Ágora, parte da banca e taxa do Asaas. Abre no Excel e no Google Planilhas."),
    el("div", { class: "linha-campos" }, el("div", {}, el("label", { for: "ct-de" }, "De"), de), el("div", {}, el("label", { for: "ct-ate" }, "Até"), ate), btn("Baixar a planilha", baixar)));
}

// ---------- Números ----------

const cartaoNumero = (n, rotulo) => el("div", { class: "numero-card" }, el("p", { class: "numero-valor" }, n), fino(rotulo));

function numeros(d) {
  const n = d.numeros, alto = Math.max(1, ...d.categorias.map((c) => Number(c.vendido)));
  const lista = (titulo, l, vazio, um = "vez", mais = "vezes") => el("div", {}, el("h4", {}, titulo), l.length ? el("ol", { class: "lista-filetes compacta" }, l.map((x) => el("li", { class: "linha-acao" }, x.termo, el("span", { class: "ajuda" }, plural(x.n, um, mais))))) : fino(vazio));
  return [
    fino("Últimos 30 dias."),
    el("div", { class: "numeros mk-numeros" }, cartaoNumero(reais(n.vendido), plural(n.pedidos, "pedido pago", "pedidos pagos")), cartaoNumero(reais(n.comissao), "comissão da Ágora"), cartaoNumero(reais(n.comissao - n.taxas), `comissão depois de ${reais(n.taxas)} de taxas do Asaas`),
      cartaoNumero(String(n.pessoas), `${n.pessoas === 1 ? "pessoa comprou" : "pessoas compraram"}; ${plural(n.voltaram, "já voltou", "já voltaram")}`), cartaoNumero(String(n.problemas), n.problemas === 1 ? "pedido com problema" : "pedidos com problema"), cartaoNumero(String(n.devolvidos), n.devolvidos === 1 ? "pedido devolvido" : "pedidos devolvidos")),
    el("section", { class: "bloco" }, el("h3", {}, "Vendas por categoria"), el("ul", { class: "barras barras-largas" }, d.categorias.map((c) => el("li", {}, el("span", { class: "barras-rotulo" }, `${c.nome} (${c.anuncios})`), el("span", { class: "barras-trilho" }, el("span", { class: "barras-valor", style: `width:${Math.round(Number(c.vendido) / alto * 100)}%` })), el("span", { class: "barras-numero" }, reais(c.vendido))))), fino("Entre parênteses, os anúncios no ar.")),
    el("section", { class: "bloco" }, el("h3", {}, "O que procuram"), el("div", { class: "mk-dupla" }, lista("Mais buscado", d.buscas, "Ninguém buscou ainda."), lista("Buscaram e não acharam", d.buscas_vazias, "Toda busca achou alguma coisa."), lista("Pediram aviso de quando abrir", d.esperas, "Ninguém está esperando.", "pessoa", "pessoas")), fino("O que falta aqui mostra que tipo de banca convidar.")),
  ];
}
