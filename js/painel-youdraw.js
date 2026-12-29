// @ts-check
// Painel, aba Mercado, parte "Loja da Ágora" (só o fundador): os produtos que a YouDraw produz e envia, os pedidos
// que esperam uma ação e o pagamento da produção. Quem fala com a YouDraw é a Edge Function youdraw; nada é pago
// sozinho: aqui aparece o Pix, e o fundador paga no banco dele. Documentação: docs/mercado.md.
import { el, toast } from "./sb.js";
import { dialog, rpc, run, select } from "./painel-comum.js";
import { funcao, MOCK, reduzir, subir } from "./mercado-base.js";
import { CATEGORIAS, foto, linkAnuncio, linkBanca, plural, reais } from "./mercado-vistas.js";

const PAINEL = "https://app.youdraw.com.br";
const pede = (/** @type {Record<string, unknown>} */ corpo) => funcao(corpo, "youdraw");
const SITUACAO = { enviar: ["Indo para a YouDraw", ""], pagar: ["Falta pagar", "ouro"], producao: ["Em produção", ""], enviado: ["A caminho", ""], entregue: ["Entregue", "ok"], cancelar: ["Cancelando", ""], cancelado: ["Cancelado", ""], erro: ["Precisa de você", "alerta"], por_fora: ["Resolvido por fora", ""] };
const btn = (texto, onclick, classe = "btn-linha btn-pequeno") => el("button", { type: "button", class: `btn ${classe}`, onclick }, texto);
const tag = (texto, tom = "") => el("span", { class: `tag${tom ? ` tag-${tom}` : ""}` }, texto);
const fino = (...x) => el("p", { class: "ajuda" }, ...x);
const abre = (href, texto) => el("a", { href, target: "_blank", rel: "noopener noreferrer" }, texto);
const linha = (img, titulo, sub, direita, ...acoes) => el("li", { class: "linha-acao" }, el("div", { class: img ? "yd-item" : null }, img, el("div", {}, el("strong", {}, titulo), el("span", { class: "ajuda bloco-linha" }, sub))), el("div", { class: "lado" }, direita, ...acoes));
const bloco = (titulo, n, ...x) => el("section", { class: "bloco" }, el("h3", {}, titulo, n ? ` (${n})` : ""), ...x);
const entre = ([a, b]) => a === b ? reais(a) : `${reais(a)} a ${reais(b)}`;
/** O botão espera a resposta; se algo der errado, volta a funcionar. */
const espera = (fazer) => async (ev) => { const b = ev.currentTarget; b.disabled = true; try { await fazer(); } finally { b.disabled = false; } };

/** Quantas coisas esperam o fundador: pagar a produção, resolver um erro ou responder. */
export const precisaDeMim = (d) => d.pedidos.filter((k) => ["pagar", "erro"].includes(k.situacao)).length + d.perguntas.length;

