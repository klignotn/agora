// @ts-check
// Página aberta das horas planetárias: o mesmo quadro de Magia, para qualquer pessoa, com a cidade
// na URL (?cidade=recife) para quem compartilhar o link.
import "./publico.js";
import { lerLocal, quadroHoras } from "./horas-quadro.js";

const pedida = new URLSearchParams(location.search).get("cidade");
const titulo = document.getElementById("titulo");

const nomear = (local) => {
  const em = local.id === "aqui" ? "" : ` em ${local.nome}`;
  titulo.textContent = `Horas planetárias de hoje${em}`;
  document.title = `Horas planetárias de hoje${em} · Ágora`;
};

nomear(lerLocal(pedida));
document.getElementById("quadro").replaceChildren(quadroHoras({
  cidade: pedida,
  aoMudar: (local) => {
    nomear(local);
    const u = new URL(location.href);
    if (local.id === "aqui") u.searchParams.delete("cidade");
    else u.searchParams.set("cidade", local.id);
    history.replaceState(history.state, "", u);
  },
}));
