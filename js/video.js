// Vídeo da dupla dentro do site, direto entre os aparelhos (WebRTC), sem servidor de vídeo.
// O Supabase Realtime só leva os recados para os aparelhos se acharem, num canal privado
// "video:<dupla>" que só os membros da dupla podem usar. Áudio e vídeo vão criptografados de um
// aparelho ao outro: não passam pelos nossos servidores e não são gravados. Num trio, cada um se liga
// aos outros dois. Ainda sem servidor de retransmissão (TURN): em redes que bloqueiam a ligação
// direta, a sala avisa e oferece o plano B (um link externo). Cada tentativa fica registrada
// (conectou ou falhou, e por qual caminho) para decidir com números se o TURN vale a pena.
import { el, icon, sb } from "./sb.js";

// STUN só descobre o endereço de internet do aparelho; não vê nem repassa a conversa.
const ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const ESPERA_MS = 25000;

const navegador = () => {
  const ua = navigator.userAgent;
  const so = /iPhone|iPad|iPod/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : "outro";
  const nav = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) || /CriOS\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "outro";
  return `${nav} ${so}`;
};

async function rotaDe(pc) {
  try {
    const st = await pc.getStats();
    let par = null;
    st.forEach((r) => { if (r.type === "transport" && r.selectedCandidatePairId) par = st.get(r.selectedCandidatePairId); });
    if (!par) st.forEach((r) => { if (r.type === "candidate-pair" && r.nominated && r.state === "succeeded") par = r; });
    return (par && st.get(par.localCandidateId)?.candidateType) || null;
  } catch { return null; }
}

/**
 * A sala de vídeo da dupla. opts: { grupo, me: { id, nome }, outros: ["Ana"], planoB: { href, label },
 * aoMudar(conectados) } — aoMudar avisa quantas pessoas estão ligadas agora (para o cronômetro).
 * Devolve o elemento da sala.
 */