export function loja(d, recarregar, verPedido) {
  const encerrados = d.pedidos.filter((k) => ["entregue", "cancelado", "por_fora"].includes(k.situacao)), abertos = d.pedidos.filter((k) => !encerrados.includes(k));
  const pedido = (k) => {
    const [t, tom] = SITUACAO[k.situacao] ?? [k.situacao, ""], voltou = ["cancelado", "devolvido"].includes(k.status);
    const age = (acao, ok) => async () => { if (await run(() => rpc("staff_youdraw_pedido", { p_id: k.id, p_acao: acao }), ok)) { if (acao === "tentar") await run(() => pede({ acao: "conferir" })); recarregar(); } };
    return linha(null, `Nº ${k.numero}: ${k.titulo}`, [k.quantidade > 1 ? `${k.quantidade} unidades. ` : "", `Vendido por ${reais(k.total)}`, k.custo ? `, produção e envio ${reais(k.custo)}` : "", ".", k.la ? ` Nº ${k.la} na YouDraw.` : "", k.erro ? el("span", { class: "prazo-curto bloco-linha" }, k.erro) : null].filter(Boolean), [tag(t, tom)],
      k.situacao === "pagar" ? btn("Pagar a produção", espera(() => pagar(k, recarregar)), "btn-pequeno") : null,
      k.situacao === "erro" ? btn(k.criado && !voltou ? "Conferir de novo" : "Tentar de novo", age("tentar", "Vamos tentar de novo."), "btn-pequeno") : null,
      k.situacao === "erro" ? btn("Já resolvi por fora", () => resolvido(k, d.banca?.minha, age("por_fora", "Certo. Paramos de acompanhar."))) : null,
      btn("Ver o pedido", () => verPedido(k.id, recarregar)));
  };
  const anuncio = (a) => {
    const muda = (acao, ok) => async () => { if (await run(() => rpc("staff_youdraw_anuncio", { p_id: a.id, p_acao: acao }), ok)) recarregar(); };
    return linha(a.foto ? el("img", { class: "yd-foto", src: foto(a.foto, true), alt: "" }) : null, a.titulo, `${reais(a.preco)}${a.vendas ? `, ${plural(a.vendas, "venda", "vendas")}` : ", ainda sem venda"}`, [a.status === "pausado" ? tag("Pausado") : a.esgotado ? tag("Sem peça na YouDraw", "ouro") : tag("À venda", "ok")],
      abre(linkAnuncio(a.slug), "Ver"), btn("Mudar", espera(() => vender({ id: a.produto }, a, d, recarregar))), a.status === "pausado" ? btn("Voltar a vender", muda("voltar", "De volta ao ar.")) : btn("Pausar", muda("pausar", "Fora do ar.")));
  };
  const la = el("div", {}, fino("Procurando os seus produtos na YouDraw…"));
  const topo = el("div", { class: "lado" });
  catalogo(d, la, topo, recarregar);
  return [
    el("section", { class: "bloco" }, el("div", { class: "linha-acao" }, el("p", {}, "A YouDraw produz e envia; a venda e o pagamento são no nosso site. ", d.banca ? abre(linkBanca(d.banca.slug), "Ver a banca") : null), topo),
      d.automatico ? null : fino("A conferência automática está parada: falta o segredo push_cron_secret no Vault, o mesmo das notificações. Até lá, use Conferir agora.")),
    d.perguntas.length ? bloco("Perguntas", d.perguntas.length, el("ul", { class: "lista-filetes" }, d.perguntas.map((q) => linha(null, q.texto, q.anuncio, null, btn("Responder", () => responder(q, recarregar), "btn-pequeno"))))) : null,
    bloco("Pedidos", abertos.length, abertos.length ? el("ul", { class: "lista-filetes" }, abertos.map(pedido)) : fino("Nenhum pedido em andamento. Quando alguém comprar, você recebe um e-mail e ele aparece aqui."),
      encerrados.length ? el("details", {}, el("summary", {}, `Encerrados (${encerrados.length})`), el("ul", { class: "lista-filetes" }, encerrados.map(pedido))) : null),
    bloco("À venda", d.anuncios.length, d.anuncios.length ? el("ul", { class: "lista-filetes" }, d.anuncios.map(anuncio)) : fino("Nada à venda ainda. Escolha um produto abaixo.")),
    bloco("Seus produtos na YouDraw", 0, la),
  ].filter(Boolean);
}

// ---------- Os produtos da conta ----------

