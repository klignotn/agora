// Cliente mínimo da API v3 do Asaas.
import { env } from "./util.ts";

export class AsaasError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

// deno-lint-ignore no-explicit-any
export async function asaas<T = any>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  // Sandbox: https://api-sandbox.asaas.com · Produção: https://api.asaas.com
  const base = Deno.env.get("ASAAS_BASE_URL") ?? "https://api-sandbox.asaas.com";
  const res = await fetch(`${base}/v3${path}`, {
    method,
    headers: {
      "access_token": env("ASAAS_API_KEY"),
      "Content-Type": "application/json",
      "User-Agent": "agora/1.0",
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    // deno-lint-ignore no-explicit-any
    const message = data?.errors?.map((e: any) => e.description).join(" ") || `Asaas respondeu ${res.status}`;
    throw new AsaasError(message, res.status);
  }
  return data as T;
}
