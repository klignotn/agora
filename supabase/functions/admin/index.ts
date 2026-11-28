// POST /admin — API do painel. Corpo: { action, ...dados }.
// "login" troca ADMIN_PASSWORD por um token de 12 horas; as demais ações exigem
// "Authorization: Bearer <token>".
import { type Member, sendWelcome } from "../_shared/members.ts";
import { db, env, json, preflight, safeEqual } from "../_shared/util.ts";

const SESSION_MS = 12 * 60 * 60 * 1000;
const enc = new TextEncoder();

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sign(data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", enc.encode(env("ADMIN_SESSION_SECRET")), { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

async function issueToken(): Promise<string> {
  const payload = b64url(enc.encode(JSON.stringify({ exp: Date.now() + SESSION_MS })));
  return `${payload}.${await sign(payload)}`;
}

async function validToken(header: string | null): Promise<boolean> {
  const token = header?.replace(/^Bearer\s+/i, "") ?? "";
  const [payload, sig] = token.split(".");
  if (!payload || !sig || !safeEqual(sig, await sign(payload))) return false;
  try {
    const { exp } = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    return typeof exp === "number" && exp > Date.now();
  } catch {
    return false;
  }
}

async function sha256(text: string): Promise<string> {
  return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return preflight(req);
  if (req.method !== "POST") return json(req, { error: "Método não permitido." }, 405);

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return json(req, { error: "Dados inválidos." }, 400);
  }

  if (body?.action === "login") {
    const ok = safeEqual(await sha256(String(body.password ?? "")), await sha256(env("ADMIN_PASSWORD")));
    if (!ok) {
      await new Promise((r) => setTimeout(r, 1500)); // atrasa tentativas por força bruta
      return json(req, { error: "Senha incorreta." }, 401);
    }
    return json(req, { token: await issueToken() });
  }

  if (!(await validToken(req.headers.get("Authorization")))) {
    return json(req, { error: "Sessão expirada. Entre de novo." }, 401);
  }

  const sb = db();
  const fail = (message: string, status = 400) => json(req, { error: message }, status);

  try {
    switch (body.action) {
      case "overview": {
        const [members, removals, meetings, link, coupons] = await Promise.all([
          sb.from("members").select(
            "id, name, email, whatsapp, plan, payment_method, price, coupon_code, status, joined_at, last_charge_at, paid_until, welcome_sent_at, last_message_error, created_at",
          ).order("created_at", { ascending: false }),
          sb.from("removal_queue").select("id, reason, created_at, members(name, whatsapp)")
            .is("removed_at", null).order("created_at"),
          sb.from("meetings").select("id, date, name").order("date"),
          sb.from("settings").select("value").eq("key", "group_link").maybeSingle(),
          sb.from("coupons").select("*").order("created_at", { ascending: false }),
        ]);
        for (const r of [members, removals, meetings, link, coupons]) if (r.error) throw r.error;
        return json(req, {
          members: members.data,
          removals: removals.data,
          meetings: meetings.data,
          groupLink: link.data?.value ?? "",
          coupons: coupons.data,
        });
      }

      case "mark_removed": {
        const { error } = await sb.from("removal_queue").update({ removed_at: new Date().toISOString() })
          .eq("id", String(body.id));
        if (error) throw error;
        return json(req, { ok: true });
      }

      case "add_meeting": {
        const date = String(body.date ?? "");
        const name = String(body.name ?? "").trim() || "Porta de Prata";
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return fail("Data inválida.");
        const { error } = await sb.from("meetings").insert({ date, name });
        if (error) return fail(error.code === "23505" ? "Esse encontro já está na tabela." : error.message);
        return json(req, { ok: true });
      }

      case "delete_meeting": {
        const { error } = await sb.from("meetings").delete().eq("id", String(body.id));
        if (error) throw error;
        return json(req, { ok: true });
      }

      case "set_group_link": {
        const value = String(body.value ?? "").trim();
        if (!/^https:\/\/\S+$/.test(value)) return fail("O link precisa começar com https://");
        const { error } = await sb.from("settings").upsert({ key: "group_link", value });
        if (error) throw error;
        return json(req, { ok: true });
      }

      case "create_coupon": {
        const code = String(body.code ?? "").trim().toUpperCase();
        const percent = Number(body.percent_off);
        const maxUses = body.max_uses ? Number(body.max_uses) : null;
        if (!/^[A-Z0-9-]{4,40}$/.test(code)) return fail("Código: 4 a 40 letras, números ou hífen.");
        if (percent !== 50 && percent !== 100) return fail("Desconto deve ser 50 ou 100.");
        if (maxUses !== null && (!Number.isInteger(maxUses) || maxUses < 1)) return fail("Limite de usos inválido.");
        const { error } = await sb.from("coupons").insert({ code, percent_off: percent, max_uses: maxUses });
        if (error) return fail(error.code === "23505" ? "Esse código já existe." : error.message);
        return json(req, { ok: true });
      }

      case "toggle_coupon": {
        const { error } = await sb.from("coupons").update({ active: Boolean(body.active) })
          .eq("code", String(body.code));
        if (error) throw error;
        return json(req, { ok: true });
      }

      case "resend_welcome": {
        const { data: member } = await sb.from("members").select("*").eq("id", String(body.id)).maybeSingle();
        if (!member || member.status !== "ativo") return fail("Só é possível reenviar para membros ativos.");
        try {
          await sendWelcome(sb, member as Member);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          await sb.from("members").update({ last_message_error: message.slice(0, 500) }).eq("id", member.id);
          return fail(message, 502);
        }
        return json(req, { ok: true });
      }

      default:
        return fail("Ação desconhecida.");
    }
  } catch (err) {
    console.error(`admin ${body.action} falhou:`, err);
    return fail("Erro interno.", 500);
  }
});
