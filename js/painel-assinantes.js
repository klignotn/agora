// @ts-check
// Painel: as abas das funções de assinantes. "Livros impressos" (papel membros): os pedidos do plano
// anual com livro, com o PDF, o endereço e o rastreio. "Círculos" (papel escada): criar e editar os
// círculos de leitura de cada grau, ver quem está em cada um e tirar alguém, se preciso.
import { authMessage, el, formatDateTime, gradeLabel, openFile, sb, toast } from "./sb.js";

const STATUS = { recebido: "Recebido", em_impressao: "Em impressão", enviado: "Enviado", cancelado: "Cancelado" };
const cep = (c) => String(c ?? "").replace(/^(\d{5})(\d{3})$/, "$1-$2");

export async function renderLivrosAdmin(area) {
  const { data, error } = await sb.rpc("staff_pedidos_livro");
  if (error) throw error;
  const pedidos = data ?? [];
  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Pedidos do livro do grau impresso (plano anual com livro, um por ano). Abra o PDF, mande para a gráfica, marque “em impressão” e, ao postar, cole o rastreio e marque “enviado”: a pessoa recebe um e-mail."),
    pedidos.length ? el("div", { class: "painel-cartoes" }, pedidos.map((p) => {
      const status = el("select", { "aria-label": `Situação do pedido de ${p.nome}` },
        Object.entries(STATUS).map(([k, t]) => el("option", { value: k, selected: k === p.status }, t)));
      const rastreio = el("input", { type: "text", maxlength: "60", value: p.rastreio ?? "", placeholder: "Código de rastreio", "aria-label": "Código de rastreio" });
      const e = p.endereco ?? {};
      return el("article", { class: "bloco pedido-livro" },
        el("h3", {}, `${p.nome ?? "—"} · nº ${String(p.numero ?? 0).padStart(4, "0")}`),
        el("p", { class: "item-det" }, `${gradeLabel(p.grade_level)} · pedido em ${formatDateTime(p.created_at)} · ${STATUS[p.status] ?? p.status}`),
        el("address", { class: "secundario" }, [`${e.logradouro ?? ""}, ${e.numero ?? ""}${e.complemento ? ` · ${e.complemento}` : ""}`,
          `${e.bairro ?? ""} · ${e.cidade ?? ""}/${e.uf ?? ""}`, `CEP ${cep(e.cep)}`].join("\n")),
        el("div", { class: "item-acoes" },
          p.pdf_path && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (ev) => openFile(ev, "livros", p.pdf_path) }, "Abrir o PDF"),
          status, rastreio,
          el("button", { type: "button", class: "btn btn-pequeno", onclick: async (ev) => {
            if (status.value === "enviado" && !rastreio.value.trim()) return toast("Cole o rastreio antes de marcar como enviado.", "erro");
            ev.currentTarget.disabled = true;
            const { error: err } = await sb.rpc("staff_pedido_livro", { p_id: p.id, p_status: status.value, p_rastreio: rastreio.value.trim() || null });
            ev.currentTarget.disabled = false;
            if (err) return toast(authMessage(err), "erro");
            toast(status.value === "enviado" ? "Marcado como enviado. A pessoa recebe um e-mail." : "Pedido atualizado.");
            renderLivrosAdmin(area);
          } }, "Salvar")));
    })) : el("p", { class: "ajuda" }, "Nenhum pedido ainda."));
}