async function catalogo(d, alvo, topo, recarregar) {
  let pagina = 1, busca = "";
  const lista = el("div", {}), campo = el("input", { type: "search", placeholder: "Nome do produto", "aria-label": "Procurar produto" });
  const pinta = async () => {
    const r = await pede({ acao: "produtos", pagina, busca });
    if (!r.ligada) return r;
    lista.replaceChildren(r.produtos.length ? el("ul", { class: "lista-filetes" }, r.produtos.map((p) => {
      const a = d.anuncios.find((x) => x.produto === p.id);
      return linha(null, p.nome, [p.base, `produção ${entre(p.custo)}`].filter(Boolean).join(", "), [a ? tag("Já está na loja", "ok") : p.falhou ? tag("A foto falhou na YouDraw", "ouro") : p.pronto ? null : tag("A YouDraw está montando as fotos")],
        a || !p.foto ? null : btn("Pôr à venda", espera(() => vender(p, null, d, recarregar)), "btn-pequeno"));
    })) : fino(busca ? "Nenhum produto com esse nome." : "Nenhum produto na conta. ", busca ? null : abre(PAINEL, "Criar na YouDraw")),
    ...(r.paginas > 1 ? [el("div", { class: "lado" }, pagina > 1 ? btn("Anteriores", espera(() => { pagina--; return tenta(); })) : null, fino(`Página ${pagina} de ${r.paginas}`), pagina < r.paginas ? btn("Próximos", espera(() => { pagina++; return tenta(); })) : null)] : []));
    return r;
  };
  const tenta = () => pinta().catch((e) => { lista.replaceChildren(fino(e.message), btn("Tentar de novo", espera(tenta))); return null; });
  const r = await tenta();
  if (r && !r.ligada) {
    topo.replaceChildren(tag("Falta a chave", "ouro"));
    alvo.replaceChildren(el("ol", { class: "yd-passos" }, el("li", {}, "Na YouDraw, abra ", abre(`${PAINEL}/configuracoes`, "Configurações, API, Chaves"), " e crie uma chave com as permissões de catálogo, frete, pedidos e, se aparecer, pagamentos."),
      el("li", {}, "No Supabase, em Edge Functions, Secrets, crie o segredo ", el("b", {}, "YOUDRAW_API_KEY"), " com essa chave. Ela não vai para nenhum outro lugar."), el("li", {}, "Volte aqui e recarregue a página.")));
    return;
  }
  topo.replaceChildren(...(r ? [tag(r.conta ? `Ligada: ${r.conta}` : "Ligada", "ok")] : []), btn("Conferir agora", espera(async () => { if (await run(() => pede({ acao: "conferir" }), "Tudo conferido.")) recarregar(); })));
  alvo.replaceChildren(el("form", { class: "filtros", onsubmit: (ev) => { ev.preventDefault(); pagina = 1; busca = campo.value.trim(); tenta(); } }, campo, el("button", { class: "btn btn-linha btn-pequeno", type: "submit" }, "Procurar")), lista);
}

// ---------- Pôr à venda, ou mudar ----------

const emNumero = (v) => Number(String(v).trim().replace(/\.(?=\d{3})/g, "").replace(",", "."));
const emTexto = (n) => Number(n).toFixed(2).replace(".", ",");
/** A imagem que veio pelo servidor vira arquivo, para o mesmo caminho das fotos de todo anúncio. */
const arquivoDe = (f) => new File([Uint8Array.from(atob(f.imagem), (c) => c.charCodeAt(0))], "foto", { type: f.tipo });

async function guardarFoto(f) {
  const [grande, media] = await reduzir(arquivoDe(f)), r = await pede({ acao: "guardar" });
  if (!MOCK) await Promise.all([[r.grande, grande], [r.media, media]].map(([url, dado]) => subir("PUT", url, dado, { "Content-Type": "image/jpeg", "cache-control": "max-age=31536000", "x-upsert": "false" })));
  return { caminho: r.caminho, cor: f.cor };
}

/** "Camiseta Dryfit Ágora — Demiurgo" é o modelo Camiseta Dryfit da estampa Demiurgo. O que vem entre parênteses só serve lá. @param {string} nome */
function lerNome(nome) {
  const [antes, estampa = ""] = nome.replace(/\s*\([^)]*\)/g, "").trim().split(/\s+[—–-]\s+/), modelo = antes.replace(/\s+Ágora$/i, "");
  return estampa ? { nome: `${modelo} ${estampa}`, modelo, estampa } : { nome: antes, modelo: "", estampa: "" };
}

