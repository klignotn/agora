import { dateParts, describeMeeting, fetchMeetings, proximoEncontro } from "./agenda.js";
import { revelar } from "./ui.js";
import { registrarChegada } from "./origem.js";

registrarChegada();
revelar();
document.getElementById("ano").textContent = new Date().getFullYear();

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
for (const capa of document.querySelectorAll(".video-capa[data-video]")) {
  capa.addEventListener("click", () => {
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(capa.dataset.video)}?autoplay=1&rel=0`;
    iframe.title = "Como aconteceu o primeiro ritual";
    iframe.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
    iframe.allowFullscreen = true;
    iframe.className = "video-player";
    capa.replaceWith(iframe);
    iframe.focus();
  });
}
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
  }
} catch {}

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
