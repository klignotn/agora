// Tipos das variáveis globais das páginas. Só o `deno check` lê este arquivo (via js/deno.json);
// o navegador não o carrega.

/** config.js: endereços e chaves públicas do projeto (nada aqui é segredo). */
interface AgoraConfig {
  functionsUrl: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  pixAutomatic?: boolean;
  dailyRooms?: boolean;
  googleLogin?: boolean;
  vapidPublicKey?: string;
  planoApoiador?: boolean;
  planoLivro?: boolean;
}

interface Window {
  AGORA_CONFIG: AgoraConfig;
  /** assinar.js terminou de carregar; até lá, assinar-guarda.js segura o envio do formulário. */
  agoraPronto?: boolean;
  /** Safari antigo. */
  webkitAudioContext?: typeof AudioContext;
}

interface Navigator {
  /** iOS: o site foi aberto pela tela de início (app instalado). */
  standalone?: boolean;
}
