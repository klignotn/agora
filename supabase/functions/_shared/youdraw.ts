// A conversa com a YouDraw, que produz e envia os produtos da banca da Ágora (API Comercial).
// A chave (yd_live_…) fica só no servidor. Não existe ambiente de testes: toda escrita é de verdade.
// Documentação: https://api.youdraw.com.br/docs
import type { Opcao } from "./frete.ts";

const base = () => Deno.env.get("YOUDRAW_API_URL") || "https://api.youdraw.com.br/api/v1";
export const ligada = (): boolean => Boolean(Deno.env.get("YOUDRAW_API_KEY"));

export class YouDrawError extends Error {
  /** status 0: sem resposta. codigo: o "error.code" deles, que não muda; a mensagem é texto de tela. */
  constructor(message: string, readonly status: number, readonly codigo: string, readonly campos: string[] = []) { super(message); }
  /** Pode dar certo depois, com o mesmo corpo e a mesma chave. */
  get passageiro(): boolean { return this.status === 0 || this.status === 408 || this.status === 429 || this.status >= 500 || this.codigo === "idempotency_in_progress"; }
}

/** chave: a Idempotency-Key. Repetir a chamada com a mesma chave nunca cria duas coisas. */
// deno-lint-ignore no-explicit-any
export async function youdraw<T = any>(metodo: "GET" | "POST", caminho: string, corpo?: unknown, chave = ""): Promise<T> {
  let r: Response;
  try {
    r = await fetch(base() + caminho, {
      method: metodo, signal: AbortSignal.timeout(20000), body: corpo === undefined ? undefined : JSON.stringify(corpo),
      headers: { Authorization: `Bearer ${Deno.env.get("YOUDRAW_API_KEY") ?? ""}`, Accept: "application/json", ...(corpo === undefined ? {} : { "Content-Type": "application/json" }), ...(chave ? { "Idempotency-Key": chave } : {}) },
    });
  } catch { throw new YouDrawError("A YouDraw não respondeu.", 0, "sem_resposta"); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new YouDrawError(String(d?.error?.message ?? `A YouDraw respondeu ${r.status}.`).slice(0, 300), r.status, String(d?.error?.code ?? ""), Object.keys(d?.error?.details ?? {}));
  if (!d) throw new YouDrawError("A YouDraw respondeu algo que não entendemos.", 502, "resposta_invalida");
  return d as T;
}

/** O erro deles em palavras nossas, para o fundador. */
export function explicar(e: YouDrawError): string {
  if (e.status === 401 || e.codigo === "api_access_disabled") return "A YouDraw não aceitou a chave. Crie outra no painel deles e troque o segredo YOUDRAW_API_KEY.";
  if (e.codigo === "insufficient_scope") return "A chave da YouDraw não tem todas as permissões. Veja a lista em docs/mercado.md e crie outra.";
  if (e.codigo === "feature_disabled") return "O Pix pela API ainda não foi liberado na sua conta da YouDraw.";
  if (e.status === 429) return "Foram muitos pedidos seguidos à YouDraw. Espere um minuto e tente de novo.";
  return e.campos.length ? `${e.message} (${e.campos.slice(0, 4).join(", ")})` : e.message;
}

const curto = (v: unknown, max: number): string | null => String(v ?? "").trim().slice(0, max) || null;
const reais = (centavos: unknown): number => Math.round(Number(centavos ?? 0)) / 100;

export interface Variante { sku: string; cor: string | null; hex: string | null; tamanho: string | null; custo: number; tem: boolean; foto?: string | null }

const LETRAS = ["PP", "P", "M", "G", "GG", "XG"];
/** Do menor para o maior: a YouDraw manda os tamanhos em qualquer ordem. G1 e XG são o mesmo degrau; o que não for tamanho conhecido fica no fim. */
export const ordemDoTamanho = (t: string | null): number => {
  const s = String(t ?? "").toUpperCase(), i = LETRAS.indexOf(s), n = /^G(\d+)$/.exec(s)?.[1];
  return i >= 0 ? i : n ? 4 + Number(n) : /^\d+$/.test(s) ? Number(s) : 999;
};

/** As variantes do menor tamanho para o maior. As fotos usam a mesma ordem: a primeira é a da cor que já vem escolhida. */
// deno-lint-ignore no-explicit-any
const emOrdem = (produto: any): any[] => (Array.isArray(produto?.variants) ? [...produto.variants] : []).sort((a, b) => ordemDoTamanho(a?.size) - ordemDoTamanho(b?.size));

/** As cores e os tamanhos que dá para vender. SKU vazio ou repetido fica de fora: a YouDraw recusa o pedido com ele. */
// deno-lint-ignore no-explicit-any
export function variantesDe(produto: any): Variante[] {
  // deno-lint-ignore no-explicit-any
  const l = emOrdem(produto).filter((v: any) => typeof v?.sku === "string" && v.sku.trim());
  // deno-lint-ignore no-explicit-any
  return l.filter((v: any) => l.filter((x: any) => x.sku === v.sku).length === 1).slice(0, 200).map((v: any) => ({
    sku: v.sku, cor: curto(v.color?.name, 40), hex: /^#[0-9a-f]{6}$/i.test(v.color?.hex ?? "") ? v.color.hex.toLowerCase() : null, tamanho: curto(v.size, 20),
    custo: reais(v.production_cost?.amount_cents), tem: v.in_stock !== false,
  }));
}

/** Cada variante com a foto da sua cor. */
export const comFotos = (l: Variante[], fotos: Record<string, string>): Variante[] => l.map((v) => ({ ...v, foto: fotos[v.cor ?? ""] ?? null }));
export const fotosDasCores = (l: Variante[]): Record<string, string> => Object.fromEntries(l.filter((v) => v.foto).map((v) => [v.cor ?? "", v.foto as string]));

/** As fotos a importar: uma de cada cor (até 16) e, enquanto houver menos de 6, as outras do produto, como as costas. A galeria mostra 6, como em todo anúncio. */
// deno-lint-ignore no-explicit-any
export function fotosDe(produto: any): { url: string; cor: string | null }[] {
  const l: { url: string; cor: string | null }[] = [];
  const por = (url: unknown, cor: string | null) => { if (typeof url === "string" && url.startsWith("https://") && !l.some((x) => x.url === url)) l.push({ url, cor }); };
  const cores = new Set<string>();
  for (const v of emOrdem(produto)) {
    const cor = curto(v?.color?.name, 40);
    if (cores.has(cor ?? "")) continue;
    if (v?.images?.length) { cores.add(cor ?? ""); por(v.images[0], cor); }
  }
  for (const url of Array.isArray(produto?.images) ? produto.images : []) if (l.length < 6) por(url, null);
  return l.slice(0, 16);
}

/** As estampas prontas: antes disso, as imagens deles são só a peça lisa. */
// deno-lint-ignore no-explicit-any
export const pronto = (p: any): boolean => p?.media?.status === "ready";
// deno-lint-ignore no-explicit-any
export const ativo = (p: any): boolean => /^ativo$/i.test(String(p?.status ?? ""));

export const PADRAO = 101, EXPRESSO = 102;
/** O prazo Padrão conta do pagamento da produção, que o fundador faz: um dia útil de folga. O Expresso conta da postagem. */
// deno-lint-ignore no-explicit-any
export function opcoesDeFrete(cotacao: any): Opcao[] {
  const l = Array.isArray(cotacao?.options) && cotacao.options.length ? cotacao.options : [{ shipping_service: "standard", available: true, amount_cents: cotacao?.amount_cents, delivery_days: cotacao?.delivery_days, delivery_days_from: "payment" }];
  // deno-lint-ignore no-explicit-any
  return l.filter((o: any) => o?.available && ["standard", "express"].includes(o.shipping_service) && Number(o.amount_cents) >= 0 && Number.isInteger(o.delivery_days)).map((o: any) => ({
    id: o.shipping_service === "express" ? EXPRESSO : PADRAO, nome: o.shipping_service === "express" ? "Expressa" : "Padrão", empresa: o.shipping_service === "express" ? "Correios" : "Transportadora",
    preco: reais(o.amount_cents), dias: o.delivery_days, ...(o.delivery_days_from === "payment" ? { fim: o.delivery_days + 1 } : {}),
  }));
}

// deno-lint-ignore no-explicit-any
type Dados = Record<string, any>;
/** O pedido como eles pedem. Vão só o nome, o CPF e o endereço: o e-mail e o telefone de quem comprou ficam aqui. */
export function corpoDoPedido(k: Dados, documento: string) {
  const e = k.endereco ?? {}, numero = String(e.numero ?? "").trim();
  return {
    external_reference: `agora-${k.numero}`, sale_total_cents: Math.round(Number(k.total) * 100),
    customer: {
      name: String(k.nome).slice(0, 255), document: documento.replace(/\D/g, ""),
      address: { postal_code: String(e.cep), street: String(e.rua), number: !numero || /^s\s*[/.]?\s*n[.º]?$/i.test(numero) ? "S/N" : numero, complement: curto(e.complemento, 255), neighborhood: String(e.bairro), city: String(e.cidade), state: String(e.uf) },
    },
    items: [{ sku: k.sku, quantity: k.quantidade, line_reference: "1" }], shipping_service: k.expresso ? "express" : "standard",
  };
}

const SITUACAO: Record<string, string> = { pending_payment: "pagar", paid: "producao", awaiting_release: "producao", in_production: "producao", shipped: "enviado", delivered: "entregue", canceled: "cancelado", awaiting_art: "erro", returned: "erro" };
const PARADO: Record<string, string> = {
  awaiting_art: "O produto está sem a arte na YouDraw. Complete por lá e o pedido segue.",
  returned: "O pacote voltou para a YouDraw. Fale com quem comprou para conferir o endereço.",
};
/** O pedido deles em palavras nossas (youdraw_guardar, no banco). Situação nova que não conhecemos não muda nada. */
export function lerPedido(o: Dados): Dados {
  const s = String(o?.status ?? ""), envios: Dados[] = (Array.isArray(o?.shipments) ? o.shipments : []).filter((x: Dados) => x?.tracking_code && x.status !== "canceled"), e = envios[0];
  return {
    id: String(o?.id ?? ""), numero: o?.number == null ? null : String(o.number), situacao: SITUACAO[s] ?? null, erro: PARADO[s] ?? null, custo: Number(o?.amounts?.total_cents) > 0 ? reais(o.amounts.total_cents) : null,
    transportadora: curto(e?.carrier, 60), rastreio: curto(e?.tracking_code, 60), link: /^https:\/\/\S{4,400}$/.test(e?.tracking_url ?? "") ? e.tracking_url : null,
  };
}

/** Uma imagem deles, para guardar no nosso Storage ou mostrar no painel (o site não abre imagem de fora). */
export async function imagem(url: string): Promise<{ tipo: string; bytes: Uint8Array }> {
  if (!url.startsWith("https://")) throw new YouDrawError("Imagem inválida.", 422, "imagem");
  let r: Response;
  try { r = await fetch(url, { signal: AbortSignal.timeout(20000) }); } catch { throw new YouDrawError("A foto não chegou. Tente de novo.", 0, "imagem"); }
  const tipo = (r.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  if (!r.ok || !["image/jpeg", "image/png", "image/webp"].includes(tipo) || Number(r.headers.get("content-length") ?? 0) > 12 * 1048576) {
    await r.body?.cancel();
    throw new YouDrawError("A foto não chegou. Tente de novo.", r.ok ? 422 : r.status, "imagem");
  }
  return { tipo, bytes: new Uint8Array(await r.arrayBuffer()) };
}
