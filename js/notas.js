// @ts-check
// Anotações nas leituras: o mesmo editor no Início (embaixo de cada leitura) e no Diário (aba Leituras).
// Grava sozinho enquanto a pessoa escreve, guarda rascunho no aparelho até o servidor confirmar,
// grava na hora ao sair do campo ou da página e põe as gravações em fila.
import { authMessage, el, sb } from "./sb.js";
import { aoSair, rascunho } from "./ui.js";

/**
 * Campo de anotação de uma leitura.
 * { me, leitura: {id, title}, nota: {body, updated_at} | undefined, onSalvo(texto), rows, idPrefixo }
 * Devolve { area, estado } para quem monta a moldura.
 */
export function editorNota({ me, leitura, nota, onSalvo, rows = 4, idPrefixo = "nota" }) {
  const area = el("textarea", { id: `${idPrefixo}-${leitura.id}`, maxlength: "5000", rows: String(rows),
    placeholder: "O que esta leitura despertou? Trechos, perguntas, ligações com a prática." });
  // O rascunho no aparelho vale mais que o do servidor se ficou algo sem gravar (página fechada,
  // rede caída): ele volta para o campo e é gravado de novo.
  const local = rascunho(`nota:${me.id}:${leitura.id}`);
  const guardado = local.ler();
  area.value = guardado ?? nota?.body ?? "";
  const estado = el("span", { class: "ajuda nota-estado", "aria-live": "polite" }, nota?.updated_at ? "salvo" : "");
  let timer, fila = Promise.resolve(), largar = null;
  // Uma resposta atrasada nunca passa por cima de um texto mais novo.
  const gravar = () => {
    clearTimeout(timer);
    const texto = area.value;
    estado.textContent = "salvando…";
    fila = fila.then(async () => {
      const { error } = await sb.from("reading_notes").upsert({ profile_id: me.id, reading_id: leitura.id, body: texto, updated_at: new Date().toISOString() });
      if (error) { estado.textContent = `não salvou: ${authMessage(error)}. O texto fica guardado neste aparelho.`; return; }
      onSalvo?.(texto);
      if (area.value === texto) { local.limpar(); largar?.(); largar = null; estado.textContent = "salvo agora"; }
    });
    return fila;
  };
  area.addEventListener("input", () => {
    estado.textContent = "não salvo";
    local.guardar(area.value);
    largar ??= aoSair(gravar);
    clearTimeout(timer);
    timer = setTimeout(gravar, 1200);
  });
  area.addEventListener("blur", () => { if (largar) gravar(); });
  if (guardado != null && guardado !== (nota?.body ?? "")) { largar = aoSair(gravar); gravar(); }
  else if (guardado != null) local.limpar();
  return { area, estado };
}

export const palavras = (t) => (t?.trim() ? t.trim().split(/\s+/).length : 0);
