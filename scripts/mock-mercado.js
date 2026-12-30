// Modo de exemplo (?mock=1) do Mercado. Os dados foram gravados de respostas reais do banco de teste
// (mock-mercado-dados.js), com as datas trazidas para hoje.
//   /mercado.html?mock=1            início; &v=<categoria ou anúncio>, &banca=<slug>
//   &vazio=1      o Mercado antes da primeira banca
//   &semfrete=1   a cotação pelo CEP desligada (sem a chave do Melhor Envio no servidor)
//   &visitante=1  sem conta (comprar.html, meus-pedidos.html)
//   &banca=agora  a banca da casa; com &loja=1, já com uma estampa da YouDraw em três modelos (o anúncio: &v=camiseta-roda-dos-graus)
//   admin.html?mock=1&semyoudraw=1#mercado  a Loja da Ágora antes da chave
//   &nova=1       minha-banca.html de quem ainda não tem banca; &rascunho=1, a banca antes de enviar
import { DADOS } from "./mock-mercado-dados.js";

const q = new URLSearchParams(location.search);
const anda = Math.floor((Date.now() - new Date(DADOS.gravado).getTime()) / 864e5) * 864e5;
/** Traz toda data gravada para perto de hoje. */
const hoje = (x) => Array.isArray(x) ? x.map(hoje) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, hoje(v)]))
  : typeof x === "string" && /^20\d\d-\d\d-\d\dT/.test(x) ? new Date(new Date(x).getTime() + anda).toISOString()
  : typeof x === "string" && /^20\d\d-\d\d-\d\d$/.test(x) ? new Date(new Date(x).getTime() + anda).toISOString().slice(0, 10) : x;
