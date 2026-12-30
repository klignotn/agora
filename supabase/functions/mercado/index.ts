// POST /mercado — o que o Mercado faz com dinheiro e com arquivos. O corpo leva { acao, ... }:
//   frete      quanto custa o envio de um anúncio para um CEP (Correios, pelo Melhor Envio; com sku, o da YouDraw); sem anúncio, diz se a cotação está ligada
//   ligar-envio  o fundador autoriza o Melhor Envio; ele volta por GET nesta mesma função, com o código
//   comprar    abre o pedido e a cobrança no Asaas (sem login; com login, o pedido fica na conta)
//   pix        o QR Code de um pedido que espera pagamento
//   cancelar   quem comprou desiste dentro das regras: o valor volta na hora
//   devolver   quem vende cancela, ou a equipe decide (tudo ou parte)
//   repassar   o fundador paga um repasse por Pix, pelo Asaas
//   conferir   pergunta ao Asaas como terminaram os repasses enviados
//   baixar     link temporário do arquivo comprado ou de um anexo da conversa
//   anexar     link temporário para enviar um anexo; depois, anexado registra
// Quem comprou se identifica pelo código do pedido; quem vende e a equipe, pela sessão do Supabase.
// Preço, prazo e quem pode o quê vêm sempre do banco (20261223000100 e 20261223000200).
// O asaas-webhook confirma pagamentos e repasses.
import type { SupabaseClient } from "npm:@supabase/supabase-js@2.45.4";
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { clienteConhecido, clienteDaConta } from "../_shared/cliente-asaas.ts";
import { type Casa, cotar, FreteError, type Opcao, paginaDeAutorizacao, pedirChave, type Pergunta } from "../_shared/frete.ts";
import { resultadoDoRepasse } from "../_shared/repasse.ts";
import { db, env, json, preflight, today } from "../_shared/util.ts";
import { normalizeWhatsapp, validCpf } from "../_shared/validacao.ts";
import { ligada, opcoesDeFrete, youdraw, YouDrawError } from "../_shared/youdraw.ts";
import { arquivoPermitido, ehCodigo, ehUuid, limpaEndereco, limpaNome, limpaTexto } from "./entrada.ts";

// deno-lint-ignore no-explicit-any
type Corpo = Record<string, any>;
class Aviso extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