async function vender(p, a, d, recarregar) {
  const x = await run(() => pede({ acao: "produto", produto: p.id }));
  if (!x?.custo) return;
  const ja = a ?? lerNome(x.nome), maior = x.custo[1], sugere = Math.max(29.9, Math.ceil(maior * 2 / 10) * 10 - .1);
  const nome = el("input", { id: "yd-nome", type: "text", maxlength: "80", value: (a?.titulo ?? ja.nome).slice(0, 80) }), texto = el("textarea", { id: "yd-texto", rows: "6", maxlength: "4000" }, a?.descricao ?? x.descricao.replace(/<[^>]+>/g, " ").trim());
  const estampa = el("input", { id: "yd-estampa", type: "text", maxlength: "40", list: "yd-estampas", value: (ja.estampa ?? "").slice(0, 40) }), modelo = el("input", { id: "yd-modelo", type: "text", maxlength: "24", value: (ja.modelo ?? "").slice(0, 24).trim() });
  const estampas = el("datalist", { id: "yd-estampas" }, [...new Set(d.anuncios.map((/** @type {any} */ y) => y.estampa).filter(Boolean))].map((t) => el("option", { value: t })));
  const cat = select(CATEGORIAS.map((c) => [c.slug, c.nome]), a?.categoria ?? "arte-e-joias", { id: "yd-cat" });
  const preco = el("input", { id: "yd-preco", type: "text", inputmode: "decimal", maxlength: "10", value: emTexto(a?.preco ?? sugere), oninput: () => conta() }), prazo = el("input", { id: "yd-prazo", type: "number", min: "1", max: "60", value: String(a?.prazo ?? 7) });
  const sobra = el("p", { class: "ajuda", role: "status" });
  const conta = () => { const n = emNumero(preco.value); sobra.textContent = `A produção custa ${entre(x.custo)}. ${n > maior ? `Sobram ${reais(n - maior)} por peça, antes da taxa do Asaas. O envio é cobrado à parte.` : "Com este preço, a venda não cobre a produção."}`; sobra.classList.toggle("prazo-curto", !(n > maior)); };
  conta();
  /** @type {any[]} */ const fotos = [];
  const galeria = el("div", { class: "yd-fotos" });
  const trazer = async () => {
    galeria.replaceChildren(fino("Trazendo as fotos…"));
    try {
      const l = await Promise.all(Array.from({ length: x.fotos }, (_, n) => pede({ acao: "foto", produto: p.id, n })));
      fotos.splice(0, 9, ...l);
      galeria.replaceChildren(...l.map((f, i) => {
        Object.assign(f, { vai: true, capa: !i });
        return el("div", { class: "yd-escolhe" }, el("label", {}, el("img", { src: `data:${f.tipo};base64,${f.imagem}`, alt: `Foto ${i + 1}${f.cor ? `, ${f.cor}` : ""}` }), el("span", {}, el("input", { type: "checkbox", checked: true, onchange: (ev) => { f.vai = ev.target.checked; } }), f.cor ?? `Foto ${i + 1}`)),
          l.length > 1 ? el("label", {}, el("span", {}, el("input", { type: "radio", name: "yd-capa", checked: !i, onchange: () => { for (const y of l) y.capa = y === f; } }), "Capa")) : null);
      }));
      if (!l.length) galeria.replaceChildren(fino("Este produto ainda não tem foto na YouDraw."));
    } catch (e) { galeria.replaceChildren(fino(e.message), btn("Tentar de novo", trazer)); }
  };
  if (a) galeria.replaceChildren(fino("As fotos continuam as mesmas."), btn("Trazer as fotos de novo", trazer)); else trazer();
  const rotulo = (id, t, c, ajuda = "") => el("div", {}, el("label", { for: id }, t), c, ajuda ? fino(ajuda) : null);
  const salvar = async (ev) => {
    const b = ev.currentTarget, l = fotos.filter((f) => f.vai).sort((m, n) => Number(n.capa) - Number(m.capa));
    b.disabled = true;
    const ok = await run(async () => {
      if (nome.value.trim().length < 5) throw new Error("O nome precisa de pelo menos 5 letras.");
      if (!estampa.value.trim() !== !modelo.value.trim()) throw new Error("Preencha a estampa e o modelo, ou deixe os dois em branco.");
      if (texto.value.trim().length < 60) throw new Error("Conte mais na descrição: pelo menos 60 letras.");
      if (!(emNumero(preco.value) > maior)) throw new Error("O preço precisa ser maior que o custo da produção.");
      if (!a && !l.length) throw new Error("Escolha pelo menos uma foto.");
      const guardadas = [];
      for (const f of l) { b.textContent = `Guardando a foto ${guardadas.length + 1} de ${l.length}…`; guardadas.push(await guardarFoto(f)); }
      return await pede({ acao: "vender", produto: p.id, titulo: nome.value.trim(), estampa: estampa.value.trim(), modelo: modelo.value.trim(), descricao: texto.value.trim(), categoria: cat.value, preco: emNumero(preco.value).toFixed(2), prazo: prazo.value, fotos: guardadas });
    }, a ? "Mudança no ar." : "Está à venda.");
    if (ok) { dlg.close(); recarregar(); } else { b.disabled = false; b.textContent = a ? "Salvar" : "Pôr à venda"; }
  };
  const dlg = dialog(a ? "Mudar o anúncio" : "Pôr à venda", el("div", { class: "ficha" },
    x.cores.length + x.tamanhos.length ? fino([x.cores.length ? `Cores: ${x.cores.join(", ")}. ` : "", x.tamanhos.length ? `Tamanhos: ${x.tamanhos.join(", ")}.` : ""].join("")) : null, galeria,
    rotulo("yd-nome", "Nome", nome),
    el("div", {}, el("div", { class: "linha-campos" }, rotulo("yd-estampa", "Estampa", estampa), rotulo("yd-modelo", "Modelo", modelo), estampas), fino("Produtos com a mesma estampa viram um cartão só na loja, e quem compra escolhe o modelo. Em branco, o produto fica sozinho.")),
    rotulo("yd-texto", "Descrição", texto, "Do que é feito e o que a estampa significa. Sem telefone nem links."), rotulo("yd-cat", "Categoria", cat),
    el("div", {}, rotulo("yd-preco", "Preço (R$)", preco), sobra), rotulo("yd-prazo", "Dias úteis até a YouDraw despachar", prazo, "Passou disso, quem comprou é avisado e pode cancelar.")),
  [btn(a ? "Salvar" : "Pôr à venda", salvar, "")]);
}

