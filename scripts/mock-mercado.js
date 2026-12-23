// Modo de exemplo (?mock=1) do Mercado. Os dados foram gravados de respostas reais do banco de teste
// (mock-mercado-dados.js), com as datas trazidas para hoje.
//   /mercado.html?mock=1            início; &v=<categoria ou anúncio>, &banca=<slug>
//   &vazio=1      o Mercado antes da primeira banca
//   &semfrete=1   a cotação pelo CEP desligada (sem a chave do Melhor Envio no servidor)
//   &visitante=1  sem conta (comprar.html, meus-pedidos.html)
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
  return new Promise((ok) => setTimeout(() => ok({ opcoes: cep[0] === "9" ? [] : [{ id: 1, nome: "PAC", empresa: "Correios", preco: (perto ? 19.4 : 27.85) + 4 * (n - 1), dias: perto ? 5 : 8 }, { id: 2, nome: "SEDEX", empresa: "Correios", preco: (perto ? 26.1 : 54.3) + 6 * (n - 1), dias: perto ? 1 : 3 }] }), 400));
}

/** O que a Edge Function mercado responderia. */
export function funcao(c) {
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

export function instalarMercado({ RPC }) {
  const minha = D.minha;
  if (q.has("rascunho")) { Object.assign(minha.banca, { status: "rascunho", aprovada_em: null }); Object.assign(minha, { dados: null, pedidos: [], extrato: [], repasses: [] }); for (const a of minha.anuncios) a.status = "rascunho"; }
  const conversa = (m, autor, texto) => { m.push({ id: Date.now(), autor, texto, em: new Date().toISOString(), arquivo: false, nome: null, entrega: false }); return null; };
  Object.assign(RPC, {
    mercado_inicio: () => q.has("vazio") ? { ...D.inicio, total: 0, categorias: D.inicio.categorias.map((c) => ({ ...c, n: 0 })), bancas: [], novidades: [], recomendados: [], com_horario: [] } : D.inicio,
    mercado_buscar: buscar,
    mercado_anuncio: ({ p_slug }) => D.anuncios[p_slug] ?? null,
    mercado_banca: ({ p_slug }) => D.bancas[p_slug] ?? null,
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
    staff_mercado_envio: () => ({ ligado: !q.has("semfrete"), desde: q.has("semfrete") ? null : new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), anuncios: 1 }),
    staff_mercado_esperas: () => [{ termo: "Rituais", n: 3 }, { termo: "Qualquer categoria", n: 1 }],
    staff_mercado_banca: ({ p_id }) => D.staffBanca[p_id],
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
