// @ts-check
// "Seu plano": o nível da conta e o que ele inclui (tutorias VIP, rodas do Círculo, devolutivas,
// cursos e presentes), com os links para trocar de plano e cancelar (no perfil).
import { authMessage, el, formatDate, formatDateTime, requireSession, sb, toast } from "./sb.js";

const area = /** @type {HTMLElement} */ (document.getElementById("beneficios"));
const ano = document.getElementById("ano");
if (ano) ano.textContent = String(new Date().getFullYear());

const NOME = { aberto: "Conta gratuita", assinante: "Assinatura", circulo: "Círculo", vip: "Tutoria Individual VIP" };
const bloco = (titulo, ...filhos) => el("section", { class: "bloco-beneficio" }, el("h2", {}, titulo), ...filhos);

async function carregar() {
  const [nivelR, tutR, rodasR, devR, cursosR] = await Promise.all([
    sb.rpc("meu_nivel"), sb.rpc("minhas_tutorias"), sb.rpc("rodas_do_circulo"), sb.rpc("minhas_devolutivas"), sb.rpc("meus_cursos"),
  ]);
  for (const r of [nivelR, tutR, rodasR, devR, cursosR]) if (r.error) throw r.error;
  const n = nivelR.data, tut = tutR.data, rodas = rodasR.data ?? [], devs = devR.data ?? [], cursos = cursosR.data ?? [];
  const premium = n.nivel === "circulo" || n.nivel === "vip";
  const partes = [
    bloco(NOME[n.nivel] ?? n.nivel,
      el("p", {}, n.nivel === "aberto" ? "Os graus 0 e I, o ofício diário e as ferramentas abertas."
        : n.presente ? `Assinatura de presente, até ${formatDate(n.paid_until)}.`
        : n.paid_until ? `Pago até ${formatDate(n.paid_until)}.` : ""),
      n.mecenas ? el("p", {}, "Você é Mecenas: a diferença do seu plano paga bolsas de quem não pode pagar.") : null,
      n.cancelamento_pedido_em ? el("p", { class: "secundario" }, "Cancelamento pedido: o acesso continua até o fim do período pago.") : null,
      n.desconto_cursos ? el("p", {}, `Desconto nos cursos: ${n.desconto_cursos}%.`) : null,
      el("p", {},
        n.nivel === "aberto" ? el("a", { class: "btn", href: "assinar.html" }, "Ver os planos")
          : el("a", { class: "btn btn-linha btn-pequeno", href: "assinar.html?trocar=1" }, "Trocar de plano"),
        " ", n.nivel !== "aberto" ? el("a", { class: "link", href: "perfil.html#conta" }, "Pausar ou cancelar") : null)),
  ];
  if (tut.vip || (tut.proximas ?? []).length) {
    partes.push(bloco("Tutoria individual",
      el("p", { class: "secundario" }, "Quatro encontros de 1 hora por mês, um por semana, com alguém da equipe. A equipe marca os horários e avisa por e-mail."),
      (tut.proximas ?? []).length
        ? el("ul", { class: "lista-simples" }, tut.proximas.map((t) => el("li", {},
          el("strong", {}, formatDateTime(t.inicio)), t.tutor ? ` com ${t.tutor}` : "",
          t.link ? el("span", {}, " · ", el("a", { href: t.link, target: "_blank", rel: "noopener" }, "Entrar na sala")) : "",
          t.pedido_remarcar ? el("span", { class: "secundario" }, " · pedido de remarcar enviado")
            : el("button", { type: "button", class: "link", onclick: async () => {
              const quando = prompt("Quando fica melhor para você? (dias e horários)");
              if (!quando) return;
              const { error } = await sb.rpc("pedir_remarcar_tutoria", { p_id: t.id, p_texto: quando });
              if (error) return toast(authMessage(error), "erro");
              toast("Pedido enviado à equipe.");
              await carregar();
            } }, " · pedir para remarcar"))))
        : el("p", {}, "Nenhuma tutoria marcada ainda. A equipe entra em contato para combinar o horário fixo da semana."),
      el("p", { class: "secundario" }, `Realizadas neste mês: ${tut.realizadas_mes ?? 0}.`)));
  }
  if (premium) {
    partes.push(bloco("Roda do Círculo",
      rodas.length ? el("ul", { class: "lista-simples" }, rodas.map((r) => el("li", {}, el("strong", {}, formatDateTime(r.inicio)), ` · ${r.tema}`,
        r.link ? el("span", {}, " · ", el("a", { href: r.link, target: "_blank", rel: "noopener" }, "Entrar")) : "")))
        : el("p", {}, "A próxima roda ainda não foi marcada.")));
    partes.push(bloco("Devolutiva da monografia",
      devs.length ? devs.map((d) => el("article", {}, el("h3", {}, d.titulo || `Grau ${d.grau}`), d.texto.split(/\n{2,}/).map((p) => el("p", {}, p))))
        : el("p", {}, "Quando você enviar a monografia do grau, a equipe escreve uma devolutiva e ela aparece aqui.")));
    partes.push(bloco("Curso do trimestre",
      el("p", {}, n.credito_curso ? "Você tem um curso da vitrine para escolher neste trimestre." : "O curso deste trimestre já foi escolhido."),
      el("a", { class: "btn btn-linha btn-pequeno", href: "cursos.html" }, "Ver a vitrine")));
  }
  partes.push(bloco("Seus cursos",
    cursos.length ? el("ul", { class: "lista-simples" }, cursos.map((c) => el("li", {}, el("a", { href: `curso.html?c=${encodeURIComponent(c.slug)}` }, c.titulo))))
      : el("p", {}, "Nenhum curso ainda. ", el("a", { href: "cursos.html" }, "Ver a vitrine"))));
  if (n.criador) partes.push(bloco("Criação", el("a", { class: "btn btn-linha btn-pequeno", href: "criador.html" }, "Abrir o espaço de criação")));
  partes.push(bloco("Presentes", el("p", {}, el("a", { href: "presente.html" }, "Dar a Ágora de presente ou resgatar um código"))));
  area.replaceChildren(...partes);
}

try {
  await requireSession();
  await carregar();
} catch (err) {
  area.replaceChildren(el("p", { class: "erro" }, authMessage(err)));
}
