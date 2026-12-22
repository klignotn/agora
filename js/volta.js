// @ts-check
// Para onde a pessoa ia quando precisou criar a conta. O link do e-mail (ou o da fila) às vezes a
// deixa no portal: com o destino guardado neste aparelho, ela segue para onde queria, uma vez só.
const CHAVE = "agora:volta";
const VALIDADE = 7 * 864e5;
/** Só páginas que fazem sentido depois de dias. */
const ACEITAS = /^minha-banca\.html$/;

/** @param {string} destino */
export function guardarVolta(destino) {
  if (!ACEITAS.test(destino)) return;
  try { localStorage.setItem(CHAVE, JSON.stringify({ para: destino, ate: Date.now() + VALIDADE })); } catch { /* sem armazenamento */ }
}

/** O destino guardado, ou null. @returns {string | null} */
export function lerVolta() {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
    return v && v.ate > Date.now() && ACEITAS.test(v.para) ? v.para : null;
  } catch { return null; }
}

export function esquecerVolta() {
  try { localStorage.removeItem(CHAVE); } catch { /* sem armazenamento */ }
}
