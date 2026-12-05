// POST /pausar: pausa a assinatura por 1 ou 2 meses, ou volta antes do fim da pausa.
// Exige a pessoa logada (Authorization: Bearer <sessão do Supabase>).
//
// Corpo: { acao: "consultar" | "pausar" | "retomar" | "cancelar", meses?: 1 | 2 }
// "cancelar": tira a assinatura do Asaas (nada mais é cobrado) e o acesso fica até o fim do período
// pago; daily_check_members() encerra depois. Em pausa, o cancelamento é na hora.
// Respostas:
//   consultar → { ok, reason, inicio, ate }   (o que aconteceria, sem mudar nada)
//   pausar    → { ok: true, inicio, ate }     (a próxima cobrança passa para "ate")
//   retomar   → { ok: true, volta }           (a próxima cobrança passa para "volta")
//
// As regras (quem pode, uma vez a cada 12 meses, planos mensais sem Pix Automático) ficam no banco, em
// registrar_pausa(). A ordem protege a cobrança: primeiro o banco confere, depois o Asaas adia a
// cobrança, e só então o banco grava a pausa. Se o Asaas falhar, nada fica gravado.
import { asaas, AsaasError } from "../_shared/asaas.ts";
import { type Member, pause } from "../_shared/members.ts";
import { db, json, preflight } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  const sb = db();
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: auth } = token ? await sb.auth.getUser(token) : { data: { user: null } };
  const uid = auth?.user?.id;
  if (!uid) return json(req, { error: "Entre na sua conta de novo." }, 401);

  const input = await req.json().catch(() => ({}));
  const acao = ["consultar", "pausar", "retomar", "cancelar"].includes(input?.acao) ? input.acao as string : null;
  const meses = input?.meses === 2 ? 2 : 1;
  if (!acao) return json(req, { error: "Pedido inválido." }, 400);

  const { data: member } = await sb.from("members").select("*").eq("profile_id", uid).maybeSingle();
  if (!member) return json(req, { error: "Sua conta não tem assinatura." }, 404);

  try {
    if (acao === "cancelar") {
      if (member.status !== "ativo" && member.status !== "pausado") return json(req, { error: "A assinatura já não está ativa." }, 409);
      if (member.payment_method !== "pix" && member.payment_method !== "cartao") {
        return json(req, { error: "Bolsas e presentes acabam sozinhos no fim do período. Para encerrar antes, fale com a equipe." }, 409);
      }
      // Marca antes de apagar no Asaas: o aviso SUBSCRIPTION_DELETED que vem em seguida não tira o acesso.
      await sb.from("members").update({ cancelamento_pedido_em: new Date().toISOString() }).eq("id", member.id);
      const gone = (err: unknown) => {
        if (!(err instanceof AsaasError && (err.status === 404 || err.status === 400))) throw err;
      };
      if (member.asaas_pix_authorization_id) {
        await asaas("DELETE", `/pix/automatic/authorizations/${member.asaas_pix_authorization_id}`).catch(gone);
      }
      if (member.asaas_subscription_id) await asaas("DELETE", `/subscriptions/${member.asaas_subscription_id}`).catch(gone);
      if (member.status === "pausado") await pause(sb, member as Member, "cancelado");
      return json(req, { ok: true, ate: member.status === "pausado" ? null : member.paid_until });
    }
    if (acao === "retomar") {
      const { data: r, error } = await sb.rpc("registrar_retomada", { p_member: member.id });
      if (error) throw error;
      if (!r?.ok) return json(req, { error: r?.reason ?? "Não há pausa marcada." }, 409);
      // A próxima cobrança volta para hoje (ou para o fim do período pago, se a pausa nem começou).
      await asaas("PUT", `/subscriptions/${r.subscription_id}`, { nextDueDate: r.volta });
      return json(req, { ok: true, volta: r.volta });
    }

    const { data: v, error: vErr } = await sb.rpc("registrar_pausa", { p_member: member.id, p_meses: meses, p_gravar: false });
    if (vErr) throw vErr;
    if (acao === "consultar" || !v?.ok) {
      return json(req, { ok: Boolean(v?.ok), reason: v?.reason ?? null, inicio: v?.inicio ?? null, ate: v?.ate ?? null }, v?.ok || acao === "consultar" ? 200 : 409);
    }

    // Cobranças já geradas que venceriam durante a pausa: saem, para o Asaas não cobrar nem mandar o link.
    const pendentes = await asaas("GET", `/subscriptions/${v.subscription_id}/payments?status=PENDING`);
    for (const p of pendentes?.data ?? []) {
      if (p.dueDate && p.dueDate < v.ate) await asaas("DELETE", `/payments/${p.id}`);
    }
    // A próxima cobrança fica para o dia da volta.
    await asaas("PUT", `/subscriptions/${v.subscription_id}`, { nextDueDate: v.ate });

    const { data: g, error: gErr } = await sb.rpc("registrar_pausa", { p_member: member.id, p_meses: meses, p_gravar: true });
    if (gErr || !g?.ok) {
      // A cobrança já foi adiada, mas a pausa não ficou gravada: fica no log das funções para a equipe acertar.
      console.error("pausar: Asaas adiou, mas o banco não gravou", member.id, gErr ?? g);
      return json(req, { error: "A cobrança foi adiada, mas a pausa não ficou registrada. Fale com a equipe para conferir." }, 500);
    }
    return json(req, { ok: true, inicio: g.inicio, ate: g.ate });
  } catch (err) {
    console.error("pausar falhou:", err);
    if (err instanceof AsaasError && err.status === 400) return json(req, { error: err.message }, 400);
    return json(req, { error: "Não foi possível mudar a assinatura agora. Tente de novo em alguns minutos." }, 502);
  }
});
