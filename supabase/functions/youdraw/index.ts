// POST /youdraw — a loja da Ágora: os produtos que a YouDraw produz e envia. O corpo leva { acao, ... }:
//   rotina     o pg_cron (disparar_youdraw, a cada 10 minutos e só quando há o que fazer): pedidos e produtos
//   produtos   os produtos da conta, para o fundador escolher o que pôr à venda
//   produto    um produto: texto, custo e quantas fotos tem
//   foto       uma foto do produto (o site não abre imagem de fora)
//   guardar    os endereços para o navegador enviar a foto reduzida ao nosso Storage
//   vender     põe à venda na banca da casa, ou muda o que já está
//   pagar      o Pix da produção de um pedido (quem paga é o fundador, no banco dele)
//   conferir   pergunta agora como estão os pedidos e os produtos
// Menos a rotina, só o fundador chama. O frete e a compra passam pela função mercado; o pedido pago entra na
// fila pelo asaas-webhook. A chave YOUDRAW_API_KEY vale de verdade: não existe ambiente de testes.
import { encodeBase64 } from "jsr:@std/encoding@1.0.10/base64";
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { db, json, preflight, safeEqual } from "../_shared/util.ts";
import { ativo, comFotos, explicar, fotosDe, imagem, ligada, pronto, variantesDe, youdraw, YouDrawError } from "../_shared/youdraw.ts";
import { conferirPedidos, conferirProdutos, enviarPedidos } from "../_shared/youdraw-pedidos.ts";

// deno-lint-ignore no-explicit-any
type Corpo = Record<string, any>;
class Aviso extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}
const ehUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);

// deno-lint-ignore no-explicit-any
async function rpc<T = any>(sb: SupabaseClient, nome: string, args: Corpo): Promise<T> {
  const { data, error } = await sb.rpc(nome, args);
  if (!error) return data as T;
  if (["P0001", "22023", "42501"].includes(error.code)) throw new Aviso(error.message, error.code === "42501" ? 403 : 400);
  throw error;
}