async function usuario(sb: SupabaseClient, req: Request): Promise<{ id: string; email?: string } | null> {
  const token = /^Bearer (.+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
  if (!token) return null;
  const { data } = await sb.auth.getUser(token);
  return data.user ? { id: data.user.id, email: data.user.email } : null;
}

/** Chama uma função do banco. Erro com mensagem escrita por nós (raise exception) vai para a pessoa. */
// deno-lint-ignore no-explicit-any
async function rpc<T = any>(sb: SupabaseClient, nome: string, args: Corpo): Promise<T> {
  const { data, error } = await sb.rpc(nome, args);
  if (!error) return data as T;
  if (["P0001", "22023", "23P01", "42501", "54000", "55P03"].includes(error.code)) throw new Aviso(error.message, error.code === "42501" ? 403 : 400);
  throw error;
}

const SEM_FRETE = "Não conseguimos calcular o envio agora. Tente de novo em alguns minutos.";
const melhorEnvio = (): Casa => ({ base: Deno.env.get("MELHOR_ENVIO_URL") || "https://melhorenvio.com.br", contato: Deno.env.get("MELHOR_ENVIO_CONTATO") || "https://novaagora.org" });
const aplicativo = () => ({ client_id: Number(Deno.env.get("MELHOR_ENVIO_CLIENT_ID")), client_secret: Deno.env.get("MELHOR_ENVIO_CLIENT_SECRET") });
/** O endereço de volta, igual ao cadastrado no aplicativo de lá. */
const voltaDoEnvio = () => `${env("SUPABASE_URL")}/functions/v1/mercado`;
const caiu = (sb: SupabaseClient) => sb.rpc("mercado_frete_aviso", { p_texto: "O Melhor Envio não aceita mais a nossa conexão. Os anúncios com envio pelo CEP param de vender até você ligar de novo: no painel, aba Mercado, Bancas, botão “Ligar o Melhor Envio”." });

/** A chave para cotar, renovada quando já tem uma semana; vazia quando não há conexão. ja: a atual acabou de ser recusada. */
async function chaveDoEnvio(sb: SupabaseClient, ja = false): Promise<string> {
  const c = await rpc<{ acesso: string; vale: boolean; renovacao?: string } | null>(sb, "mercado_envio_chave", { p_ja: ja });
  if (!c) return "";
  if (!c.renovacao) return c.vale ? c.acesso : "";
  try {
    const n = await pedirChave(melhorEnvio(), { grant_type: "refresh_token", refresh_token: c.renovacao, ...aplicativo() });
    await rpc(sb, "mercado_envio_guardar", { p_acesso: n.acesso, p_renovacao: n.renovacao, p_segundos: n.segundos, p_nova: false });
    return n.acesso;
  } catch (err) {
    if (!(err instanceof FreteError)) throw err;
    console.error("a chave do Melhor Envio não renovou:", err.status, err.message);
    // 400 e 401: a renovação não serve mais, e só uma nova autorização resolve. O resto é passageiro.
    if (!c.vale || err.status === 400 || err.status === 401) await caiu(sb);
    return c.vale ? c.acesso : "";
  }
}

/** As opções de envio de um anúncio para um CEP. A mesma pergunta vale por 6 horas: o preço visto é o preço cobrado. */
async function opcoesDeEnvio(sb: SupabaseClient, anuncio: string, cep: unknown, quantidade: unknown, quem: string | null): Promise<Opcao[]> {
  const d = await rpc<Pergunta & { chave: string; opcoes: Opcao[] | null }>(sb, "mercado_frete_dados", {
    p_slug: anuncio, p_cep: String(cep ?? "").replace(/\D/g, ""), p_quantidade: Number.isInteger(Number(quantidade)) ? Number(quantidade) : 1, p_quem: quem,
  });
  if (d.opcoes) return d.opcoes;
  const chave = await chaveDoEnvio(sb);
  if (!chave) throw new Aviso(SEM_FRETE, 503);
  try {
    const l = await cotar(melhorEnvio(), chave, d).catch(async (err) => {
      // Recusada antes da hora: outra pessoa pode ter acabado de renovar, ou é hora de renovar.
      if (!(err instanceof FreteError) || err.status !== 401) throw err;
      const outra = await chaveDoEnvio(sb, true);
      if (!outra || outra === chave) throw err;
      return await cotar(melhorEnvio(), outra, d);
    });
    if (l.length) await rpc(sb, "mercado_frete_guardar", { p_chave: d.chave, p_opcoes: l });
    return l;
  } catch (err) {
    if (!(err instanceof FreteError)) throw err;
    console.error("cotação do Melhor Envio falhou:", err.status, err.message);
    if (err.status === 401 || err.status === 403) await caiu(sb);
    throw new Aviso(SEM_FRETE, 502);
  }
}

/** O envio de um produto da YouDraw, nessa cor e nesse tamanho. Só vão o CEP e o SKU. */
async function opcoesDaYouDraw(sb: SupabaseClient, c: Corpo, quem: string | null): Promise<Opcao[]> {
  const cep = String(c.cep ?? "").replace(/\D/g, ""), sku = String(c.sku).slice(0, 255);
  const d = await rpc<{ chave: string; quantidade: number; opcoes: Opcao[] | null }>(sb, "youdraw_frete_dados", {
    p_slug: limpaTexto(c.anuncio, 90), p_sku: sku, p_cep: cep, p_quantidade: Number.isInteger(Number(c.quantidade)) ? Number(c.quantidade) : 1, p_quem: quem,
  });
  if (d.opcoes) return d.opcoes;
  if (!ligada()) throw new Aviso(SEM_FRETE, 503);
  try {
    const { data } = await youdraw("POST", "/shipping/quotes", { postal_code: cep, include_express: true, items: [{ sku, quantity: d.quantidade }] });
    const l = opcoesDeFrete(data);
    if (l.length) await rpc(sb, "mercado_frete_guardar", { p_chave: d.chave, p_opcoes: l });
    return l;
  } catch (err) {
    if (!(err instanceof YouDrawError)) throw err;
    if (err.codigo === "unsupported_postal_code") return [];
    console.error("cotação da YouDraw falhou:", err.status, err.codigo, err.campos.join(","));
    throw new Aviso(SEM_FRETE, 502);
  }
}

async function ligarEnvio(sb: SupabaseClient, req: Request) {
  const user = await usuario(sb, req);
  if (!user) throw new Aviso("Entre na sua conta.", 401);
  const estado = await rpc<string>(sb, "mercado_envio_comecar", { p_quem: user.id }), { client_id, client_secret } = aplicativo();
  if (!client_id || !client_secret) throw new Aviso("Antes, cadastre no Supabase os segredos MELHOR_ENVIO_CLIENT_ID e MELHOR_ENVIO_CLIENT_SECRET.");
  return { url: paginaDeAutorizacao(melhorEnvio().base, String(client_id), voltaDoEnvio(), estado) };
}

/** O Melhor Envio devolve a pessoa aqui depois da autorização; daqui ela volta ao painel. */
async function voltouDoEnvio(sb: SupabaseClient, q: URLSearchParams): Promise<Response> {
  const casa = (Deno.env.get("SITE_ORIGIN") ?? "").split(",")[0].trim() || "https://novaagora.org";
  const para = (situacao: string) => new Response(null, { status: 303, headers: { Location: `${casa}/admin.html?envio=${situacao}#mercado`, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
  try {
    if (!(await rpc<boolean>(sb, "mercado_envio_voltou", { p_estado: q.get("state") ?? "" }))) return para("vencido");
    const codigo = q.get("code");
    if (!codigo) return para("negado");
    const n = await pedirChave(melhorEnvio(), { grant_type: "authorization_code", code: codigo, redirect_uri: voltaDoEnvio(), ...aplicativo() });
    await rpc(sb, "mercado_envio_guardar", { p_acesso: n.acesso, p_renovacao: n.renovacao, p_segundos: n.segundos, p_nova: true });
    return para("ligado");
  } catch (err) {
    console.error("autorização do Melhor Envio falhou:", err instanceof FreteError ? `${err.status} ${err.message}` : err);
    return para("erro");
  }
}

/** O sku de um tamanho ou de uma cor de uma banca (anuncio_opcoes, no banco) não é da YouDraw: o envio é o do anúncio. */
const daYouDraw = (c: Corpo) => Boolean(c.sku) && !/^op-[0-9a-f]{12}$/.test(String(c.sku));

async function frete(sb: SupabaseClient, req: Request, c: Corpo) {
  if (c.anuncio === undefined) return { ligado: Boolean(await chaveDoEnvio(sb)) };
  const quem = (await usuario(sb, req))?.id ?? null;
  return { opcoes: daYouDraw(c) ? await opcoesDaYouDraw(sb, c, quem) : await opcoesDeEnvio(sb, limpaTexto(c.anuncio, 90), c.cep, c.quantidade, quem) };
}

/** O envio que a pessoa escolheu, com o preço conferido aqui. */
async function envioEscolhido(sb: SupabaseClient, c: Corpo): Promise<Opcao> {
  const l = daYouDraw(c) ? await opcoesDaYouDraw(sb, { ...c, cep: c.endereco?.cep }, null) : await opcoesDeEnvio(sb, limpaTexto(c.anuncio, 90), c.endereco?.cep, c.quantidade, null);
  const o = l.find((x) => x.id === Number(c.envio?.id));
  if (!o || Math.abs(o.preco - Number(c.envio?.preco)) >= 0.01) throw new Aviso("O valor do envio mudou. Confira o novo total e pague de novo.", 409);
  return o;
}

async function comprar(sb: SupabaseClient, req: Request, c: Corpo) {
  const user = await usuario(sb, req);
  const nome = limpaTexto(c.nome, 120);
  const email = (user?.email ?? limpaTexto(c.email, 160)).toLowerCase();
  const cpf = String(c.cpf ?? "").replace(/\D/g, "");
  const whatsapp = normalizeWhatsapp(String(c.whatsapp ?? ""));
  if (c.metodo !== "pix" && c.metodo !== "cartao") throw new Aviso("Escolha a forma de pagamento.");
  if (nome.length < 3) throw new Aviso("Escreva o seu nome completo.");
  // Quem já assina ou já comprou tem cadastro no Asaas: é o mesmo, e o CPF não é pedido de novo.
  const conhecido = user ? await clienteConhecido(sb, user.id) : null;
  if (!conhecido && !validCpf(cpf)) throw new Aviso("Confira o seu CPF: os números não batem.");
  const envio = c.envio ? await envioEscolhido(sb, c) : null;
  const pedido = await rpc(sb, "mercado_iniciar_pedido", {
    p: {
      anuncio: limpaTexto(c.anuncio, 90), quantidade: String(c.quantidade ?? 1), inicio: c.inicio ?? null, nome, email, whatsapp,
      endereco: c.endereco ? limpaEndereco(c.endereco) : null, respostas: String(c.respostas ?? ""), recado: String(c.recado ?? ""),
      metodo: c.metodo, comprador: user?.id ?? null, envio, sku: c.sku ? String(c.sku).slice(0, 255) : null,
    },
  });
  try {
    const referencia = `mercado:${pedido.id}`;
    // Sem conta, um cadastro por pedido (como nas inscrições de ritual), sem os avisos do Asaas: os do pedido saem daqui.
    const cliente = conhecido ?? (user ? await clienteDaConta(sb, user, { name: nome, cpf, whatsapp }) : (await asaas("POST", "/customers", {
      name: nome, cpfCnpj: cpf, email, ...(whatsapp ? { mobilePhone: whatsapp.slice(2) } : {}), externalReference: referencia, notificationDisabled: true,
    })).id as string);
    if (typeof cliente !== "string") throw new Aviso(cliente.error);
    const cobranca = await asaas("POST", "/payments", {
      customer: cliente, billingType: c.metodo === "cartao" ? "CREDIT_CARD" : "PIX", value: Number(pedido.total), dueDate: today(),
      description: `Mercado da Ágora, pedido ${pedido.numero}: ${pedido.titulo} (${pedido.banca})`.slice(0, 200), externalReference: referencia,
    });
    await rpc(sb, "mercado_cobranca", { p_id: pedido.id, p_cliente: cliente, p_pagamento: cobranca.id, p_fatura: cobranca.invoiceUrl ?? null });
    return { codigo: pedido.codigo };
  } catch (err) {
    await sb.rpc("mercado_desistir", { p_id: pedido.id });
    if (err instanceof Aviso) throw err;
    if (err instanceof AsaasError && err.status === 400) throw new Aviso(err.message);
    console.error("cobrança do Mercado falhou:", err);
    throw new Aviso("Não foi possível abrir o pagamento agora. Tente de novo em alguns minutos.", 502);
  }
}

async function pix(sb: SupabaseClient, c: Corpo) {
  if (!ehCodigo(c.codigo)) throw new Aviso("Pedido não encontrado.", 404);
  const { data } = await sb.from("pedidos").select("asaas_payment_id").eq("codigo", c.codigo).eq("status", "aguardando").eq("metodo", "pix").maybeSingle();
  if (!data?.asaas_payment_id) throw new Aviso("Este pedido não espera um Pix.", 404);
  const qr = await asaas("GET", `/payments/${data.asaas_payment_id}/pixQrCode`);
  return { imagem: qr.encodedImage, texto: qr.payload };
}

/** O banco diz se pode e quanto; o Asaas devolve; o banco registra. */
async function devolver(sb: SupabaseClient, pedido: Corpo) {
  const d = await rpc(sb, "mercado_devolucao_abrir", { p: pedido });
  try {
    await asaas("POST", `/payments/${d.pagamento}/refund`, { value: Number(d.valor), description: String(d.motivo).slice(0, 200) });
  } catch (err) {
    console.error("devolução do Mercado falhou:", err);
    await sb.rpc("mercado_devolucao_falhou", { p_id: d.id, p_erro: err instanceof AsaasError ? err.message : "sem resposta" });
    throw new Aviso(pedido.equipe && err instanceof AsaasError ? `O Asaas não devolveu: ${err.message}` : "A devolução não saiu agora. A equipe já foi avisada e resolve em até 1 dia útil.", 502);
  }
  await rpc(sb, "mercado_devolvido", { p_id: d.id, p_valor: d.total ? null : Number(d.valor), p_motivo: d.motivo });
  return { valor: d.valor };
}

async function repassar(sb: SupabaseClient, quem: string, id: unknown) {
  if (!ehUuid(id)) throw new Aviso("Repasse não encontrado.");
  const r = await rpc(sb, "mercado_repasse_abrir", { p_id: id, p_quem: quem });
  try {
    const t = await asaas("POST", "/transfers", {
      value: Number(r.valor), pixAddressKey: r.chave, pixAddressKeyType: r.tipo, description: `Repasse ${r.numero} do Mercado da Ágora`, externalReference: id,
    });
    await rpc(sb, "mercado_repasse_enviado", { p_id: id, p_transferencia: t.id });
    // Costuma ficar pronto em segundos. O resultado chega pelo webhook ou por "conferir".
    await resultadoDoRepasse(sb, t);
    return { situacao: t.status ?? "PENDING" };
  } catch (err) {
    // O Asaas respondeu que não: volta para a fila. Sem resposta (rede, 5xx), fica "enviado" até o webhook
    // ou a equipe dizer o que houve: tentar de novo poderia pagar duas vezes.
    if (err instanceof AsaasError && err.status >= 400 && err.status < 500) {
      await sb.rpc("mercado_repasse_recusado", { p_id: id, p_motivo: err.message });
      throw new Aviso(err.status === 401 || err.status === 403
        ? "A chave do Asaas não tem permissão para transferir. Faça este Pix no próprio Asaas e clique em “Já foi pago”."
        : `O Asaas não aceitou: ${err.message}`);
    }
    console.error("repasse sem resposta:", err);
    throw new Aviso("O Asaas não respondeu. Não pague de novo: confira em Transferências, no Asaas, e marque aqui o que aconteceu.", 502);
  }
}

/** Os repasses que saíram daqui e ainda não têm resultado: o Asaas diz se o Pix foi feito. */
async function conferir(sb: SupabaseClient, quem: string) {
  const ids = await rpc<string[]>(sb, "mercado_repasses_enviados", { p_quem: quem });
  let mudaram = 0;
  for (const id of ids) {
    try {
      if (await resultadoDoRepasse(sb, await asaas("GET", `/transfers/${id}`))) mudaram++;
    } catch (err) {
      console.error(`repasse ${id} sem conferência:`, err);
    }
  }
  return { mudaram };
}

/** Quem está pedindo: o código do pedido (quem comprou) ou a sessão (quem vende e a equipe). */
async function identidade(sb: SupabaseClient, req: Request, c: Corpo): Promise<Corpo> {
  if (c.codigo !== undefined) {
    if (!ehCodigo(c.codigo)) throw new Aviso("Pedido não encontrado.", 404);
    return { codigo: c.codigo };
  }
  const user = await usuario(sb, req);
  if (!user) throw new Aviso("Entre na sua conta.", 401);
  if (!ehUuid(c.pedido)) throw new Aviso("Pedido não encontrado.", 404);
  return { pedido: c.pedido, quem: user.id };
}

async function baixar(sb: SupabaseClient, req: Request, c: Corpo) {
  const quem = await identidade(sb, req, c);
  const a = await rpc(sb, "mercado_acesso_arquivo", { p: { ...quem, ...(c.mensagem ? { mensagem: String(Number(c.mensagem)) } : {}) } });
  if (!a?.caminho) throw new Aviso("Este arquivo não está disponível.", 404);
  const { data, error } = await sb.storage.from("mercado-arquivos").createSignedUrl(a.caminho, 300, { download: a.nome || true });
  if (error) throw error;
  return { url: data.signedUrl };
}

async function anexar(sb: SupabaseClient, req: Request, c: Corpo) {
  const quem = await identidade(sb, req, c);
  const nome = limpaNome(c.nome);
  if (!arquivoPermitido(nome)) throw new Aviso("Envie foto, PDF, áudio ou ZIP.");
  const a = await rpc(sb, "mercado_acesso_arquivo", { p: { ...quem, anexar: "1" } });
  if (!a?.id) throw new Aviso("Este pedido não recebe mais arquivos.", 404);
  const caminho = `pedido/${a.id}/${crypto.randomUUID()}-${nome}`;
  const { data, error } = await sb.storage.from("mercado-arquivos").createSignedUploadUrl(caminho);
  if (error) throw error;
  return { url: data.signedUrl, caminho };
}

async function anexado(sb: SupabaseClient, req: Request, c: Corpo) {
  const quem = await identidade(sb, req, c);
  const a = await rpc(sb, "mercado_acesso_arquivo", { p: { ...quem, anexar: "1" } });
  const caminho = String(c.caminho ?? "");
  const partes = caminho.split("/");
  if (!a?.id || partes.length !== 3 || partes[0] !== "pedido" || partes[1] !== a.id) throw new Aviso("Arquivo inválido.", 404);
  const { data } = await sb.storage.from("mercado-arquivos").list(`pedido/${a.id}`, { search: partes[2], limit: 1 });
  if (!data?.length) throw new Aviso("O arquivo não chegou. Envie de novo.");
  await rpc(sb, "mercado_anexo", { p_pedido: a.id, p_papel: a.papel, p_caminho: caminho, p_nome: partes[2].slice(37) });
  return { ok: true };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method === "GET" && new URL(req.url).searchParams.has("state")) return await voltouDoEnvio(db(), new URL(req.url).searchParams);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);
  let c: Corpo;
  try {
    c = await req.json();
  } catch {
    return json(req, { error: "Não entendemos o pedido." }, 400);
  }
  const sb = db();
  try {
    switch (c?.acao) {
      case "frete": return json(req, await frete(sb, req, c));
      case "ligar-envio": return json(req, await ligarEnvio(sb, req));
      case "comprar": return json(req, await comprar(sb, req, c));
      case "pix": return json(req, await pix(sb, c));
      case "cancelar":
        if (!ehCodigo(c.codigo)) throw new Aviso("Pedido não encontrado.", 404);
        return json(req, await devolver(sb, { codigo: c.codigo }));
      case "devolver": {
        const quem = await identidade(sb, req, { pedido: c.pedido });
        return json(req, await devolver(sb, {
          ...quem, motivo: limpaTexto(c.motivo, 1000),
          ...(c.equipe === true ? { equipe: true, ...(typeof c.valor === "number" && c.valor > 0 ? { valor: Math.round(c.valor * 100) / 100 } : {}) } : {}),
        }));
      }
      case "repassar": {
        const user = await usuario(sb, req);
        if (!user) throw new Aviso("Entre na sua conta.", 401);
        return json(req, await repassar(sb, user.id, c.repasse));
      }
      case "conferir": {
        const user = await usuario(sb, req);
        if (!user) throw new Aviso("Entre na sua conta.", 401);
        return json(req, await conferir(sb, user.id));
      }
      case "baixar": return json(req, await baixar(sb, req, c));
      case "anexar": return json(req, await anexar(sb, req, c));
      case "anexado": return json(req, await anexado(sb, req, c));
      default: return json(req, { error: "Ação desconhecida." }, 400);
    }
  } catch (err) {
    if (err instanceof Aviso) return json(req, { error: err.message }, err.status);
    console.error(`mercado (${c?.acao}) falhou:`, err);
    return json(req, { error: "Algo não funcionou aqui. Tente de novo em alguns minutos." }, 500);
  }
});
