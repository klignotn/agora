// Página de chegada dos links curtos (/ig, /stories, /yt): guarda a origem e mostra o próximo encontro.
import { fetchMeetings, proximoEncontro } from "./agenda.js";
import { registrarChegada } from "./origem.js";

registrarChegada();
document.getElementById("ano").textContent = new Date().getFullYear();

try {
  const [proximo] = await fetchMeetings(1);
  if (proximo) proximoEncontro(document.getElementById("agenda-proximo"), proximo);
} catch {
  // sem a data, a página continua útil
}