async function fundador(sb: SupabaseClient, req: Request): Promise<string> {
  const token = /^Bearer (.+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
  const { data } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  if (!data.user) throw new Aviso("Entre na sua conta.", 401);
  await rpc(sb, "youdraw_fundador", { p_quem: data.user.id });
  return data.user.id;
}

/** O produto deles, conferido: o id vem do navegador. */
async function produtoDe(id: unknown): Promise<Corpo> {
  if (typeof id !== "string" || !/^[\w-]{1,80}$/.test(id)) throw new Aviso("Produto não encontrado.", 404);
  return (await youdraw("GET", `/products/${id}`)).data;
}

async function produtos(c: Corpo) {
  if (!ligada()) return { ligada: false, produtos: [], paginas: 0 };
  const pagina = Math.max(1, Math.min(50, Number(c.pagina) || 1)), busca = String(c.busca ?? "").trim().slice(0, 80);
  const [conta, l] = await Promise.all([
    youdraw("GET", "/account").catch(() => null),
    youdraw("GET", `/products?${new URLSearchParams({ per_page: "24", page: String(pagina), status: "Ativo", ...(busca ? { search: busca } : {}) })}`),
  ]);
  return {
    ligada: true, conta: conta?.data?.name ?? null, paginas: Number(l.meta?.last_page) || 1,
    // deno-lint-ignore no-explicit-any
    produtos: (l.data ?? []).map((p: any) => ({
      id: String(p.id), nome: p.name ?? "", base: p.base_product ?? "", pronto: pronto(p), falhou: p.media?.status === "failed", foto: Boolean(p.images?.length),
      custo: [p.production_cost?.min_amount_cents, p.production_cost?.max_amount_cents].map((x) => Math.round(Number(x ?? 0)) / 100),
    })),
  };
}

async function produto(c: Corpo) {
  const p = await produtoDe(c.produto), l = variantesDe(p);
  return {
    nome: p.name ?? "", descricao: p.description ?? "", pronto: pronto(p), fotos: fotosDe(p).length, cores: [...new Set(l.map((v) => v.cor).filter(Boolean))], tamanhos: [...new Set(l.map((v) => v.tamanho).filter(Boolean))],
    custo: l.length ? [Math.min(...l.map((v) => v.custo)), Math.max(...l.map((v) => v.custo))] : [0, 0],
  };
}

async function foto(c: Corpo) {
  const f = fotosDe(await produtoDe(c.produto))[Number(c.n) || 0];
  if (!f) throw new Aviso("Este produto não tem essa foto.", 404);
  const { tipo, bytes } = await imagem(f.url);
  return { tipo, cor: f.cor, imagem: encodeBase64(bytes) };
}

/** O navegador do fundador reduz a foto, como em todo anúncio, e manda as duas cópias por estes endereços. */
async function guardar(sb: SupabaseClient) {
  const { data: banca } = await sb.from("bancas").select("id").eq("casa", true).single();
  if (!banca) throw new Aviso("A banca da Ágora ainda não existe.");
  const nome = `${banca.id}/${crypto.randomUUID()}`;
  const urls = await Promise.all(["", "-m"].map(async (x) => {
    const { data, error } = await sb.storage.from("mercado").createSignedUploadUrl(`${nome}${x}.jpg`);
    if (error) throw error;
    return data.signedUrl;
  }));
  return { caminho: `${nome}.jpg`, grande: urls[0], media: urls[1] };
}

async function vender(sb: SupabaseClient, quem: string, c: Corpo) {
  const p = await produtoDe(c.produto);
  if (!ativo(p)) throw new Aviso("Este produto está desativado na YouDraw. Ative por lá primeiro.");
  if (!pronto(p)) throw new Aviso("A YouDraw ainda está montando as fotos deste produto. Tente de novo em alguns minutos.");
  // Editar sem trocar as fotos mantém a foto de cada cor.
  const { data: antes } = await sb.from("anuncios").select("variantes").eq("youdraw", String(p.id)).maybeSingle();
  const novas = (Array.isArray(c.fotos) ? c.fotos : []).filter((f: Corpo) => typeof f?.caminho === "string").slice(0, 16);
  const cores = Object.fromEntries((novas.length ? novas.filter((f: Corpo) => f.cor != null).map((f: Corpo) => [f.cor, f.caminho]) : (antes?.variantes ?? []).filter((v: Corpo) => v.foto).map((v: Corpo) => [v.cor ?? "", v.foto])));
  return await rpc(sb, "youdraw_vender", { p_quem: quem, p: {
    produto: String(p.id), titulo: String(c.titulo ?? ""), estampa: String(c.estampa ?? ""), modelo: String(c.modelo ?? ""), descricao: String(c.descricao ?? ""), categoria: String(c.categoria ?? ""), preco: String(c.preco ?? ""), prazo: String(c.prazo ?? ""),
    variantes: comFotos(variantesDe(p), cores), fotos: novas.slice(0, 6).map((f: Corpo) => f.caminho),
  } });
}

/** O Pix da produção. O valor é o deles; repetir mostra a mesma cobrança enquanto ela vale. */
async function pagar(sb: SupabaseClient, quem: string, id: unknown) {
  if (!ehUuid(id)) throw new Aviso("Pedido não encontrado.", 404);
  let d = await rpc(sb, "youdraw_pagar_abrir", { p_pedido: id, p_quem: quem }), cobranca: Corpo | null = null;
  if (d.pix.id) {
    cobranca = (await youdraw("GET", `/payments/${encodeURIComponent(d.pix.id)}`)).data;
    if (cobranca?.status === "paid") { await conferirPedidos(sb, true); return { situacao: "pago" }; }
    if (["expired", "canceled", "failed"].includes(cobranca?.status) || cobranca?.pix?.expires_at && new Date(cobranca.pix.expires_at) < new Date()) {
      await rpc(sb, "youdraw_pix_guardar", { p_pedido: id, p_pix: null });
      d = await rpc(sb, "youdraw_pagar_abrir", { p_pedido: id, p_quem: quem });
      cobranca = null;
    }
  }
  if (!cobranca) {
    cobranca = (await youdraw("POST", `/orders/${encodeURIComponent(d.youdraw_id)}/payments`, { method: "pix" }, d.pix.chave)).data as Corpo;
    await rpc(sb, "youdraw_pix_guardar", { p_pedido: id, p_pix: { ...d.pix, id: cobranca.id } });
  }
  const texto = cobranca.pix?.copy_paste ?? null;
  if (!texto) return { situacao: "processando" };
  // O QR deles mora em outro endereço, que o site não abre: vai junto, já em imagem.
  const qr = cobranca.pix.qr_code_url ? await imagem(cobranca.pix.qr_code_url).catch(() => null) : null;
  return { situacao: "pendente", texto, valor: Number(cobranca.amount_cents) / 100, vence: cobranca.pix.expires_at ?? null, imagem: qr ? `data:${qr.tipo};base64,${encodeBase64(qr.bytes)}` : null };
}

async function tudo(sb: SupabaseClient, agora: boolean) {
  const enviados = await enviarPedidos(sb), conferidos = await conferirPedidos(sb, agora);
  await conferirProdutos(sb, agora);
  return { enviados, conferidos };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);
  let c: Corpo;
  try { c = await req.json(); } catch { return json(req, { error: "Não entendemos o pedido." }, 400); }
  const sb = db();
  try {
    if (c?.acao === "rotina") {
      const segredo = Deno.env.get("PUSH_CRON_SECRET"), veio = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      if (!segredo || !veio || !safeEqual(veio, segredo)) return json(req, { error: "Não autorizado." }, 401);
      return json(req, await tudo(sb, false));
    }
    const quem = await fundador(sb, req);
    if (c?.acao === "produtos") return json(req, await produtos(c));
    if (!ligada()) throw new Aviso("Falta a chave da YouDraw: crie o segredo YOUDRAW_API_KEY no Supabase.");
    switch (c?.acao) {
      case "produto": return json(req, await produto(c));
      case "foto": return json(req, await foto(c));
      case "guardar": return json(req, await guardar(sb));
      case "vender": return json(req, await vender(sb, quem, c));
      case "pagar": return json(req, await pagar(sb, quem, c.pedido));
      case "conferir": return json(req, await tudo(sb, true));
      default: return json(req, { error: "Ação desconhecida." }, 400);
    }
  } catch (err) {
    if (err instanceof Aviso) return json(req, { error: err.message }, err.status);
    if (err instanceof YouDrawError) {
      console.error(`youdraw (${c?.acao}):`, err.status, err.codigo, err.campos.join(","));
      return json(req, { error: explicar(err) }, 502);
    }
    console.error(`youdraw (${c?.acao}) falhou:`, err);
    return json(req, { error: "Algo não funcionou aqui. Tente de novo em alguns minutos." }, 500);
  }
});