export async function renderCirculosAdmin(area) {
  const { data, error } = await sb.rpc("staff_circulos");
  if (error) throw error;
  const circulos = data ?? [];
  const editor = el("div", {});

  function editar(c) {
    const f = {
      grade: el("select", { id: "ci-grau" }, [1, 2, 3, 4, 5, 6, 7, 8].map((n) => el("option", { value: String(n), selected: n === c.grade_level }, gradeLabel(n)))),
      nome: el("input", { id: "ci-nome", type: "text", maxlength: "80", required: true, value: c.nome ?? "" }),
      leitura: el("input", { id: "ci-leitura", type: "text", maxlength: "200", value: c.leitura ?? "" }),
      descricao: el("textarea", { id: "ci-desc", rows: "3", maxlength: "600" }, c.descricao ?? ""),
      proximo: el("input", { id: "ci-proximo", type: "datetime-local", value: c.proximo_em ? new Date(new Date(c.proximo_em).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "" }),
      call: el("input", { id: "ci-call", type: "url", placeholder: "https://meet.google.com/…", value: c.call_url ?? "" }),
      vagas: el("input", { id: "ci-vagas", type: "number", min: "3", max: "20", value: String(c.vagas ?? 8) }),
      aberto: el("input", { id: "ci-aberto", type: "checkbox", checked: c.aberto ?? true }),
    };
    editor.replaceChildren(el("form", { class: "formulario bloco", onsubmit: async (e) => {
      e.preventDefault();
      const row = {
        grade_level: Number(f.grade.value), nome: f.nome.value.trim(), leitura: f.leitura.value.trim() || null, descricao: f.descricao.value.trim() || null,
        proximo_em: f.proximo.value ? new Date(f.proximo.value).toISOString() : null, call_url: f.call.value.trim() || null,
        vagas: Number(f.vagas.value), aberto: f.aberto.checked,
      };
      if (!row.nome) return toast("Dê um nome ao círculo.", "erro");
      if (row.call_url && !row.call_url.startsWith("https://")) return toast("O link da sala precisa começar com https://", "erro");
      const q = c.id ? sb.from("circulos").update(row).eq("id", c.id) : sb.from("circulos").insert(row);
      const { error: err } = await q;
      if (err) return toast(authMessage(err), "erro");
      toast("Círculo salvo.");
      renderCirculosAdmin(area);
    } },
      el("h3", {}, c.id ? `Editar: ${c.nome}` : "Novo círculo"),
      el("div", { class: "linha-campos" },
        el("div", {}, el("label", { for: "ci-grau" }, "Grau"), f.grade),
        el("div", {}, el("label", { for: "ci-vagas" }, "Vagas (3 a 20)"), f.vagas)),
      el("div", {}, el("label", { for: "ci-nome" }, "Nome"), f.nome),
      el("div", {}, el("label", { for: "ci-leitura" }, "O que o círculo lê agora"), f.leitura),
      el("div", {}, el("label", { for: "ci-desc" }, "Descrição"), f.descricao),
      el("div", { class: "linha-campos" },
        el("div", {}, el("label", { for: "ci-proximo" }, "Próximo encontro"), f.proximo),
        el("div", {}, el("label", { for: "ci-call" }, "Link da sala (só os participantes veem)"), f.call)),
      el("label", { class: "check" }, f.aberto, el("span", {}, "Aberto para novas entradas")),
      el("p", { class: "ajuda" }, "As duas últimas vagas ficam para quem assina o plano anual. Um dia antes do encontro, cada participante recebe um lembrete."),
      el("button", { type: "submit", class: "btn" }, "Salvar círculo")));
    editor.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Círculos de leitura: grupos pequenos do mesmo grau, para assinantes, com um encontro por mês por vídeo."),
    el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => editar({}) }, "Novo círculo"),
    circulos.length ? el("div", { class: "painel-cartoes" }, circulos.map((c) => el("article", { class: "bloco" },
      el("h3", {}, `${c.nome} · ${gradeLabel(c.grade_level)}${c.aberto ? "" : " · fechado"}`),
      el("p", { class: "item-det" }, [c.proximo_em && `Próximo: ${formatDateTime(c.proximo_em)}`, `${c.pessoas.length} de ${c.vagas}`].filter(Boolean).join(" · ")),
      c.leitura && el("p", { class: "secundario" }, c.leitura),
      c.pessoas.length > 0 && el("ul", { class: "lista-simples" }, c.pessoas.map((p) => el("li", {}, p.nome ?? "—", " ",
        el("button", { type: "button", class: "link", onclick: async () => {
          const { error: err } = await sb.from("circulo_membros").delete().eq("circulo_id", c.id).eq("profile_id", p.id);
          if (err) return toast(authMessage(err), "erro");
          toast("Retirado do círculo.");
          renderCirculosAdmin(area);
        } }, "tirar")))),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => editar(c) }, "Editar"))))
      : el("p", { class: "ajuda" }, "Nenhum círculo criado."),
    editor);
}
