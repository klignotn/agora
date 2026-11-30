// O quadro das horas planetárias: a cidade, a hora de agora e a seguinte, e a tabela do dia.
// Usado em Magia na Prática (portal) e na página pública horas-planetarias.html. Não carrega o
// Supabase: só o cálculo de horas.js e o el() de ui.js.
import { CIDADES, DIA_MS, diaPlanetario, diaValido, hm, horaDe, horasDoDia, nomePlaneta, PLANETAS } from "./horas.js";
import { el } from "./ui.js";

const CHAVE = "agora-local";
const AQUI = "aqui";
const PADRAO = CIDADES.find((c) => c.id === "sao-paulo");

/** A cidade pedida na URL, ou a guardada neste navegador, ou São Paulo. */
export function lerLocal(pedida) {
  const daUrl = pedida && CIDADES.find((c) => c.id === pedida);
  if (daUrl) return daUrl;
  try {
    const l = JSON.parse(localStorage.getItem(CHAVE) ?? "null");
    if (l?.id) return CIDADES.find((c) => c.id === l.id) ?? PADRAO;
    // "Usar minha localização" guarda só as coordenadas; o fuso é o do aparelho.
    if (Number.isFinite(l?.lat) && Number.isFinite(l?.lng)) return { id: AQUI, nome: "a sua localização", lat: l.lat, lng: l.lng };
  } catch {
    // sem armazenamento
  }
  return PADRAO;
}

function guardarLocal(l) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(l.id === AQUI ? { lat: l.lat, lng: l.lng } : { id: l.id }));
  } catch {
    // sem armazenamento
  }
}

const faltam = (fim) => {
  const min = Math.max(1, Math.ceil((fim - Date.now()) / 60000));
  if (min < 60) return min === 1 ? "falta 1 minuto" : `faltam ${min} minutos`;
  return `faltam ${Math.floor(min / 60)} h ${String(min % 60).padStart(2, "0")} min`;
};

/**
 * @param {object} [opcoes]
 * @param {boolean} [opcoes.semana]  navegar pelos próximos sete dias (assinantes)
 * @param {string}  [opcoes.cidade]  id da cidade pedida na URL (?cidade=recife)
 * @param {Node}    [opcoes.depois]  o que vem depois da tabela (convite, aviso)
 * @param {(local: {id: string, nome: string}) => void} [opcoes.aoMudar]  quando a pessoa troca a cidade
 */
