// Fase 2 opcional: cria a sala de vídeo da dupla no Daily.co e grava o link em relationships.
// Fica desligada até existir DAILY_API_KEY no Supabase e dailyRooms: true em config.js.
//
// POST /functions/v1/criar-sala  { group_id }  (Authorization: Bearer <token do usuário>)
// → { url }
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { env, json, preflight } from "../_shared/util.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  const apiKey = Deno.env.get("DAILY_API_KEY");
  if (!apiKey) return json(req, { error: "A criação automática de salas ainda não está ligada. Cole o link de uma sala." }, 503);

  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const body = await req.json().catch(() => ({}));
  const group = typeof body.group_id === "string" ? body.group_id : "";
  if (!token || !/^[0-9a-f-]{36}$/i.test(group)) return json(req, { error: "Pedido inválido." }, 400);

  // Cliente com o token da pessoa: as regras do banco decidem se ela é da dupla.
  const sb = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    auth: { persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: dentro, error: e1 } = await sb.rpc("in_my_seal_group", { p_group: group });
  if (e1) return json(req, { error: "Entre na sua conta de novo." }, 401);
  if (!dentro) return json(req, { error: "Você não faz parte desta dupla." }, 403);

  // Sala privada só no nome (link difícil de adivinhar), sem gravação, sem prazo.
  const res = await fetch("https://api.daily.co/v1/rooms", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      name: `agora-${group.slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}`,
      privacy: "public",
      properties: { enable_chat: true, enable_recording: false, start_video_off: false, lang: "pt" },
    }),
  });
  const room = await res.json().catch(() => ({}));
  if (!res.ok || typeof room.url !== "string") {
    console.error("Daily falhou:", res.status, room);
    return json(req, { error: "Não foi possível criar a sala agora. Cole o link de uma sala do Google Meet." }, 502);
  }

  const { error: e2 } = await sb.rpc("set_seal_room", { p_group: group, p_url: room.url });
  if (e2) return json(req, { error: e2.message }, 400);
  return json(req, { url: room.url });
});
