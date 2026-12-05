// @ts-check
// Painel: aba "Mural" (papel acolhimento). As denúncias abertas de publicações e comentários, com o
// texto, a foto e o motivo. A equipe apaga o que fere a convivência ou mantém, e a denúncia sai da fila.
import { authMessage, el, formatDateTime, sb, signedUrl, toast } from "./sb.js";

export async function renderMuralAdmin(area) {
  const { data, error } = await sb.rpc("mural_denuncias_abertas");
  if (error) throw error;
  const denuncias = data ?? [];

  const resolver = async (d, apagar, botao) => {
    if (apagar && !confirm(d.comentario ? "Apagar este comentário do mural?" : "Apagar esta publicação do mural?")) return;
    botao.disabled = true;
    if (apagar && !d.apagado) {
      const r = d.comentario
        ? await sb.rpc("mural_apagar_comentario", { p_id: d.comentario })
        : await sb.rpc("mural_apagar", { p_post: d.post });
      if (r.error) { botao.disabled = false; return toast(authMessage(r.error), "erro"); }
    }
    const { error: err } = await sb.rpc("mural_denuncia_resolver", { p_id: d.id });
    if (err) { botao.disabled = false; return toast(authMessage(err), "erro"); }
    toast(apagar ? "Apagado. A denúncia saiu da fila." : "Mantido. A denúncia saiu da fila.");
    renderMuralAdmin(area);
  };

  area.replaceChildren(
    el("p", { class: "secundario prosa intro-aba" }, "Denúncias de publicações e comentários do mural. Leia o motivo e o conteúdo: apague o que fere a convivência ou mantenha. Quem denunciou não é avisado da decisão, e quem publicou não sabe quem denunciou."),
    denuncias.length ? el("div", { class: "painel-cartoes" }, denuncias.map((d) => {
      const foto = d.imagem_path && el("img", { alt: "Foto da publicação denunciada", loading: "lazy", style: "max-width:220px;border-radius:6px" });
      if (foto) signedUrl("mural", d.imagem_path).then((u) => { foto.src = u; }).catch(() => foto.remove());
      const apagar = el("button", { type: "button", class: "btn btn-pequeno", onclick: (e) => resolver(d, true, e.currentTarget) },
        d.apagado ? "Já apagado: tirar da fila" : d.comentario ? "Apagar o comentário" : "Apagar a publicação");
      const manter = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: (e) => resolver(d, false, e.currentTarget) }, "Manter");
      return el("article", { class: "bloco" },
        el("h3", {}, `${d.comentario ? "Comentário" : "Publicação"} de ${d.autor ?? "—"}`),
        el("p", { class: "item-det" }, `Denunciado por ${d.quem ?? "—"} em ${formatDateTime(d.criado_em)}`),
        d.motivo && el("p", {}, el("strong", {}, "Motivo: "), d.motivo),
        d.texto && el("blockquote", { class: "secundario" }, d.texto),
        foto,
        el("div", { class: "item-acoes" },
          d.post_de && !d.apagado && el("a", { class: "link", href: `conversa.html#post-${d.post_de}`, target: "_blank", rel: "noopener" }, "Ver no mural"),
          apagar, manter));
    })) : el("p", { class: "ajuda" }, "Nenhuma denúncia aberta."));
}
