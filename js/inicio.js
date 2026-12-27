import { dateParts, describeMeeting, fetchMeetings, proximoEncontro } from "./agenda.js";
import { ligarVideos, revelar } from "./ui.js";
import { registrarChegada } from "./origem.js";
import { ligarEventos } from "./funil.js";
import { contagemPorta } from "./porta.js";

// Porta de Prata: a contagem entra antes de tudo, no alto da página.
const porta = contagemPorta({
  texto: "Na noite de lua cheia, quem criou a conta até a véspera atravessa a porta e tem o seu sigilo ativado.",
  acao: { href: "entrar.html#cadastro", label: "Criar conta grátis" },
});
document.getElementById("porta-prata")?.replaceChildren(...(porta ? [porta] : []));

// Avisos com prazo (data-ate no HTML) saem sozinhos quando ele passa.
for (const aviso of document.querySelectorAll("[data-ate]")) {
  if (Date.now() >= Date.parse(/** @type {HTMLElement} */ (aviso).dataset.ate ?? "")) aviso.remove();
}

registrarChegada();
ligarEventos();
revelar();
document.getElementById("ano").textContent = new Date().getFullYear();

// Cabeçalho: o "Criar conta grátis" do alto só aparece depois que o botão do topo sai da tela.
const botaoTopo = document.querySelector(".topo .acoes");
if (botaoTopo && "IntersectionObserver" in window) {
  document.body.classList.add("js-topo");
  new IntersectionObserver(([e]) => document.body.classList.toggle("passou-topo", !e.isIntersecting && e.boundingClientRect.top < 0))
    .observe(botaoTopo);
}

// Altares do Primeiro Selo: setas que andam a faixa (no computador) e somem nas pontas.
const trilho = document.querySelector(".altares");
const setas = [...document.querySelectorAll(".altares-seta")];
if (trilho && setas.length) {
  const atualizar = () => {
    const fim = trilho.scrollWidth - trilho.clientWidth - 2;
    for (const b of setas) b.disabled = b.dataset.dir === "prev" ? trilho.scrollLeft <= 2 : trilho.scrollLeft >= fim;
  };
  for (const b of setas) {
    b.addEventListener("click", () => trilho.scrollBy({
      left: (b.dataset.dir === "next" ? 1 : -1) * trilho.clientWidth * 0.8,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    }));
  }
  trilho.addEventListener("scroll", atualizar, { passive: true });
  addEventListener("resize", atualizar);
  addEventListener("load", atualizar);
  atualizar();
}

// Vídeo do Primeiro Selo: só a capa até a pessoa clicar (o player do YouTube não carrega antes).
ligarVideos();
// As datas vêm da tabela pública de encontros; se falhar, fica a lista escrita acima.
try {
  const meetings = await fetchMeetings(4);
  if (meetings.length) {
    const lista = document.getElementById("lista-encontros");
    lista.replaceChildren(...meetings.map((m) => {
      const d = dateParts(m.date);
      const li = document.createElement("li");
      li.innerHTML = `<p class="data">${d.dia}<small>${d.mes}</small></p><div><p class="nome"></p><p class="desc"></p></div>`;
      li.querySelector(".nome").textContent = m.name;
      li.querySelector(".desc").textContent = `${d.semana[0].toUpperCase()}${d.semana.slice(1)}. ${describeMeeting(m.name)}`;
      return li;
    }));
    marcarEventos(meetings);
    proximoEncontro(document.getElementById("agenda-proximo"), meetings[0]);
    // Convite do meio da página: a data da próxima Porta de Prata.
    const porta = meetings.find((m) => /porta de prata/i.test(m.name));
    const convite = document.getElementById("convite-porta");
    if (porta && convite) {
      const quando = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "numeric", month: "long" })
        .format(new Date(`${porta.date.slice(0, 10)}T12:00:00-03:00`));
      convite.textContent = `Quem bate à porta agora começa no Grau 0 e passa ao Grau I na Porta de Prata de ${quando}, na lua cheia, às 21h. Os graus 0 e I são gratuitos.`;
    }
  }
} catch { /* sem o calendário, a página segue sem as datas */ }

/** Dados estruturados (schema.org Event) dos próximos encontros, para os buscadores. */
function marcarEventos(meetings) {
  const eventos = meetings.map((m) => ({
    "@type": "Event",
    name: `${m.name} · Ágora`,
    description: describeMeeting(m.name),
    startDate: `${m.date.slice(0, 10)}T21:00:00-03:00`,
    endDate: `${m.date.slice(0, 10)}T22:30:00-03:00`,
    eventAttendanceMode: "https://schema.org/OnlineEventAttendanceMode",
    eventStatus: "https://schema.org/EventScheduled",
    location: { "@type": "VirtualLocation", url: "https://novaagora.org/#calendario" },
    image: "https://novaagora.org/img/og-agora.jpg",
    inLanguage: "pt-BR",
    organizer: { "@type": "EducationalOrganization", name: "Ágora", url: "https://novaagora.org/" },
  }));
  const s = document.createElement("script");
  s.type = "application/ld+json";
  s.textContent = JSON.stringify({ "@context": "https://schema.org", "@graph": eventos });
  document.head.append(s);
}
