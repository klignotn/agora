// Web Push (RFC 8030) só com WebCrypto, sem pacotes externos: assinatura VAPID (RFC 8292) e o
// conteúdo cifrado em aes128gcm (RFC 8291 e RFC 8188). Testado contra o exemplo da RFC 8291.

type Bytes = Uint8Array<ArrayBuffer>;

const texto = (s: string): Bytes => new Uint8Array(new TextEncoder().encode(s));

export function b64urlDecode(s: string): Bytes {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function b64urlEncode(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function juntar(...partes: Uint8Array[]): Bytes {
  const out = new Uint8Array(partes.reduce((n, p) => n + p.length, 0));
  let i = 0;
  for (const p of partes) {
    out.set(p, i);
    i += p.length;
  }
  return out;
}

async function hkdf(salt: Bytes, ikm: Bytes, info: Bytes, bytes: number): Promise<Bytes> {
  const chave = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, chave, bytes * 8));
}

/** Chave privada P-256 a partir do par em base64url (pública não comprimida, 65 bytes; privada, 32). */
export function chavePrivada(publica: string, privada: string, uso: "ECDH" | "ECDSA"): Promise<CryptoKey> {
  const pub = b64urlDecode(publica);
  if (pub.length !== 65 || pub[0] !== 4) throw new Error("Chave pública VAPID inválida.");
  const jwk: JsonWebKey = {
    kty: "EC", crv: "P-256", ext: true,
    x: b64urlEncode(pub.slice(1, 33)), y: b64urlEncode(pub.slice(33, 65)), d: privada.replace(/=+$/, ""),
  };
  return uso === "ECDH"
    ? crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])
    : crypto.subtle.importKey("jwk", jwk, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
}

/** Só para o teste com o exemplo da RFC: o par do remetente e o salt fixos. */
export interface Fixos { remetentePublica: string; remetentePrivada: string; salt: Bytes }

/** Cifra a mensagem para a inscrição (RFC 8291) e devolve o corpo pronto para o POST. */
export async function cifrar(mensagem: Bytes, p256dh: string, auth: string, fixos?: Fixos): Promise<Bytes> {
  const uaPublica = b64urlDecode(p256dh);
  const segredoAuth = b64urlDecode(auth);
  let privada: CryptoKey;
  let asPublica: Bytes;
  if (fixos) {
    privada = await chavePrivada(fixos.remetentePublica, fixos.remetentePrivada, "ECDH");
    asPublica = b64urlDecode(fixos.remetentePublica);
  } else {
    const par = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    privada = par.privateKey;
    asPublica = new Uint8Array(await crypto.subtle.exportKey("raw", par.publicKey));
  }
  const uaChave = await crypto.subtle.importKey("raw", uaPublica, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const compartilhado = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaChave }, privada, 256));
  const ikm = await hkdf(segredoAuth, compartilhado, juntar(texto("WebPush: info\0"), uaPublica, asPublica), 32);
  const salt = fixos?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, texto("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, texto("Content-Encoding: nonce\0"), 12);
  const chave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // Um registro só: a mensagem seguida do delimitador 0x02 (último registro), sem preenchimento.
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, chave, juntar(mensagem, new Uint8Array([2]))));
  const cabecalho = new Uint8Array(21);
  cabecalho.set(salt, 0);
  new DataView(cabecalho.buffer).setUint32(16, 4096); // rs
  cabecalho[20] = asPublica.length; // idlen
  return juntar(cabecalho, asPublica, cifrado);
}

export interface Vapid { publica: string; privada: string; contato: string }

/** Cabeçalho Authorization do VAPID: um JWT ES256 para a origem do serviço de push, válido por 12 horas. */
export async function cabecalhoVapid(endpoint: string, vapid: Vapid, agora = Date.now()): Promise<string> {
  const json = (o: unknown) => b64urlEncode(texto(JSON.stringify(o)));
  const dados = `${json({ typ: "JWT", alg: "ES256" })}.${json({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 12 * 3600, sub: vapid.contato })}`;
  const chave = await chavePrivada(vapid.publica, vapid.privada, "ECDSA");
  const assinatura = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, chave, texto(dados)));
  return `vapid t=${dados}.${b64urlEncode(assinatura)}, k=${vapid.publica}`;
}

/** Os serviços de push dos navegadores (a mesma lista que push_inscrever aceita no banco). */
const SERVICOS = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|[a-z0-9-]+\.notify\.windows\.com|([a-z0-9-]+\.)*push\.apple\.com)\//;
export const endpointValido = (url: string): boolean => url.length <= 1024 && SERVICOS.test(url);

export interface Inscricao { endpoint: string; p256dh: string; auth: string }

/** Envia uma notificação. Devolve o status do serviço: 201 é aceita; 404 e 410, inscrição que morreu. */
export async function enviarPush(insc: Inscricao, mensagem: unknown, vapid: Vapid, ttl = 3 * 3600): Promise<number> {
  if (!endpointValido(insc.endpoint)) return 410;
  const corpo = await cifrar(texto(JSON.stringify(mensagem)), insc.p256dh, insc.auth);
  const resp = await fetch(insc.endpoint, {
    method: "POST",
    headers: {
      Authorization: await cabecalhoVapid(insc.endpoint, vapid),
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: String(ttl),
      Urgency: "normal",
    },
    body: corpo,
  });
  await resp.body?.cancel();
  return resp.status;
}
