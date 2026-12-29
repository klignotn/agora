// Frete pelo CEP: a conversa com o Melhor Envio. Só vão o CEP de saída, o de chegada, o pacote e o valor do
// conteúdo (para o seguro); nenhum dado de quem compra. Documentação:
// https://docs.melhorenvio.com.br/reference/calculo-de-fretes-por-produtos

/** Só os Correios: têm agência em todo lugar, e quem vende posta onde estiver. 1 PAC, 2 SEDEX, 17 Mini Envios. */
export const CORREIOS = [1, 2, 17];

/** fim: o prazo inteiro em dias úteis, quando quem cota já conta a produção (youdraw.ts); sem ele, soma-se a postagem da banca. */
export interface Opcao { id: number; nome: string; empresa: string; preco: number; dias: number; fim?: number }
export interface Pergunta { origem: string; destino: string; pacote: { peso: number; c: number; l: number; a: number }; quantidade: number; valor: number }

export class FreteError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export const corpoDaCotacao = (p: Pergunta) => ({
  from: { postal_code: p.origem }, to: { postal_code: p.destino },
  products: [{ id: "1", width: p.pacote.l, height: p.pacote.a, length: p.pacote.c, weight: p.pacote.peso / 1000, insurance_value: Number(p.valor), quantity: p.quantidade }],
  options: { receipt: false, own_hand: false }, services: CORREIOS.join(","),
});

/** Da resposta ficam os serviços que atendem, do mais barato para o mais caro; o que custa mais e demora igual ou mais sai. */
export function opcoes(resposta: unknown): Opcao[] {
  // deno-lint-ignore no-explicit-any
  const l = (Array.isArray(resposta) ? resposta : []).filter((x: any) => x && !x.error && CORREIOS.includes(Number(x.id))).map((x: any) => ({
    id: Number(x.id), nome: String(x.name ?? "").slice(0, 40), empresa: String(x.company?.name ?? "Correios").slice(0, 40),
    // Os campos "custom" já trazem o que a conta configurou no painel deles.
    preco: Math.round(Number(x.custom_price ?? x.price) * 100) / 100, dias: Number(x.custom_delivery_time ?? x.delivery_time),
  })).filter((o) => o.nome && o.preco > 0 && o.preco < 10000 && Number.isInteger(o.dias) && o.dias >= 0);
  l.sort((a, b) => a.preco - b.preco || a.dias - b.dias);
  return l.filter((o, i) => !l.slice(0, i).some((antes) => antes.dias <= o.dias));
}

/** O endereço deles (o de testes é https://sandbox.melhorenvio.com.br) e o contato técnico, que eles pedem em toda chamada. */
export interface Casa { base: string; contato: string }

/** Onde o fundador autoriza o aplicativo. A permissão é uma só: cotar. Não compra etiqueta nem vê pedidos. */
export const paginaDeAutorizacao = (base: string, id: string, volta: string, estado: string) =>
  `${base}/oauth/authorize?${new URLSearchParams({ client_id: id, redirect_uri: volta, response_type: "code", scope: "shipping-calculate", state: estado })}`;

async function chamar(casa: Casa, caminho: string, corpo: unknown, chave = ""): Promise<Response> {
  try {
    return await fetch(casa.base + caminho, {
      method: "POST", signal: AbortSignal.timeout(12000), body: JSON.stringify(corpo),
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": `Agora (${casa.contato})`, ...(chave ? { Authorization: `Bearer ${chave}` } : {}) },
    });
  } catch { throw new FreteError("sem resposta", 0); }
}

export interface Chave { acesso: string; renovacao: string; segundos: number }

/** Troca o código da autorização, ou a chave de renovação, por uma chave nova. */
export async function pedirChave(casa: Casa, corpo: Record<string, unknown>): Promise<Chave> {
  const r = await chamar(casa, "/oauth/token", corpo);
  const d = await r.json().catch(() => ({}));
  // A mensagem deles não traz a chave; o corpo da resposta boa traz, e por isso nunca vai para o log.
  if (!r.ok) throw new FreteError(String(d?.message ?? d?.error ?? "").slice(0, 200), r.status);
  if (typeof d?.access_token !== "string" || typeof d?.refresh_token !== "string") throw new FreteError("resposta sem chave", 502);
  return { acesso: d.access_token, renovacao: d.refresh_token, segundos: Number(d.expires_in) > 0 ? Number(d.expires_in) : 2592000 };
}

export async function cotar(casa: Casa, chave: string, p: Pergunta): Promise<Opcao[]> {
  const r = await chamar(casa, "/api/v2/me/shipment/calculate", corpoDaCotacao(p), chave);
  if (r.status === 422) return []; // CEP que não existe ou pacote que ninguém leva
  if (!r.ok) throw new FreteError((await r.text().catch(() => "")).slice(0, 200), r.status);
  return opcoes(await r.json().catch(() => null));
}