// ---------- Os pedidos ----------

async function pagar(k, recarregar) {
  const corpo = el("div", { class: "ficha" }), porLa = () => el("p", {}, "Você também paga direto no ", abre(PAINEL, "painel da YouDraw"), k.la ? `, no pedido nº ${k.la}.` : ".");
  let r;
  try { r = await pede({ acao: "pagar", pedido: k.id }); } catch (e) { r = { erro: e.message }; }
  if (r.situacao === "pago") { toast("Já está pago. A produção começou."); recarregar(); return; }
  corpo.append(...[
    r.erro ? el("p", { role: "alert" }, r.erro) : r.situacao === "processando" ? el("p", {}, "A YouDraw está gerando o Pix. Feche e abra de novo em um minuto.") : null,
    r.texto ? el("p", {}, `Pague ${reais(r.valor)} no aplicativo do seu banco. Confira se quem recebe é a YouDraw.`) : null,
    r.imagem ? el("img", { class: "yd-qr", src: r.imagem, alt: "QR code do Pix" }) : null,
    r.texto ? el("textarea", { class: "yd-pix", readonly: true, rows: "3", "aria-label": "Pix copia e cola" }, r.texto) : null, porLa()].filter(Boolean));
  const dlg = dialog(`Produção do pedido nº ${k.numero}`, corpo, [r.texto ? btn("Copiar o código", async () => { await navigator.clipboard.writeText(r.texto); toast("Código copiado."); }, "") : null,
    btn("Já paguei", espera(async () => { if (await run(() => pede({ acao: "conferir" }), "Conferido.")) { dlg.close(); recarregar(); } }), r.texto ? "btn-linha" : "")].filter(Boolean));
}

function resolvido(k, minha, fazer) {
  const dlg = dialog("Já resolveu por fora?", el("div", { class: "ficha" }, el("p", {}, `Paramos de acompanhar o pedido nº ${k.numero} na YouDraw. ${minha ? "O código de rastreio, você põe no painel da banca." : "Mande o rastreio a quem comprou pela conversa do pedido."}`)), [btn("Voltar", () => dlg.close()), btn("Já resolvi", () => { dlg.close(); fazer(); }, "")]);
}

function responder(q, recarregar) {
  const t = el("textarea", { id: "yd-resposta", rows: "4", maxlength: "1000" });
  const dlg = dialog("Responder", el("div", { class: "ficha" }, el("p", {}, `“${q.texto}”`), el("div", {}, el("label", { for: "yd-resposta" }, "Resposta (aparece no anúncio)"), t)),
    [btn("Publicar a resposta", espera(async () => { if (await run(() => rpc("banca_responder", { p_id: q.id, p_texto: t.value }), "Resposta publicada.")) { dlg.close(); recarregar(); } }), "")]);
}
