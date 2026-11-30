import { assert, assertEquals, assertFalse } from "jsr:@std/assert@1.0.13";
import { b64urlDecode, b64urlEncode, cabecalhoVapid, chavePrivada, cifrar, endpointValido } from "./webpush.ts";

// Exemplo da seção 5 da RFC 8291 (o corpo tem 144 bytes; o Content-Length 145 do texto é errata).
const RFC = {
  mensagem: "When I grow up, I want to be a watermelon",
  auth: "BTBZMqHH6r4Tts7J_aSIgg",
  receptorPublica: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  remetentePrivada: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  remetentePublica: "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  corpo: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml" +
    "mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT" +
    "pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

Deno.test("base64url: ida e volta, com e sem preenchimento", () => {
  const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
  assertEquals(b64urlDecode(b64urlEncode(bytes)), bytes);
  assertEquals(b64urlDecode("BTBZMqHH6r4Tts7J_aSIgg==").length, 16);
});

Deno.test("cifrar: reproduz o exemplo da RFC 8291", async () => {
  const corpo = await cifrar(new Uint8Array(new TextEncoder().encode(RFC.mensagem)), RFC.receptorPublica, RFC.auth, {
    remetentePublica: RFC.remetentePublica, remetentePrivada: RFC.remetentePrivada, salt: b64urlDecode(RFC.salt),
  });
  assertEquals(corpo.length, 144);
  assertEquals(b64urlEncode(corpo), RFC.corpo);
});

Deno.test("cifrar: chave efêmera nova a cada envio", async () => {
  const msg = new Uint8Array([1, 2, 3]);
  const a = await cifrar(msg, RFC.receptorPublica, RFC.auth);
  const b = await cifrar(msg, RFC.receptorPublica, RFC.auth);
  assertEquals(a.length, 21 + 65 + 3 + 1 + 16);
  assertFalse(b64urlEncode(a) === b64urlEncode(b));
});

Deno.test("VAPID: JWT ES256 para a origem do serviço, verificável com a chave pública", async () => {
  const vapid = { publica: RFC.remetentePublica, privada: RFC.remetentePrivada, contato: "https://novaagora.org" };
  const cab = await cabecalhoVapid("https://fcm.googleapis.com/fcm/send/abc", vapid, Date.UTC(2026, 11, 3));
  const [, t, k] = cab.match(/^vapid t=([^,]+), k=(.+)$/) ?? [];
  assertEquals(k, vapid.publica);
  const [h, c, s] = t.split(".");
  assertEquals(JSON.parse(new TextDecoder().decode(b64urlDecode(h))), { typ: "JWT", alg: "ES256" });
  const claims = JSON.parse(new TextDecoder().decode(b64urlDecode(c)));
  assertEquals(claims.aud, "https://fcm.googleapis.com");
  assertEquals(claims.exp, Date.UTC(2026, 11, 3) / 1000 + 12 * 3600);
  const publica = await crypto.subtle.importKey("raw", b64urlDecode(vapid.publica), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  const ok = await crypto.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, publica, b64urlDecode(s), new Uint8Array(new TextEncoder().encode(`${h}.${c}`)));
  assert(ok);
  await chavePrivada(vapid.publica, vapid.privada, "ECDH"); // o mesmo par serve para os dois usos
});

Deno.test("endpointValido: só os serviços de push conhecidos", () => {
  assert(endpointValido("https://fcm.googleapis.com/fcm/send/abc:def"));
  assert(endpointValido("https://updates.push.services.mozilla.com/wpush/v2/gAAA"));
  assert(endpointValido("https://wns2-bn3p.notify.windows.com/w/?token=x"));
  assert(endpointValido("https://web.push.apple.com/QGx"));
  assertFalse(endpointValido("http://fcm.googleapis.com/fcm/send/abc"));
  assertFalse(endpointValido("https://fcm.googleapis.com.exemplo.com/x"));
  assertFalse(endpointValido("https://169.254.169.254/latest/meta-data/"));
  assertFalse(endpointValido("https://okjqibsdatyozuqwqpxg.supabase.co/rest/v1/"));
});
