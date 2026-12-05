// @ts-check
// Notificações no celular (Web Push). O navegador inscreve o aparelho com a chave pública VAPID de
// config.js e a inscrição vai para o banco (push_inscrever); a Edge Function enviar-push manda o
// lembrete do ofício. O service worker (sw.js) só mostra a notificação e abre o portal no toque.
import { sb } from "./sb.js";

const chave = () => window.AGORA_CONFIG?.vapidPublicKey || "";

/** O navegador aceita notificações e a chave da Ágora está configurada. */
export function pushDisponivel() {
  return Boolean(chave()) && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

/** iPhone e iPad: a notificação só existe com a Ágora adicionada à tela de início. */
export function precisaTelaInicio() {
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const instalada = window.matchMedia?.("(display-mode: standalone)").matches || navigator.standalone === true;
  return ios && !instalada;
}

export const pushBloqueado = () => "Notification" in window && Notification.permission === "denied";

function chaveBytes() {
  const b64 = chave().replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "===".slice((b64.length + 3) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function aparelho() {
  const ua = navigator.userAgent;
  const so = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : "outro sistema";
  const nav = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /SamsungBrowser/.test(ua) ? "Samsung" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "navegador";
  return `${nav} no ${so}`;
}

async function guardar(insc) {
  const j = insc.toJSON();
  const { error } = await sb.rpc("push_inscrever", { p_endpoint: j.endpoint, p_p256dh: j.keys?.p256dh, p_auth: j.keys?.auth, p_aparelho: aparelho() });
  if (error) throw error;
}

/** A inscrição deste aparelho, se houver. */
export async function inscricaoAtual() {
  if (!pushDisponivel()) return null;
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Pede a permissão, inscreve este aparelho e guarda no banco. */
export async function ligarPush() {
  const permissao = await Notification.requestPermission();
  if (permissao !== "granted") {
    throw new Error(permissao === "denied"
      ? "As notificações estão bloqueadas para a Ágora neste navegador. Libere nas configurações do site e tente de novo."
      : "Sem a sua permissão, a notificação não chega.");
  }
  await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  const reg = await navigator.serviceWorker.ready;
  let insc;
  try {
    insc = await reg.pushManager.getSubscription()
      ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveBytes() });
  } catch (err) {
    console.error("push: inscrição recusada pelo navegador", err);
    throw new Error("O navegador não conseguiu ligar as notificações agora. Tente de novo mais tarde.");
  }
  await guardar(insc);
  return insc;
}

/** Tira este aparelho da lista (no banco e no navegador). */
export async function desligarPush() {
  const insc = await inscricaoAtual();
  if (!insc) return;
  const { error } = await sb.rpc("push_cancelar", { p_endpoint: insc.endpoint });
  if (error) throw error;
  await insc.unsubscribe();
}

/** Ao abrir o perfil: reenvia a inscrição deste aparelho, que o servidor pode ter descartado. */
export async function sincronizarPush() {
  const insc = await inscricaoAtual().catch(() => null);
  if (insc) await guardar(insc).catch(() => {});
  return insc;
}
