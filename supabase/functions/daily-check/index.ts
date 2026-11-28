// POST /daily-check — roda uma vez por dia (pg_cron). Pausa quem está há 7 dias
// sem pagamento além do período pago. Protegida pelo cabeçalho "x-cron-secret".
import { type Member, pause } from "../_shared/members.ts";
import { addDays, db, env, safeEqual, today } from "../_shared/util.ts";

const GRACE_DAYS = 7;

Deno.serve(async (req) => {
  if (!safeEqual(req.headers.get("x-cron-secret") ?? "", env("CRON_SECRET"))) {
    return new Response("Não autorizado", { status: 401 });
  }

  const sb = db();
  const limit = addDays(today(), -GRACE_DAYS);
  // Bolsistas integrais (price = 0) nunca ficam inadimplentes.
  const { data, error } = await sb.from("members").select("*")
    .eq("status", "ativo").gt("price", 0).lt("paid_until", limit);
  if (error) throw error;

  let paused = 0;
  for (const member of (data ?? []) as Member[]) {
    try {
      await pause(sb, member, "inadimplente");
      paused++;
    } catch (err) {
      console.error(`Falha ao pausar ${member.id}:`, err);
    }
  }
  return Response.json({ checked: data?.length ?? 0, paused });
});
