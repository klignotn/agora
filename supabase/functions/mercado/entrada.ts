// Limpeza do que chega do navegador para o Mercado (sem banco nem rede, para poder testar).

export const ehUuid = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(v);

/** O código que abre um pedido: 64 letras e números. */
export const ehCodigo = (v: unknown): v is string => typeof v === "string" && /^[0-9a-f]{64}$/.test(v);

export const limpaTexto = (v: unknown, max: number): string => String(v ?? "").trim().replace(/\s+/g, " ").slice(0, max);

// deno-lint-ignore no-explicit-any
export function limpaEndereco(e: any): Record<string, string> {
  return {
    cep: String(e?.cep ?? "").replace(/\D/g, "").slice(0, 8), rua: limpaTexto(e?.rua, 120), numero: limpaTexto(e?.numero, 20),
    complemento: limpaTexto(e?.complemento, 60), bairro: limpaTexto(e?.bairro, 80), cidade: limpaTexto(e?.cidade, 80), uf: limpaTexto(e?.uf, 2).toUpperCase(),
  };
}

/** Nome de arquivo seguro para o Storage: sem acento, sem barra, com a extensão. */
export function limpaNome(v: unknown): string {
  const n = String(v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/^[-.]+|-+(?=\.)/g, "");
  const ponto = n.lastIndexOf(".");
  const ext = ponto > 0 ? n.slice(ponto).slice(0, 6).toLowerCase() : "";
  return ((ponto > 0 ? n.slice(0, ponto) : n).slice(0, 60) || "arquivo") + ext;
}

export const arquivoPermitido = (nome: string): boolean => /\.(pdf|zip|epub|jpe?g|png|webp|mp3|m4a|aac|ogg|opus|webm|wav)$/i.test(nome);