export function salaDeVideo({ grupo, me, outros = [], planoB, aoMudar = () => {} }) {
  const chave = `${me.id}:${Math.random().toString(36).slice(2, 10)}`;
  const peers = new Map();
  let canal = null, local = null, dentro = false;

  const palco = el("div", { class: "video-palco" });
  const estado = el("p", { class: "video-estado", role: "status", "aria-live": "polite" });
  const controles = el("div", { class: "video-controles" });
  const raiz = el("section", { class: "video-sala", "aria-label": "Sala de vídeo da dupla" }, palco, estado, controles);

  const quem = outros.length ? outros.join(" e ") : "a sua dupla";
  const dizer = (texto, ...extra) => estado.replaceChildren(texto, ...extra);
  const conectados = () => [...peers.values()].filter((p) => p.conectou && !p.falhou).length;
  const avisar = () => {
    aoMudar(conectados());
    raiz.classList.toggle("com-gente", conectados() > 0);
    palco.dataset.pessoas = String(1 + peers.size);
    if (!dentro) return;
    if (conectados() > 0) dizer("Vocês estão ligados. A conversa vai direto entre os aparelhos, sem gravação.");
    else if (!peers.size) dizer(`Você está na sala. Assim que ${quem} entrar, a ligação começa sozinha.`);
    else if (![...peers.values()].some((p) => p.falhou)) dizer("Ligando os aparelhos…");
  };

  // ---------- Antes de entrar ----------

  function telaDeEntrada() {
    raiz.classList.remove("dentro", "com-gente");
    palco.replaceChildren(el("div", { class: "video-convite" },
      icon("video", "24"),
      el("p", {}, `A sala de vocês é aqui. Entrem quando estiverem prontos: ${quem} vê você assim que entrar também.`),
      el("p", { class: "ajuda" }, "A conversa vai direto de um aparelho ao outro, criptografada. Não passa pelos nossos servidores e não é gravada.")));
    controles.replaceChildren(el("button", { type: "button", class: "btn btn-largo", onclick: entrar }, icon("video", "16"), "Entrar na sala"));
    dizer("");
  }

  // ---------- Entrar ----------

  async function pegarMidia() {
    const audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    const video = { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } };
    if (!navigator.mediaDevices?.getUserMedia) return { stream: null, aviso: "Este navegador não liberou câmera nem microfone. Você vai ver e ouvir, mas não aparecer." };
    try { return { stream: await navigator.mediaDevices.getUserMedia({ audio, video }), aviso: "" }; } catch { /* tenta só o áudio */ }
    try { return { stream: await navigator.mediaDevices.getUserMedia({ audio }), aviso: "Sem câmera: os outros vão só ouvir você." }; } catch { /* segue sem nada */ }
    return { stream: null, aviso: "Sem câmera nem microfone (o navegador não deu permissão). Você vai ver e ouvir, mas não aparecer." };
  }

  async function entrar() {
    if (dentro) return;
    controles.replaceChildren();
    dizer("Pedindo câmera e microfone…");
    const { stream, aviso } = await pegarMidia();
    local = stream;
    dentro = true;
    raiz.classList.add("dentro");
    palco.replaceChildren(quadroLocal());
    desenharControles();

    if (typeof sb.channel !== "function") { dizer("A sala de vídeo não está disponível agora. ", linkPlanoB()); return; }
    try {
      const { data: { session } } = await sb.auth.getSession();
      if (session && sb.realtime?.setAuth) sb.realtime.setAuth(session.access_token);
    } catch { /* o cliente já leva o token */ }
    canal = sb.channel(`video:${grupo}`, { config: { private: true, broadcast: { self: false }, presence: { key: chave } } });
    canal.on("presence", { event: "sync" }, sincronizar);
    canal.on("broadcast", { event: "sinal" }, ({ payload }) => receber(payload));
    canal.subscribe(async (status) => {
      if (!dentro) return;
      if (status === "SUBSCRIBED") {
        await canal.track({ id: me.id, nome: me.nome });
        dizer(aviso ? `${aviso} ` : "", `Você está na sala. Assim que ${quem} entrar, a ligação começa sozinha.`);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
        dizer("Não foi possível abrir a sala agora. Recarregue a página ou use o plano B: ", linkPlanoB());
      }
    });
  }

  function quadroLocal() {
    const v = el("video", { class: "video-eu", autoplay: true, muted: true, playsinline: true });
    v.muted = true;
    if (local?.getVideoTracks().length) v.srcObject = local;
    return el("figure", { class: `video-quadro video-quadro-eu${local?.getVideoTracks().length ? "" : " sem-video"}` },
      v, el("figcaption", {}, "Você"));
  }

  // ---------- Controles ----------

  function botaoTrilha(tipo, rotulo, nome, feminino = false) {
    const trilha = tipo === "audio" ? local?.getAudioTracks()[0] : local?.getVideoTracks()[0];
    const b = el("button", { type: "button", class: "btn btn-linha video-botao", disabled: !trilha, "aria-pressed": "false" });
    const pinta = () => {
      const desligado = trilha ? !trilha.enabled : true;
      b.classList.toggle("desligado", desligado);
      b.setAttribute("aria-pressed", String(desligado));
      b.replaceChildren(icon(nome, "16"), el("span", {}, rotulo), el("span", { class: "video-trilha-estado" }, desligado ? (feminino ? " desligada" : " desligado") : (feminino ? " ligada" : " ligado")));
    };
    b.addEventListener("click", () => { if (trilha) { trilha.enabled = !trilha.enabled; pinta(); } });
    pinta();
    return b;
  }

  function desenharControles() {
    controles.replaceChildren(
      botaoTrilha("audio", "Microfone", "microfone"),
      botaoTrilha("video", "Câmera", "video", true),
      el("button", { type: "button", class: "btn video-botao video-sair", onclick: sair }, icon("sair-chamada", "16"), "Sair"));
  }

  const linkPlanoB = () => planoB
    ? el("a", { class: "link link-ouro", href: planoB.href, target: "_blank", rel: "noopener" }, planoB.label)
    : el("span", {}, "combinem um link pela conversa da dupla.");

  // ---------- Quem está na sala ----------

  function sincronizar() {
    if (!canal) return;
    const st = canal.presenceState();
    const presentes = new Map();
    for (const [k, lista] of Object.entries(st)) if (k !== chave && lista?.[0]) presentes.set(k, lista[0]);
    for (const [k, info] of presentes) if (!peers.has(k)) criarPeer(k, info);
    for (const k of [...peers.keys()]) if (!presentes.has(k)) fecharPeer(k);
    avisar();
  }

  function criarPeer(k, info = {}) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    const nome = info.id === me.id ? "Você (outro aparelho)" : (info.nome || "Sua dupla");
    const video = el("video", { autoplay: true, playsinline: true });
    const aviso = el("p", { class: "video-aviso" }, "Ligando…");
    const quadro = el("figure", { class: "video-quadro sem-video ligando" }, video, el("figcaption", {}, nome), aviso);
    // Só um lado chama (faz a oferta) e o outro sempre atende: as duas pontas nunca ligam ao mesmo
    // tempo. id: esta tentativa de ligação (muda a cada recomeço); remoto: a tentativa do outro lado.
    const peer = { chave: k, id: Math.random().toString(36).slice(2, 10), remoto: null, info, pc, nome, quadro, aviso,
      chama: chave < k, conectou: false, falhou: false, reiniciou: false,
      refeito: Boolean(info.refeito), inicio: Date.now(), pendentes: [], relogio: null, vigia: null, fila: Promise.resolve() };
    peers.set(k, peer);
    palco.append(quadro);

    if (local) for (const t of local.getTracks()) pc.addTrack(t, local);
    // Quem chama pede áudio e vídeo mesmo sem ter os seus (para receber os do outro lado); quem atende
    // responde ao que foi pedido, com as trilhas que tiver.
    if (peer.chama) {
      if (!local?.getAudioTracks().length) pc.addTransceiver("audio", { direction: "recvonly" });
      if (!local?.getVideoTracks().length) pc.addTransceiver("video", { direction: "recvonly" });
    }

    pc.ontrack = ({ track, streams }) => {
      const s = streams?.[0] ?? (video.srcObject instanceof MediaStream ? video.srcObject : new MediaStream());
      if (!streams?.[0]) s.addTrack(track);
      if (video.srcObject !== s) video.srcObject = s;
      if (track.kind === "video") {
        quadro.classList.remove("sem-video");
        track.addEventListener("mute", () => quadro.classList.add("sem-video"));
        track.addEventListener("unmute", () => quadro.classList.remove("sem-video"));
      }
      video.play?.().catch(() => {});
    };
    pc.onicecandidate = ({ candidate }) => { if (candidate) enviar(k, { candidate: candidate.toJSON() }); };
    pc.onnegotiationneeded = () => {
      if (!peer.chama) return;
      peer.fila = peer.fila.then(async () => {
        if (peers.get(k) !== peer || pc.signalingState !== "stable") return;
        try {
          await pc.setLocalDescription(await pc.createOffer());
          enviar(k, { description: pc.localDescription.toJSON() });
        } catch (e) { console.warn("vídeo: oferta", e); }
      });
    };
    pc.onconnectionstatechange = () => mudouEstado(peer);
    pc.oniceconnectionstatechange = () => { if (!("connectionState" in pc)) mudouEstado(peer); };
    peer.relogio = setTimeout(() => { if (!peer.conectou) falhou(peer); }, ESPERA_MS);
    // Se em 10 s a ligação não fechou, quem chama recomeça do zero uma vez (o outro lado percebe pela
    // nova identificação da tentativa e recomeça junto).
    if (peer.chama && !peer.refeito) {
      peer.vigia = setTimeout(() => {
        if (peers.get(k) === peer && !peer.conectou && !peer.falhou) tentarDeNovo(k, { refeito: true });
      }, 10000);
    }
    return peer;
  }

  function enviar(para, dados) {
    const pcid = peers.get(para)?.id;
    canal?.send({ type: "broadcast", event: "sinal", payload: { de: chave, para, pcid, id: me.id, nome: me.nome, ...dados } });
  }

  function receber(msg) {
    if (!dentro || !msg || msg.para !== chave || msg.de === chave) return;
    let peer = peers.get(msg.de);
    // Quem atende pediu para recomeçar ("Tentar de novo" do lado de lá): quem chama refaz a ligação.
    if (msg.recomecar) {
      if (peer?.chama) tentarDeNovo(msg.de, { refeito: true });
      const novo = peers.get(msg.de);
      if (novo) novo.remoto = msg.pcid ?? null;
      return;
    }
    // O outro lado recomeçou (nova tentativa): a nossa ligação antiga não serve mais.
    if (peer && peer.remoto && msg.pcid && msg.pcid !== peer.remoto) {
      const refeito = peer.refeito;
      fecharPeer(msg.de);
      peer = null;
      peer = criarPeer(msg.de, { id: msg.id, nome: msg.nome, refeito });
    }
    peer ??= criarPeer(msg.de, { id: msg.id, nome: msg.nome });
    if (msg.pcid) peer.remoto = msg.pcid;
    // Uma mensagem de cada vez, na ordem em que chegaram.
    peer.fila = peer.fila.then(() => processar(peer, msg));
  }

  async function processar(peer, msg) {
    if (peers.get(peer.chave) !== peer) return;
    const { pc } = peer;
    try {
      if (msg.description) {
        const tipo = msg.description.type;
        // Quem chama só aceita respostas; quem atende só aceita ofertas.
        if ((tipo === "offer") === peer.chama) return;
        if (tipo === "answer" && pc.signalingState !== "have-local-offer") return;
        await pc.setRemoteDescription(msg.description);
        for (const c of peer.pendentes.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        if (msg.description.type === "offer" && pc.signalingState === "have-remote-offer") {
          await pc.setLocalDescription();
          enviar(msg.de, { description: pc.localDescription.toJSON() });
        }
      } else if (msg.candidate) {
        if (!pc.remoteDescription) { peer.pendentes.push(msg.candidate); return; }
        try { await pc.addIceCandidate(msg.candidate); } catch (e) { console.warn("vídeo: candidato", e); }
      }
    } catch (e) { console.warn("vídeo: sinal", e); }
  }

  async function mudouEstado(peer) {
    const { pc } = peer;
    const s = pc.connectionState ?? pc.iceConnectionState;
    if (s === "connected" || s === "completed") {
      peer.quadro.classList.remove("ligando", "oscilando", "falhou");
      peer.aviso.textContent = "";
      if (!peer.conectou) {
        peer.conectou = true;
        peer.falhou = false;
        clearTimeout(peer.relogio);
        registrar("conectou", await rotaDe(pc), peer);
      }
    } else if (s === "disconnected") {
      peer.quadro.classList.add("oscilando");
      peer.aviso.textContent = "A ligação oscilou. Tentando manter…";
    } else if (s === "failed") {
      if (!peer.reiniciou) {
        peer.reiniciou = true;
        peer.aviso.textContent = "Tentando de novo…";
        // Quem chama refaz o caminho (nova oferta); quem atende espera por ela.
        if (peer.chama) { try { pc.restartIce(); } catch { falhou(peer); } }
        clearTimeout(peer.relogio);
        peer.relogio = setTimeout(() => { if (pc.connectionState !== "connected") falhou(peer); }, ESPERA_MS);
      } else falhou(peer);
    }
    avisar();
  }

  function falhou(peer) {
    if (peer.falhou || !peers.has(peer.chave)) return;
    peer.falhou = true;
    peer.conectou = false;
    registrar("falhou", null, peer);
    peer.quadro.classList.remove("ligando", "oscilando");
    peer.quadro.classList.add("falhou");
    peer.aviso.replaceChildren(
      el("span", {}, "Não conseguimos ligar vocês por aqui. Algumas redes (operadora de celular, wi-fi de empresa) bloqueiam a ligação direta."),
      el("span", { class: "video-aviso-acoes" },
        el("button", { type: "button", class: "btn btn-pequeno", onclick: () => tentarDeNovo(peer.chave) }, "Tentar de novo"),
        linkPlanoB()));
    dizer("A ligação direta não deu certo nesta rede. Vocês podem tentar de novo, trocar de rede (do wi-fi para os dados, por exemplo) ou usar o plano B: ", linkPlanoB());
    avisar();
  }

  function tentarDeNovo(k, extra = {}) {
    const info = canal?.presenceState()?.[k]?.[0] ?? peers.get(k)?.info;
    fecharPeer(k);
    if (!info) return avisar();
    const novo = criarPeer(k, { ...info, ...extra });
    // Quem atende não faz oferta: pede para quem chama recomeçar.
    if (!novo.chama) enviar(k, { recomecar: true });
    avisar();
  }

  function fecharPeer(k) {
    const peer = peers.get(k);
    if (!peer) return;
    clearTimeout(peer.relogio);
    clearTimeout(peer.vigia);
    try { peer.pc.close(); } catch { /* já fechada */ }
    peer.quadro.remove();
    peers.delete(k);
  }

  function registrar(resultado, rota, peer) {
    sb.rpc("registrar_video", {
      p_group: grupo, p_resultado: resultado, p_rota: rota,
      p_segundos: Math.round((Date.now() - peer.inicio) / 1000), p_navegador: navegador(),
    }).then(() => {}, () => {});
  }

  // ---------- Sair ----------

  async function sair() {
    if (!dentro) return;
    dentro = false;
    for (const k of [...peers.keys()]) fecharPeer(k);
    for (const t of local?.getTracks() ?? []) t.stop();
    local = null;
    const c = canal;
    canal = null;
    try { await c?.untrack(); } catch { /* já saiu */ }
    try { if (c) await sb.removeChannel(c); } catch { /* já saiu */ }
    aoMudar(0);
    raiz.dispatchEvent(new CustomEvent("saiu"));
    telaDeEntrada();
  }

  addEventListener("pagehide", () => { if (dentro) sair(); });
  raiz.sair = sair;
  if (/[?&]mock=1/.test(location.search)) window.__video = { peers, get canal() { return canal; } };
  telaDeEntrada();
  return raiz;
}
