// Página de chegada dos links curtos (/ig, /stories, /yt): guarda a origem, mostra a leitura de hoje,
// o vídeo do primeiro ritual e o próximo encontro.
import { fetchMeetings, proximoEncontro } from "./agenda.js";
import { carregarLeitura, dataLonga, semReferenciasInternas } from "./leitura-publica.js";
import { registrarChegada } from "./origem.js";
import { ligarVideos } from "./ui.js";

registrarChegada();
ligarVideos();
document.getElementById("ano").textContent = new Date().getFullYear();

/** O começo do texto, cortado numa palavra inteira. */
function trecho(texto, max = 260) {
  const primeiro = (texto ?? "").split(/\n\s*\n/)[0].trim();
  if (primeiro.length <= max) return primeiro;
  return `${primeiro.slice(0, primeiro.lastIndexOf(" ", max)).replace(/[,;:.]$/, "")}…`;
}

// A leitura de hoje: o mesmo texto que abre o ofício dos membros. Sem texto, o bloco fica escondido.
carregarLeitura().then((dados) => {
  const r = dados?.reading;
  if (!r) return;
  document.getElementById("leitura-hoje-data").textContent = `A leitura de hoje, ${dataLonga(dados.date)}`;
  document.getElementById("t-leitura-hoje").textContent = r.title;
  document.getElementById("leitura-hoje-trecho").textContent = trecho(r.body);
  document.getElementById("leitura-hoje-fonte").textContent = semReferenciasInternas(r.source);
  document.getElementById("leitura-hoje").hidden = false;
}).catch(() => {
  // sem a leitura, a página continua útil
});

try {
  const [proximo] = await fetchMeetings(1);
  if (proximo) proximoEncontro(document.getElementById("agenda-proximo"), proximo);
} catch {
  // sem a data, a página continua útil
}
