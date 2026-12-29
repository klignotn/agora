// A fila de pedidos entre o banco e a YouDraw: cria os pagos, cancela os devolvidos e traz de volta a situação e o
// rastreio. Pagar a produção não é daqui: só o fundador, no painel.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas } from "./asaas.ts";
import { ativo, comFotos, corpoDoPedido, explicar, fotosDasCores, lerPedido, ligada, variantesDe, youdraw, YouDrawError } from "./youdraw.ts";

// deno-lint-ignore no-explicit-any
async function noBanco<T = any>(sb: SupabaseClient, nome: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await sb.rpc(nome, args);
  if (error) throw error;
  return data as T;
}

/** Cria na YouDraw os pedidos pagos aqui e cancela lá os que foram devolvidos. id: só este. */
export async function enviarPedidos(sb: SupabaseClient, id: string | null = null): Promise<number> {
  if (!ligada()) return 0;
  const l = await noBanco<Record<string, string>[]>(sb, "youdraw_reservar", { p_id: id });
  for (const k of l) {
    try {
      if (k.acao === "cancelar") {
        await youdraw("POST", `/orders/${encodeURIComponent(k.youdraw_id)}/cancel`, {});
        await noBanco(sb, "youdraw_guardar", { p_pedido: k.pedido, p: { situacao: "cancelado" } });
        continue;
      }
      // O CPF não fica guardado aqui: quem o tem é o Asaas, que o recebeu na compra.
      const cliente = await asaas("GET", `/customers/${k.cliente}`);
      const { data } = await youdraw("POST", "/orders", corpoDoPedido(k, String(cliente?.cpfCnpj ?? "")), k.chave);
      await noBanco(sb, "youdraw_guardar", { p_pedido: k.pedido, p: lerPedido(data) });
    } catch (err) {
      const deles = err instanceof YouDrawError;
      console.error(`YouDraw, pedido ${k.numero} (${k.acao}):`, deles ? `${err.status} ${err.codigo} ${err.campos.join(",")}` : err);
      await noBanco(sb, "youdraw_falhou", { p_pedido: k.pedido, p_erro: deles ? explicar(err) : "Não deu para enviar o pedido à YouDraw.", p_final: deles && !err.passageiro });
    }
  }
  return l.length;
}

/** Pergunta como estão os pedidos em andamento. agora: sem esperar o intervalo. */
export async function conferirPedidos(sb: SupabaseClient, agora = false): Promise<number> {
  if (!ligada()) return 0;
  const l = await noBanco<{ pedido: string; youdraw_id: string }[]>(sb, "youdraw_abertos", { p_agora: agora });
  for (const k of l) {
    try {
      const { data } = await youdraw("GET", `/orders/${encodeURIComponent(k.youdraw_id)}`);
      await noBanco(sb, "youdraw_guardar", { p_pedido: k.pedido, p: lerPedido(data) });
    } catch (err) {
      console.error("YouDraw, conferência de pedido:", err instanceof YouDrawError ? `${err.status} ${err.codigo}` : err);
      if (err instanceof YouDrawError && (err.status === 401 || err.status === 429)) break;
    }
  }
  return l.length;
}

/** Cores, tamanhos, peças em falta e custo dos produtos à venda. */
export async function conferirProdutos(sb: SupabaseClient, agora = false): Promise<void> {
  if (!ligada()) return;
  for (const a of await noBanco(sb, "youdraw_produtos_vencidos", { p_agora: agora })) {
    try {
      const { data } = await youdraw("GET", `/products/${encodeURIComponent(a.produto)}`);
      await noBanco(sb, "youdraw_produto_guardar", { p_anuncio: a.anuncio, p_variantes: ativo(data) ? comFotos(variantesDe(data), fotosDasCores(a.variantes)) : null });
    } catch (err) {
      if (err instanceof YouDrawError && err.status === 404) await noBanco(sb, "youdraw_produto_guardar", { p_anuncio: a.anuncio, p_variantes: null });
      else console.error("YouDraw, conferência de produto:", err instanceof YouDrawError ? `${err.status} ${err.codigo}` : err);
    }
  }
}
