// @ts-check
// Páginas abertas: guarda a origem de quem chega (links curtos, buscadores) e acerta o ano do rodapé.
import { registrarChegada } from "./origem.js";

registrarChegada();
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());