const D = hoje(DADOS);
const CODIGO = "a".repeat(64);
// A vela vai pelos Correios, com o preço calculado pelo CEP; as outras peças têm um valor só.
for (const l of [D.itens, D.inicio.novidades, D.inicio.recomendados, Object.values(D.anuncios)]) for (const a of l) if (a.slug === "vela-de-lua-cheia") a.por_cep = true;
for (const a of D.minha.anuncios) if (a.slug === "vela-de-lua-cheia") a.pacote = { peso: 500, c: 33, l: 20, a: 12 };
for (const k of Object.values(D.bancaPedido)) if (k.titulo === "Vela de lua cheia") k.envio = { id: 1, nome: "PAC", empresa: "Correios", preco: k.frete, dias: 8 };
const limpo = (t) => String(t ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function buscar({ p = {} } = {}) {
  let l = q.has("vazio") ? [] : D.itens.filter((a) => (!p.categoria || a.categoria === p.categoria) && (!p.tipo || a.tipo === p.tipo) && (!p.ate || a.preco <= Number(p.ate))
    && limpo(p.q).split(/\s+/).every((w) => limpo(`${a.titulo} ${a.banca} ${a.detalhe}`).includes(w)));
  if (p.ordem === "menor") l = l.toSorted((a, b) => a.preco - b.preco);
  if (p.ordem === "maior") l = l.toSorted((a, b) => b.preco - a.preco);
  return { itens: l, total: l.length, pagina: 1, paginas: 1, categoria: D.inicio.categorias.find((c) => c.slug === p.categoria) ?? null };
}

function horarios() {
  return [1, 2, 3, 5].map((n) => {
    const dia = new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    return { dia, horas: [13, 14, 18, 22].map((h) => ({ inicio: `${dia}T${h}:00:00+00:00`, restam: 1 })) };
  });
}

/** CEP que começa com 0 é perto e com 9 não tem entrega, para ver as duas telas. */
function frete(c) {
  if (c.anuncio === undefined) return Promise.resolve({ ligado: !q.has("semfrete") });
  const cep = String(c.cep).replace(/\D/g, ""), perto = cep[0] === "0", n = c.quantidade ?? 1;
  if (cep.length !== 8) return Promise.reject(new Error("Confira o CEP: são 8 números."));
  if (c.sku?.startsWith("YD-") || c.sku?.startsWith("YM-")) return new Promise((ok) => setTimeout(() => ok({ opcoes: cep[0] === "9" ? [] : [{ id: 101, nome: "Padrão", empresa: "Transportadora", preco: (perto ? 18.9 : 24.6) + 3 * (n - 1), dias: perto ? 9 : 12, fim: perto ? 10 : 13 }, { id: 102, nome: "Expressa", empresa: "Correios", preco: (perto ? 29.4 : 52.8) + 5 * (n - 1), dias: perto ? 2 : 4 }] }), 400));
  return new Promise((ok) => setTimeout(() => ok({ opcoes: cep[0] === "9" ? [] : [{ id: 1, nome: "PAC", empresa: "Correios", preco: (perto ? 19.4 : 27.85) + 4 * (n - 1), dias: perto ? 5 : 8 }, { id: 2, nome: "SEDEX", empresa: "Correios", preco: (perto ? 26.1 : 54.3) + 6 * (n - 1), dias: perto ? 1 : 3 }] }), 400));
}

/** Uma camiseta desenhada na hora, na cor pedida. */
const camisa = (cor, traco) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#d9d2c3"/><path d="M140 70 60 110l25 70 35-14v174h160V166l35 14 25-70-80-40c-12 26-108 26-120 0z" fill="${cor}"/><g fill="none" stroke="${traco}" stroke-width="3"><circle cx="200" cy="210" r="52"/><circle cx="200" cy="210" r="34"/>${[0, 1, 2, 3, 4, 5, 6].map((i) => `<circle cx="${200 + 43 * Math.sin(i * .8976)}" cy="${210 - 43 * Math.cos(i * .8976)}" r="7"/>`).join("")}</g></svg>`)}`;
const CORES = [["Preta", "#1c1b1a", "#c9a45a"], ["Crua", "#eee6d5", "#5b4a2b"], ["Vinho", "#5c1f2b", "#e5c98d"]];
const CAMISETA = { ...D.anuncios["vela-de-lua-cheia"], slug: "camiseta-roda-dos-graus", titulo: "Camiseta Roda dos Graus", modelo: "Camiseta", categoria: "roupas", categoria_nome: "Roupas e acessórios", cor: "#84456A", arte: "veste", encomenda: true, banca: "Ágora", preco: 119.9, frete: 0, prazo: 7, por_cep: true, estoque: 999, vendas: 0,
  nota: null, avaliacoes: 0, opinioes: [], distribuicao: null, perguntas: [], parecidos: [], inclui: [], cuidado: "", detalhe: "Feito sob encomenda", resumo: "A roda dos sete graus, estampada nas costas.",
  descricao: "A roda dos sete graus, estampada nas costas em dourado. Na frente, só o sinal da lanterna, pequeno, no peito.\n\nMalha de algodão, modelo unissex. Cada peça é feita depois da compra, então não há sobra nem estoque parado.",
  foto: camisa(CORES[0][1], CORES[0][2]), fotos: CORES.map((c) => camisa(c[1], c[2])),
  variantes: CORES.flatMap(([cor, hex, t]) => ["P", "M", "G", "GG"].map((tamanho) => ({ sku: `YD-${cor}-${tamanho}`, cor, hex, tamanho, tem: !(cor === "Crua" && tamanho === "M") && cor !== "Vinho", foto: camisa(hex, t) }))) };
// A mesma estampa em outros modelos: nas listas, um cartão só; na página, a escolha.
const MODELOS = [CAMISETA, { ...CAMISETA, slug: "baby-look-roda-dos-graus", titulo: "Baby look Roda dos Graus", modelo: "Baby look", preco: 99.9, variantes: CAMISETA.variantes.filter((v) => v.cor !== "Vinho") },
  { ...CAMISETA, slug: "moletom-roda-dos-graus", titulo: "Moletom Roda dos Graus", modelo: "Moletom", preco: 189.9, foto: camisa("#23262f", "#e5c98d"), fotos: [camisa("#23262f", "#e5c98d")], variantes: ["P", "M", "G"].map((tamanho) => ({ sku: `YM-${tamanho}`, cor: "Noite", hex: "#23262f", tamanho, tem: true, foto: camisa("#23262f", "#e5c98d") })) }];
for (const m of MODELOS) D.anuncios[m.slug] = Object.assign(m, { modelos: MODELOS.map((x) => ({ slug: x.slug, modelo: x.modelo, preco: x.preco, foto: x.foto, esgotado: false })).toSorted((a, b) => a.preco - b.preco) });
/** Uma túnica de uma banca comum: tamanhos e cores com a quantidade de cada um, e a tabela de medidas. */
const tunica = (fundo, cor, traco) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="${fundo}"/><path d="M160 62 88 190l38 22 32-40-20 176q62 20 124 0l-20-176 32 40 38-22-72-128q-40 24-80 0z" fill="${cor}"/><path d="M160 62q40 24 80 0l-40 66zM200 128v226M138 336q62 18 124 0" fill="none" stroke="${traco}" stroke-width="5"/></svg>`)}`;
const LINHOS = [["Cru", "#E4D8BF", tunica("#6d6257", "#e4d8bf", "#8a6d2f")], ["Preto", "#17171B", tunica("#cfc7ba", "#1d1c20", "#c39a3d")], ["Vinho", "#5E1628", tunica("#d8cfc2", "#5e1628", "#e0b765")]];
const HA = { "Cru|P": 2, "Cru|M": 4, "Cru|G": 1, "Cru|GG": 0, "Preto|P": 3, "Preto|M": 6, "Preto|G": 5, "Preto|GG": 2, "Vinho|P": 0, "Vinho|M": 1, "Vinho|G": 2, "Vinho|GG": 0 };
const TUNICA = { ...D.anuncios["vela-de-lua-cheia"], slug: "tunica-ritual-de-linho", titulo: "Túnica ritual de linho", categoria: "roupas", categoria_nome: "Roupas e acessórios", cor: "#84456A", arte: "veste", encomenda: false, preco: 240, prazo: 4, prazo_dias: 4, estoque: 26, vendas: 0, nota: null, avaliacoes: 0, opinioes: [], distribuicao: null, perguntas: [], parecidos: [],
  resumo: "Túnica de linho com bordado dourado, costurada à mão.", descricao: "Túnica de linho com bordado dourado na gola e na barra, costurada à mão no ateliê.\n\nO corte é reto e solto, para usar por cima de outra roupa. Serve para o rito, para meditar e para ficar em casa.", detalhe: "100% linho", cuidado: "Lave à mão, com sabão neutro, e seque à sombra.", inclui: ["A túnica das fotos", "Cartão com o significado"],
  foto: LINHOS[0][2], fotos: LINHOS.map((c) => c[2]), variantes: LINHOS.flatMap(([cor, hex, foto]) => ["P", "M", "G", "GG"].map((tamanho) => ({ sku: `op-${cor}-${tamanho}`, cor, hex, tamanho, foto, qtd: HA[`${cor}|${tamanho}`], tem: HA[`${cor}|${tamanho}`] > 0 }))),
  medidas: [["P", 52, 98], ["M", 55, 101], ["G", 58, 104], ["GG", 62, 107]].map(([tamanho, largura, comprimento]) => ({ tamanho, largura, comprimento })) };
D.anuncios[TUNICA.slug] = TUNICA;
D.itens.push({ ...D.itens.find((i) => i.tipo === "produto"), ...Object.fromEntries(["slug", "titulo", "categoria", "arte", "cor", "preco", "foto", "nota", "avaliacoes", "resumo"].map((k) => [k, TUNICA[k]])) });
const ESTAMPA = { ...MODELOS[1], titulo: "Roda dos Graus", de_modelos: 3 };
const PRODUTOS = [["981", "Camiseta Roda dos Graus", "Camiseta algodão unissex", 48.5, 51], ["982", "Caneca Lanterna de Diógenes", "Caneca de cerâmica 325 ml", 24.9, 24.9], ["983", "Ecobag Conhece-te a ti mesmo", "Ecobag de algodão cru", 27, 27], ["984", "Quadro da Escada de Oito Graus", "Quadro 30 × 40 cm", 62, 62]]
  .map(([id, nome, base, a, b]) => ({ id, nome, base, pronto: id !== "984", falhou: false, foto: id !== "984", custo: [a, b] }));
const faz = (dias) => new Date(Date.now() - dias * 864e5).toISOString();
const LOJA = { automatico: true, banca: { id: "casa", slug: "agora", minha: true }, perguntas: [],
  anuncios: [{ id: "a1", slug: CAMISETA.slug, titulo: CAMISETA.titulo, estampa: "Roda dos Graus", modelo: "Camiseta", descricao: CAMISETA.descricao, categoria: CAMISETA.categoria, preco: 119.9, prazo: 7, status: "no_ar", foto: CAMISETA.foto, produto: "981", vendas: 4, esgotado: false }],
  pedidos: [{ id: "y0", numero: 1044, titulo: "Camiseta Roda dos Graus (Crua, G)", quantidade: 1, total: 142.8, pago_em: faz(1), status: "pago", situacao: "erro", custo: null, la: null, criado: false, erro: "O CEP não confere com a cidade (customer.address.postal_code)" },
    { id: "y1", numero: 1043, titulo: "Camiseta Roda dos Graus (Preta, M)", quantidade: 2, total: 266.7, pago_em: faz(0), status: "pago", situacao: "pagar", custo: 123.9, la: "5012", criado: true, erro: null },
    { id: "y2", numero: 1038, titulo: "Camiseta Roda dos Graus (Preta, G)", quantidade: 1, total: 142.8, pago_em: faz(4), status: "pago", situacao: "producao", custo: 71.4, la: "4977", criado: true, erro: null },
    { id: "y3", numero: 1029, titulo: "Camiseta Roda dos Graus (Crua, P)", quantidade: 1, total: 142.8, pago_em: faz(12), status: "enviado", situacao: "entregue", custo: 73.9, la: "4902", criado: true, erro: null }] };
if (q.has("semyoudraw")) Object.assign(LOJA, { anuncios: [], pedidos: [] });

/** O que a Edge Function youdraw responderia. */
function youdraw(c) {
  const p = PRODUTOS.find((x) => x.id === c.produto), depois = (x) => new Promise((ok) => setTimeout(() => ok(x), 300));
  if (c.acao === "produtos") return depois(q.has("semyoudraw") ? { ligada: false, produtos: [], paginas: 0 } : { ligada: true, conta: "Ágora", paginas: 1, produtos: PRODUTOS.filter((x) => limpo(x.nome).includes(limpo(c.busca))) });
  if (c.acao === "produto") return depois({ nome: p.nome, descricao: "", pronto: true, fotos: 3, cores: p.id === "981" ? CORES.map((x) => x[0]) : [], tamanhos: p.id === "981" ? ["P", "M", "G", "GG"] : [], custo: p.custo });
  if (c.acao === "foto") return depois({ tipo: "image/svg+xml", cor: CORES[c.n][0], imagem: btoa(decodeURIComponent(camisa(CORES[c.n][1], CORES[c.n][2]).split(",")[1])) });
  if (c.acao === "guardar") return depois({ caminho: CAMISETA.foto, grande: "", media: "" });
  if (c.acao === "vender") { const a = LOJA.anuncios.find((x) => x.produto === c.produto) ?? LOJA.anuncios[LOJA.anuncios.push({ id: c.produto, slug: CAMISETA.slug, foto: CAMISETA.foto, produto: c.produto, vendas: 0, status: "no_ar", esgotado: false }) - 1]; Object.assign(a, { titulo: c.titulo, estampa: c.estampa, modelo: c.modelo, descricao: c.descricao, categoria: c.categoria, preco: Number(c.preco), prazo: Number(c.prazo) }); return depois({ id: a.id, slug: a.slug }); }
  if (c.acao === "pagar") return depois({ situacao: "pendente", texto: "00020126-CODIGO-DE-EXEMPLO-NAO-PAGUE", valor: LOJA.pedidos.find((k) => k.id === c.pedido)?.custo, vence: null, imagem: null });
  return depois({ enviados: 0, conferidos: 0 });
}

/** O que a Edge Function mercado responderia. */
export function funcao(c, nome = "mercado") {
  if (nome === "youdraw") return youdraw(c);
  if (c.acao === "comprar") return Promise.resolve({ codigo: CODIGO });
  if (c.acao === "frete") return frete(c);
  if (c.acao === "ligar-envio") return Promise.resolve({ url: "admin.html?mock=1&envio=ligado#mercado" });
  if (c.acao === "pix") return Promise.resolve({ imagem: "", texto: "00020126-CODIGO-DE-EXEMPLO-NAO-PAGUE" });
  if (c.acao === "baixar") return Promise.resolve({ url: "img/gravuras/CREDITOS.md" });
  if (c.acao === "anexar") return Promise.resolve({ url: "", caminho: "exemplo" });
  if (c.acao === "repassar") Object.assign(D.staff.repasses.find((r) => r.id === c.repasse) ?? {}, { status: "pago", pago_em: new Date().toISOString() });
  if (c.acao === "conferir") return Promise.resolve({ mudaram: 0 });
  if (c.acao === "devolver") tirar("problemas", c.pedido);
  return Promise.resolve({});
}
const tirar = (fila, id) => { D.staff[fila] = D.staff[fila].filter((x) => x.id !== id); return null; };
const nada = () => null;
/** A banca da casa (migration 20270102000000). */
const CASA = { slug: "agora", nome: "Ágora", oficio: "Escola livre de filosofia, religiões e esoterismo", cidade: "", uf: "", casa: true, foto: null, retrato: "livro", foto_capa: null, capa: "livro", nota: null, avaliacoes: 0, vendas: 0, no_prazo: null, responde_min: null, desde: "2027-01-02T12:00:00-03:00", documento: null, ausente_ate: null, previa: false, anuncios: [], opinioes: [],
  bio: "A Ágora lê a filosofia, as religiões e o esoterismo direto nas fontes. Nos vídeos, a investigação. Aqui, a caminhada: uma escada de oito graus, subida de lua cheia em lua cheia.\n\nTodo dia, uma leitura, uma prática e uma linha no diário. Toda quinta, às 21h, a reunião em que todos os graus conversam sobre uma leitura.",
  destaques: ["Graus 0 e I gratuitos", "Cancele quando quiser", "Bolsas para quem não pode pagar"] };

/** O leque do início: um anúncio de cada categoria do exemplo, com quem vende. */
const DESTAQUES = D.inicio.recomendados.filter((a, i, l) => l.findIndex((x) => x.categoria === a.categoria) === i)
  .map((a) => ({ ...a, resumo: D.anuncios[a.slug]?.resumo ?? "", quem: D.inicio.bancas.find((b) => b.slug === a.banca_slug) }));

export function instalarMercado({ RPC }) {
  for (const m of MODELOS) m.quem = CASA;
  if (q.has("loja")) CASA.anuncios = [ESTAMPA];
  // O pedido de um produto da YouDraw, já a caminho (pedido.html?mock=1&loja=1).
  if (q.has("loja")) Object.assign(D.pedido, { tipo: "produto", titulo: "Camiseta Roda dos Graus (Preta, M)", anuncio: CAMISETA.slug, arte: "colar", foto: CAMISETA.foto, banca: { nome: "Ágora", slug: "agora", oficio: CASA.oficio, foto: null, retrato: "livro" }, preco: 119.9, frete: 24.6, total: 144.5, inicio: null, fim: null, sala: null, status: "enviado", transportadora: "Jadlog", rastreio: "JD123456789BR",
    envio: { id: 101, nome: "Padrão", empresa: "Transportadora", preco: 24.6, dias: 12, fim: 13, link: "https://www.jadlog.com.br/" }, endereco: { cep: "30130-010", rua: "Rua da Bahia", numero: "100", complemento: "", bairro: "Centro", cidade: "Belo Horizonte", uf: "MG" }, conclui_em: faz(-20), pode: { confirmar: true, problema: true },
    vendedor: { nome: "Iuri Piragibe Comunicação e Audiovisual Ltda.", tipo: "cnpj", documento: "68.595.950/0001-40" } });
  const minha = D.minha;
  if (q.has("rascunho")) { Object.assign(minha.banca, { status: "rascunho", aprovada_em: null }); Object.assign(minha, { dados: null, pedidos: [], extrato: [], repasses: [] }); for (const a of minha.anuncios) a.status = "rascunho"; }
  // &roupa=1: a túnica também está entre os anúncios da minha banca (minha-banca.html?mock=1&roupa=1#anuncio/roupa).
  if (q.has("roupa")) minha.anuncios.push({ ...minha.anuncios.find((a) => a.tipo === "produto"), ...TUNICA, id: "roupa", status: "no_ar", revisao: null, alertas: [] });
  if (q.has("casa")) { Object.assign(minha.banca, CASA, { revisao: null, pausada_ate: null, nota: null, status: "no_ar", termos_versao: "casa" }); Object.assign(minha, { dados: null, anuncios: [], pedidos: [], perguntas: [], avaliacoes: [], extrato: [], repasses: [] }); }
  // Com &loja=1, a banca da casa já vendeu uma camiseta, que a YouDraw produz.
  if (q.has("casa") && q.has("loja")) {
    const da = { titulo: `${CAMISETA.titulo} (Preta, M)`, preco: 119.9, frete: 24.6, total: 144.5, comissao: 144.5, parte: 0, status: "pago", youdraw: "pagar", rastreio: null, foto: CAMISETA.foto, arte: "colar", envio: { id: 101, nome: "Padrão", empresa: "Transportadora", preco: 24.6, dias: 12, fim: 13 } };
    const base = Object.values(D.bancaPedido).find((k) => k.titulo === "Vela de lua cheia");
    minha.anuncios = [{ ...CAMISETA, id: "a1", status: "no_ar", publicado_em: faz(20), revisao: null, nota_equipe: null, datas: [], alertas: [], youdraw: "981", fotos: [CAMISETA.foto] }];
    minha.pedidos = [{ ...base, ...da, id: "y1", numero: 1043, novas: 0 }];
    D.bancaPedido.y1 = { ...base, ...da, id: "y1", numero: 1043 };
  }
  const conversa = (m, autor, texto) => { m.push({ id: Date.now(), autor, texto, em: new Date().toISOString(), arquivo: false, nome: null, entrega: false }); return null; };
  Object.assign(RPC, {
    mercado_inicio: () => q.has("vazio") ? { ...D.inicio, total: 0, categorias: D.inicio.categorias.map((c) => ({ ...c, n: 0 })), bancas: [], novidades: [], recomendados: [], com_horario: [] } : { ...D.inicio, casa: CASA, destaques: DESTAQUES },
    mercado_buscar: buscar,
    mercado_anuncio: ({ p_slug }) => D.anuncios[p_slug] ?? null,
    mercado_banca: ({ p_slug }) => p_slug === "agora" ? CASA : D.bancas[p_slug] ?? null,
    mercado_horarios: horarios,
    mercado_vendedor: () => ({ nome: "Pessoa de Exemplo", tipo: "cpf", documento: "***.982.247-**", cidade: "Belo Horizonte", uf: "MG", endereco: null }),
    mercado_registrar: nada, mercado_esperar: nada, mercado_perguntar: nada, mercado_denunciar: nada, mercado_salvar: nada, pedidos_reenviar: nada,
    mercado_meus_salvos: () => D.itens.slice(0, 2),
    pedido_ver: () => D.pedido,
    pedido_escrever: ({ p_texto }) => conversa(D.pedido.mensagens, "comprador", p_texto),
    pedido_responder_dados: ({ p_texto }) => { D.pedido.respostas = p_texto; return null; },
    pedido_confirmar: () => { Object.assign(D.pedido, { status: "concluido", pode: { avaliar: true } }); return null; },
    pedido_avaliar: ({ p_nota, p_texto }) => { Object.assign(D.pedido, { avaliacao: { nota: p_nota, texto: p_texto }, pode: {} }); return null; },
    pedido_problema: ({ p_motivo, p_texto }) => { const em = (d) => new Date(Date.now() + d * 864e5).toISOString(); Object.assign(D.pedido, { status: "problema", problema: { motivo: p_motivo, texto: p_texto, em: em(0), prazo_banca: em(2), prazo: em(5) }, pode: {} }); return null; },
    pedido_remarcar: ({ p_inicio }) => { D.pedido.inicio = p_inicio; return null; },
    meus_pedidos: () => [{ codigo: CODIGO, ...Object.fromEntries(["numero", "titulo", "tipo", "status", "total", "inicio", "criado_em"].map((k) => [k, D.pedido[k]])), banca: D.pedido.banca.nome, novas: 0 }],

    mercado_comprador: () => ({ cadastro: true, endereco: D.pedido.endereco ?? null }),
    minha_banca: () => q.has("nova") ? null : minha,
    banca_salvar: ({ p }) => { const arte = D.inicio.categorias.find((c) => c.slug === p.categoria)?.arte; Object.assign(minha.banca, q.has("nova") ? { retrato: arte, capa: arte, termos_versao: p.termos, termos_em: new Date().toISOString() } : {}, p); q.delete("nova"); return null; },
    banca_dados_salvar: ({ p }) => { minha.dados = { ...minha.dados, ...p }; return null; },
    banca_horarios_salvar: ({ p }) => { minha.horarios = p; return null; },
    banca_enviar: () => { minha.banca.status = "em_conferencia"; return null; },
    anuncio_salvar: ({ p_id, p }) => { const a = minha.anuncios.find((x) => x.id === p_id); if (a) Object.assign(a, p); else minha.anuncios.push({ ...minha.anuncios[0], ...p, id: "novo", slug: "novo", status: "rascunho", vendas: 0, nota: null }); return { id: a?.id ?? "novo", slug: "novo", alertas: [], em_revisao: false }; },
    anuncio_acao: ({ p_id, p_acao }) => { const a = minha.anuncios.find((x) => x.id === p_id); if (a) a.status = { pausar: "pausado", retomar: "no_ar", apagar: "encerrado" }[p_acao] ?? a.status; return null; },
    anuncio_enviar: ({ p_id }) => { const a = minha.anuncios.find((x) => x.id === p_id); if (a) a.status = "em_conferencia"; return null; },
    banca_bloquear: nada, banca_pausar: nada, banca_responder_avaliacao: nada,
    banca_responder: ({ p_id, p_texto }) => { Object.assign(minha.perguntas.find((x) => x.id === p_id) ?? {}, { resposta: p_texto }); return null; },
    banca_pedido: ({ p_id }) => D.bancaPedido[p_id] ?? Object.values(D.bancaPedido)[0],
    banca_escrever: ({ p_id, p_texto }) => conversa(D.bancaPedido[p_id].mensagens, "banca", p_texto),
    banca_entregar: ({ p_id, p }) => { Object.assign(D.bancaPedido[p_id], { status: "enviado", rastreio: p.rastreio ?? null }); return null; },

    staff_mercado: () => D.staff,
    staff_youdraw: () => LOJA,
    staff_youdraw_anuncio: ({ p_id, p_acao }) => { Object.assign(LOJA.anuncios.find((a) => a.id === p_id) ?? {}, { status: p_acao === "pausar" ? "pausado" : "no_ar" }); return null; },
    staff_youdraw_pedido: ({ p_id, p_acao }) => { Object.assign(LOJA.pedidos.find((k) => k.id === p_id) ?? {}, { situacao: p_acao === "tentar" ? "enviar" : "por_fora", erro: null }); return null; },
    staff_mercado_envio: () => ({ ligado: !q.has("semfrete"), desde: q.has("semfrete") ? null : new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), anuncios: 1 }),
    staff_mercado_esperas: () => [{ termo: "Rituais", n: 3 }, { termo: "Qualquer categoria", n: 1 }],
    staff_mercado_banca: ({ p_id }) => D.staffBanca[p_id],
    staff_mercado_destacar: ({ p_anuncio, p_sim }) => { for (const x of Object.values(D.staffBanca)) for (const a of x.anuncios) if (a.id === p_anuncio) a.destaque = p_sim; return null; },
    staff_banca_decidir: ({ p_id }) => tirar("bancas_fila", p_id),
    staff_anuncio_decidir: ({ p_id }) => tirar("anuncios_fila", p_id),
    staff_pedido: ({ p_id }) => D.staffPedido[p_id],
    staff_pedido_escrever: ({ p_id, p_texto }) => conversa(D.staffPedido[p_id].mensagens, "equipe", p_texto),
    staff_pedido_liberar: ({ p_id }) => tirar("problemas", p_id),
    staff_denuncia_resolver: ({ p_id }) => tirar("denuncias", p_id),
    staff_avaliacao_ocultar: nada,
    staff_repasses_preparar: () => 0,
    staff_repasse: ({ p_id, p_acao }) => { Object.assign(D.staff.repasses.find((r) => r.id === p_id) ?? {}, { status: p_acao === "pago_por_fora" ? "pago" : "cancelado", sem_retorno: false }); return null; },
    staff_mercado_contas: () => D.contas,
  });
}