export function quadroHoras({ semana = false, cidade = null, depois = null, aoMudar = null } = {}) {
  let local = lerLocal(cidade);
  let desloc = 0; // dias a partir de hoje
  let fimAtual = 0;
  let contar = () => {};

  const status = el("p", { class: "ajuda horas-status", role: "status" });
  const dados = el("div", {});

  const trocar = (novo, aviso = "") => {
    local = novo;
    desloc = 0;
    guardarLocal(local);
    desenhar();
    status.textContent = aviso;
    aoMudar?.(local);
  };

  const sel = el("select", { id: "horas-cidade", onchange: () => {
    const c = CIDADES.find((x) => x.id === sel.value);
    if (c) trocar(c);
  } }, CIDADES.map((c) => el("option", { value: c.id }, c.nome)));
  const opcaoAqui = el("option", { value: AQUI }, "A sua localização");

  const usarLocalizacao = () => {
    status.textContent = "Procurando a sua localização…";
    navigator.geolocation.getCurrentPosition(
      (pos) => trocar({ id: AQUI, nome: "a sua localização", lat: pos.coords.latitude, lng: pos.coords.longitude },
        "Horas calculadas para a sua localização."),
      () => { status.textContent = "Não deu para usar a localização. Escolha a cidade mais próxima na lista."; },
      { maximumAge: DIA_MS, timeout: 10000 });
  };

  const controles = el("div", { class: "horas-local" },
    el("label", { for: "horas-cidade" }, "Cidade"),
    el("div", { class: "horas-local-linha" }, sel,
      "geolocation" in navigator && el("button", { type: "button", class: "btn btn-linha", onclick: usarLocalizacao }, "Usar minha localização")));

  const desenhar = () => {
    const foco = dados.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    if (local.id === AQUI) { if (!opcaoAqui.parentNode) sel.prepend(opcaoAqui); } else opcaoAqui.remove();
    sel.value = local.id;

    const agora = new Date();
    const tz = local.tz; // "a sua localização" não tem fuso: vale o do aparelho
    const emLocal = local.id === AQUI ? "onde você está" : `em ${local.nome}`;
    const hoje = diaPlanetario(agora, local.lat, local.lng);
    if (!diaValido(hoje)) {
      fimAtual = 0;
      dados.replaceChildren(el("p", { class: "secundario" }, "Nesta latitude o sol não nasce ou não se põe hoje, e as horas planetárias não se aplicam. Escolha outra cidade."));
      return;
    }
    const dia = desloc === 0 ? hoje : horasDoDia(new Date(hoje.data.getTime() + desloc * DIA_MS), local.lat, local.lng);
    const atual = desloc === 0 ? dia.horas.find((h) => agora >= h.inicio && agora < h.fim) : null;
    // Depois da última hora da noite vem a primeira do dia planetário seguinte.
    const proxima = atual && (dia.horas[atual.n] ?? horasDoDia(new Date(dia.data.getTime() + DIA_MS), local.lat, local.lng).horas[0]);
    fimAtual = atual ? atual.fim.getTime() : 0;

    const contagem = el("span", {});
    contar = () => { if (fimAtual) contagem.textContent = faltam(fimAtual); };
    contar();

    const dataTxt = dia.data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
    const outroFuso = tz && hm(agora, tz) !== hm(agora);
    const resumo = el("div", { class: "magia-hoje" },
      el("p", {}, el("span", { class: "rotulo" }, desloc === 0 ? "Hoje" : "Dia"), " ", dataTxt, ": ",
        el("strong", {}, `dia ${PLANETAS[dia.regente].artigo} ${nomePlaneta(dia.regente)}`)),
      el("p", { class: "secundario" },
        `${emLocal[0].toUpperCase()}${emLocal.slice(1)}, o sol nasce às ${hm(dia.nasce, tz)} e se põe às ${hm(dia.poe, tz)}`,
        outroFuso ? ` (hora local de ${local.nome}).` : "."),
      atual && el("div", { class: "hora-agora" },
        el("div", { class: "hora-cartao hora-cartao-atual" },
          el("p", { class: "rotulo" }, "Agora"),
          el("p", { class: "hora-planeta" }, horaDe(atual)),
          el("p", { class: "hora-quando" }, `Até ${hm(atual.fim, tz)}, `, contagem)),
        proxima && el("div", { class: "hora-cartao" },
          el("p", { class: "rotulo" }, "A seguir"),
          el("p", { class: "hora-planeta" }, horaDe(proxima)),
          el("p", { class: "hora-quando" }, `Das ${hm(proxima.inicio, tz)} às ${hm(proxima.fim, tz)}`))));

    const nav = semana && el("div", { class: "magia-dias" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", "data-foco": "anterior", disabled: desloc <= 0, onclick: () => { desloc -= 1; desenhar(); } }, "Dia anterior"),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", "data-foco": "proximo", disabled: desloc >= 7, onclick: () => { desloc += 1; desenhar(); } }, "Próximo dia"));

    const tabela = el("table", { class: "magia-tabela" },
      el("caption", { class: "sr-only" }, `As 24 horas planetárias de ${dataTxt}, ${emLocal}`),
      el("thead", {}, el("tr", {}, ["Hora", "Planeta", "Das", "Às"].map((t) => el("th", { scope: "col" }, t)))),
      el("tbody", {}, dia.horas.map((h) => {
        const ehAtual = h === atual;
        const ehProxima = h === proxima;
        return el("tr", { class: [h.noite && "noite", ehAtual && "atual", ehProxima && "proxima"].filter(Boolean).join(" ") || null, "aria-current": ehAtual ? "time" : null },
          el("td", {}, `${h.noite ? "Noite" : "Dia"} ${h.noite ? h.n - 12 : h.n}`),
          el("td", {}, nomePlaneta(h.planeta), ehAtual && el("span", { class: "hora-tag" }, "agora"), ehProxima && el("span", { class: "hora-tag" }, "a seguir")),
          el("td", {}, hm(h.inicio, tz)),
          el("td", {}, hm(h.fim, tz)));
      })));

    dados.replaceChildren(...[resumo, nav, el("div", { class: "tabela-rolagem" }, tabela), depois].filter(Boolean));
    if (foco) {
      const alvo = dados.querySelector(`[data-foco="${foco}"]`);
      (alvo && !alvo.disabled ? alvo : dados.querySelector(".magia-dias button:not(:disabled)"))?.focus();
    }
  };

  desenhar();
  // Com a página aberta, a contagem anda a cada meio minuto e o quadro se refaz quando a hora vira.
  setInterval(() => {
    if (desloc !== 0 || document.hidden) return;
    if (!fimAtual || Date.now() >= fimAtual) desenhar();
    else contar();
  }, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && desloc === 0) desenhar(); });
  return el("div", { class: "horas-quadro" }, controles, status, dados);
}
