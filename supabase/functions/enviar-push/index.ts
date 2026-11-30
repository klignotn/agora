// POST /enviar-push — chamada pelo pg_cron (disparar_push, a cada 5 minutos e só quando há fila):
// manda as notificações pendentes de push_outbox para os aparelhos inscritos e apaga as inscrições
// que o serviço de push deu por mortas (404/410).
//
// Segredos da função: VAPID_PUBLIC_KEY e VAPID_PRIVATE_KEY (gere com scripts/gerar-chaves-push.ps1),
// PUSH_CRON_SECRET (o mesmo guardado no Vault como push_cron_secret) e, opcional, VAPID_SUBJECT.
// O gateway não exige JWT (config.toml): a função confere o próprio segredo.
import { db, env, safeEqual } from "../_shared/util.ts";
import { enviarPush, type Inscricao, type Vapid } from "../_shared/webpush.ts";

interface ItemFila {
  id: number;
  title: string;
  body: string;
  url: string;
  kind: string;
  inscricoes: (Inscricao & { id: string })[];
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Método não permitido", { status: 405 });
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token || !safeEqual(token, env("PUSH_CRON_SECRET"))) return new Response("Não autorizado", { status: 401 });

  const vapid: Vapid = {
    publica: env("VAPID_PUBLIC_KEY"),
    privada: env("VAPID_PRIVATE_KEY"),
    contato: Deno.env.get("VAPID_SUBJECT") ?? "https://novaagora.org",
  };
  const sb = db();
  const { data, error } = await sb.rpc("push_reservar", { p_limite: 100 });
  if (error) {
    console.error("enviar-push: não reservou a fila", error);
    return new Response("erro", { status: 500 });
  }

  const fila = (data ?? []) as ItemFila[];
  const mortas: string[] = [];
  let entregues = 0;
  for (const item of fila) {
    const mensagem = { title: item.title, body: item.body, url: item.url, tag: item.kind.split(":")[0] };
    let ok = 0;
    for (const insc of item.inscricoes) {
      try {
        const status = await enviarPush(insc, mensagem, vapid);
        if (status === 404 || status === 410) mortas.push(insc.id);
        else if (status >= 200 && status < 300) ok++;
        else console.warn("enviar-push: o serviço respondeu", status, new URL(insc.endpoint).host);
      } catch (e) {
        console.error("enviar-push: falha no envio", e);
      }
    }
    entregues += ok;
    const { error: e2 } = await sb.from("push_outbox").update({ sent_at: new Date().toISOString(), entregues: ok }).eq("id", item.id);
    if (e2) console.error("enviar-push: não marcou o envio", item.id, e2);
  }
  if (mortas.length) {
    const { error: e3 } = await sb.from("push_subscriptions").delete().in("id", mortas);
    if (e3) console.error("enviar-push: não apagou as inscrições mortas", e3);
  }
  return new Response(JSON.stringify({ notificacoes: fila.length, entregues, removidas: mortas.length }), {
    headers: { "Content-Type": "application/json" },
  });
});
