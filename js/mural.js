// Mural: publicações dos membros, como um feed. Texto (até 2200 caracteres), uma foto e, se quiser,
// algo do portal anexado (uma lâmina do tarô, uma insígnia...). Curtir (também com dois toques na foto),
// comentar, compartilhar na conversa, apagar o que é seu e denunciar. Público: todos os membros ou só
// os companheiros. A foto é reduzida no navegador (no máximo 1600 px, sem os dados de localização) e vai
// para o bucket privado "mural"; quem pode ver a publicação recebe um link temporário.
import { authMessage, avatar, el, gradeLabel, icon, sb, signedUrl, toast } from "./sb.js";
import { abrirCartaoPessoa, coracao, dialogoCompartilhar, pessoaHref, quando } from "./social.js";

const ICONE_ANEXO = { oficio: "sol", insignia: "oitava", leitura: "ler", caderno: "texto", magia: "oitava", tarot: "oitava", post: "abrir" };

function cartaoAnexo(a) {
  const href = /^[a-z-]+\.html([?#][\w=#:.-]*)?$/.test(a.href ?? "") ? a.href : null;
  return el(href ? "a" : "div", { class: `msg-anexo anexo-${a.tipo}`, ...(href ? { href } : {}) },
    a.tipo === "tarot" && Number.isInteger(Number(a.ref))
      ? el("img", { class: "anexo-lamina", src: `img/tarot/${String(a.ref).padStart(2, "0")}-p.jpg`, alt: "", loading: "lazy" })
      : icon(ICONE_ANEXO[a.tipo] ?? "abrir", "20"),
    el("span", {}, el("strong", {}, a.titulo), a.detalhe && el("span", { class: "ajuda" }, a.detalhe)));
}

/** Reduz a imagem para no máximo 1600 px no lado maior e devolve um JPEG (sem EXIF, logo sem GPS). */
async function prepararImagem(file) {
  const bmp = await createImageBitmap(file).catch(() => null);
  if (!bmp) throw new Error("Não foi possível ler esta imagem. Use JPG, PNG ou WebP.");
  const escala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * escala);
  c.height = Math.round(bmp.height * escala);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("Não foi possível preparar a imagem.");
  if (blob.size > 5 * 1024 * 1024) throw new Error("A imagem ficou grande demais (mais de 5 MB).");
  return blob;
}

/**
 * Monta o mural. opcoes: { me, autor (só as publicações de uma pessoa), compor (mostra o campo de
 * publicar), anexoInicial ({tipo, ref, titulo}), destaque (id de uma publicação para abrir no topo) }.
 */
export function montarMural(opcoes) {
  const { me, autor = null, compor = true } = opcoes;
  let filtro = "todos", ultimo = null, acabou = false;
  const lista = el("ol", { class: "mural-lista", "aria-live": "polite" });
  const mais = el("button", { type: "button", class: "btn btn-linha btn-pequeno mural-mais", hidden: true, onclick: () => carregar() }, "Ver mais");
  const raiz = el("div", { class: "mural" });

  // ---------- Publicar ----------

  function compositor() {
    let anexo = opcoes.anexoInicial ?? null, arquivo = null;
    const texto = el("textarea", { rows: "3", maxlength: "2200", placeholder: "Partilhe uma leitura, uma prática, uma imagem…", "aria-label": "Texto da publicação" });
    const conta = el("span", { class: "ajuda" });
    const previa = el("div", { class: "mural-previa", hidden: true });
    const chip = el("div", { class: "conversa-chip", hidden: true });
    const publico = el("select", { "aria-label": "Quem vê" },
      el("option", { value: "todos" }, "Todos os membros"), el("option", { value: "companheiros" }, "Só companheiros"));
    const entrada = el("input", { type: "file", accept: "image/jpeg,image/png,image/webp", hidden: true });
    const publicar = el("button", { type: "submit", class: "btn btn-pequeno" }, "Publicar");
    const desenharChip = () => {
      chip.hidden = !anexo;
      chip.replaceChildren(...(anexo ? [icon(ICONE_ANEXO[anexo.tipo] ?? "abrir", "16"), el("span", {}, anexo.titulo),
        el("button", { type: "button", class: "link", "aria-label": "Tirar o anexo", onclick: () => { anexo = null; desenharChip(); } }, "×")] : []));
    };
    const desenharPrevia = () => {
      previa.hidden = !arquivo;
      if (!arquivo) return previa.replaceChildren();
      const url = URL.createObjectURL(arquivo);
      previa.replaceChildren(el("img", { src: url, alt: "Prévia da imagem", onload: () => URL.revokeObjectURL(url) }),
        el("button", { type: "button", class: "link", onclick: () => { arquivo = null; entrada.value = ""; desenharPrevia(); } }, "Tirar a imagem"));
    };
    entrada.addEventListener("change", async () => {
      const f = entrada.files?.[0];
      if (!f) return;
      try { arquivo = await prepararImagem(f); desenharPrevia(); } catch (err) { toast(err.message, "erro"); entrada.value = ""; }
    });
    texto.addEventListener("input", () => { conta.textContent = texto.value.length > 1800 ? `${texto.value.length} de 2200` : ""; });
    const form = el("form", { class: "mural-compor", onsubmit: async (e) => {
      e.preventDefault();
      if (!texto.value.trim() && !arquivo && !anexo) return texto.focus();
      publicar.disabled = true;
      try {
        let caminho = null;
        if (arquivo) {
          caminho = `${me.id}/${crypto.randomUUID()}.jpg`;
          const { error } = await sb.storage.from("mural").upload(caminho, arquivo, { contentType: "image/jpeg" });
          if (error) throw error;
        }
        const { error } = await sb.rpc("mural_publicar", { p_corpo: texto.value, p_imagem_path: caminho,
          p_anexo: anexo ? { tipo: anexo.tipo, ref: String(anexo.ref) } : null, p_publico: publico.value });
        if (error) {
          if (caminho) sb.storage.from("mural").remove([caminho]);
          throw error;
        }
        texto.value = ""; arquivo = null; anexo = null; entrada.value = "";
        desenharPrevia(); desenharChip(); conta.textContent = "";
        if (location.search.includes("publicar=")) history.replaceState(null, "", location.pathname + location.hash);
        toast("Publicado no mural.");
        await recomecar();
      } catch (err) {
        toast(authMessage(err), "erro");
      } finally {
        publicar.disabled = false;
      }
    } },
      el("div", { class: "mural-compor-topo" }, avatar(me, "m"), texto),
      chip, previa,
      el("div", { class: "mural-compor-acoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => entrada.click() }, icon("arquivo", "16"), "Imagem"),
        publico, conta, publicar),
      entrada);
    desenharChip();
    return form;
  }

  // ---------- Uma publicação ----------

  function comentarioLinha(c, post, li) {
    return el("li", { class: "mural-comentario" },
      el("button", { type: "button", class: "link mural-autor-nome", onclick: (e) => abrirCartaoPessoa(c.autor.id, e.currentTarget) }, c.autor.nome),
      " ", el("span", {}, c.corpo),
      c.pode_apagar && el("button", { type: "button", class: "link mural-apagar-com", onclick: async () => {
        if (!confirm("Apagar este comentário?")) return;
        const { error } = await sb.rpc("mural_apagar_comentario", { p_id: c.id });
        if (error) return toast(authMessage(error), "erro");
        post.comentarios = Math.max(0, post.comentarios - 1);
        abrirComentarios(post, li, true);
      } }, "Apagar"));
  }

  async function abrirComentarios(post, li, forcar = false) {
    const box = li.querySelector(".mural-comentarios");
    if (!forcar && box.dataset.todos) return;
    const { data, error } = await sb.rpc("mural_comentarios_de", { p_post: post.id });
    if (error) return toast(authMessage(error), "erro");
    box.dataset.todos = "1";
    box.replaceChildren(...(data ?? []).map((c) => comentarioLinha(c, post, li)));
    li.querySelector(".mural-ver-com")?.remove();
  }

  function cartaoPost(post) {
    const li = el("li", { class: "mural-post", id: `post-${post.id}` });
    const n = el("span", { class: "mural-n" });
    const bCurtir = el("button", { type: "button", class: "mural-acao", "aria-pressed": String(post.curti) });
    const desenharCurtir = () => {
      bCurtir.setAttribute("aria-pressed", String(post.curti));
      bCurtir.setAttribute("aria-label", post.curti ? "Desfazer curtida" : "Curtir");
      bCurtir.replaceChildren(coracao(post.curti), el("span", {}, post.curtidas || ""));
    };
    const curtir = async (valor = !post.curti) => {
      if (valor === post.curti) return;
      post.curti = valor; post.curtidas += valor ? 1 : -1; desenharCurtir();
      const { data, error } = await sb.rpc("mural_curtir", { p_post: post.id, p_curtir: valor });
      if (error) { post.curti = !valor; post.curtidas += valor ? -1 : 1; desenharCurtir(); return toast(authMessage(error), "erro"); }
      post.curtidas = Number(data?.curtidas ?? post.curtidas); desenharCurtir();
    };
    bCurtir.addEventListener("click", () => curtir());
    desenharCurtir();

    const campo = el("input", { type: "text", maxlength: "1000", placeholder: "Comente…", "aria-label": "Comentário" });
    const formCom = el("form", { class: "mural-comentar", onsubmit: async (e) => {
      e.preventDefault();
      const corpo = campo.value.trim();
      if (!corpo) return;
      campo.disabled = true;
      const { error } = await sb.rpc("mural_comentar", { p_post: post.id, p_corpo: corpo });
      campo.disabled = false;
      if (error) return toast(authMessage(error), "erro");
      campo.value = "";
      post.comentarios += 1;
      nCom.textContent = post.comentarios;
      await abrirComentarios(post, li, true);
      campo.focus();
    } }, campo, el("button", { type: "submit", class: "link link-ouro" }, "Enviar"));

    const nCom = el("span", {}, post.comentarios || "");
    const bComentar = el("button", { type: "button", class: "mural-acao", "aria-label": "Comentar", onclick: () => { campo.focus(); if (post.comentarios > 2) abrirComentarios(post, li); } },
      icon("conversar", "20"), nCom);
    const bCompartilhar = el("button", { type: "button", class: "mural-acao", "aria-label": "Compartilhar", disabled: post.publico !== "todos" && !post.minha,
      title: post.publico !== "todos" && !post.minha ? "Publicação só para companheiros" : "Enviar na conversa",
      onclick: () => dialogoCompartilhar({ tipo: "post", ref: post.id, titulo: `Publicação de ${post.autor.nome}` }, { me }) },
      icon("seta-fora", "20"), el("span", {}, post.compartilhamentos || ""));

    const menu = el("details", { class: "mural-menu" },
      el("summary", { "aria-label": "Mais opções" }, "⋯"),
      el("div", { class: "mural-menu-itens" },
        el("button", { type: "button", class: "link", onclick: async () => {
          const url = `${location.origin}/conversa.html#post-${post.id}`;
          try { await navigator.clipboard.writeText(url); toast("Link copiado. Só membros conseguem abrir."); } catch { prompt("Copie o link:", url); }
          menu.open = false;
        } }, "Copiar link"),
        post.pode_apagar && el("button", { type: "button", class: "link", onclick: async () => {
          menu.open = false;
          if (!confirm("Apagar esta publicação?")) return;
          const { error } = await sb.rpc("mural_apagar", { p_post: post.id });
          if (error) return toast(authMessage(error), "erro");
          // A foto sai do armazenamento junto (a pasta é de quem publicou).
          if (post.minha && post.imagem_path) sb.storage.from("mural").remove([post.imagem_path]).catch(() => {});
          li.remove();
          toast("Publicação apagada.");
        } }, "Apagar"),
        !post.minha && el("button", { type: "button", class: "link", onclick: async () => {
          menu.open = false;
          const motivo = prompt("O que há de errado com esta publicação? A equipe vai olhar.");
          if (motivo === null) return;
          const { error } = await sb.rpc("mural_denunciar", { p_post: post.id, p_motivo: motivo });
          if (error) return toast(authMessage(error), "erro");
          toast("Obrigado. A equipe foi avisada.");
        } }, "Denunciar")));

    const fig = post.imagem_path && el("figure", { class: "mural-foto" });
    if (fig) {
      const im = el("img", { alt: post.corpo ? "" : `Imagem publicada por ${post.autor.nome}`, loading: "lazy" });
      signedUrl("mural", post.imagem_path).then((u) => { im.src = u; }).catch(() => fig.classList.add("falhou"));
      fig.append(im);
      // Dois toques na foto curtem, como nos aplicativos de fotos.
      fig.addEventListener("dblclick", () => {
        curtir(true);
        const brilho = el("span", { class: "mural-brilho", "aria-hidden": "true" }, coracao(true));
        fig.append(brilho);
        setTimeout(() => brilho.remove(), 900);
      });
    }
    const autorBotao = el("button", { type: "button", class: "mural-autor", onclick: (e) => abrirCartaoPessoa(post.autor.id, e.currentTarget) },
      avatar(post.autor, "s"),
      el("span", {}, el("strong", {}, post.autor.nome), el("span", { class: "ajuda" }, ` · ${gradeLabel(post.autor.grau)}`)));
    li.append(...[
      el("header", { class: "mural-post-topo" }, autorBotao,
        el("span", { class: "ajuda mural-quando" },
          post.publico === "companheiros" && el("span", { title: "Só companheiros" }, icon("pessoa", "16")),
          el("a", { href: `#post-${post.id}`, class: "link" }, el("time", { datetime: post.criado_em }, quando(post.criado_em)))),
        menu),
      fig,
      post.corpo && el("p", { class: "mural-texto" }, post.corpo),
      post.anexo && cartaoAnexo(post.anexo),
      el("div", { class: "mural-acoes" }, bCurtir, bComentar, bCompartilhar, n),
      post.comentarios > 2 && el("button", { type: "button", class: "link mural-ver-com", onclick: () => abrirComentarios(post, li) },
        `Ver os ${post.comentarios} comentários`),
      el("ul", { class: "mural-comentarios" }, (post.ultimos ?? []).map((c) => comentarioLinha({ ...c, pode_apagar: false }, post, li))),
      formCom].filter((x) => x != null && x !== false && x !== ""));
    return li;
  }

  // ---------- Carregar ----------

  async function carregar() {
    if (acabou) return;
    mais.disabled = true;
    const { data, error } = await sb.rpc("mural_feed", { p_filtro: filtro, p_antes: ultimo, p_autor: autor });
    mais.disabled = false;
    if (error) return lista.append(el("li", { class: "erro" }, authMessage(error)));
    const posts = (data ?? []).filter((p) => !lista.querySelector(`#post-${CSS.escape(p.id)}`));
    if (!ultimo && !posts.length) {
      lista.replaceChildren(el("li", { class: "mural-vazio secundario" }, autor ? "Nenhuma publicação ainda."
        : filtro === "companheiros" ? "Os seus companheiros ainda não publicaram. Adicione pessoas pela conversa ou pelo perfil delas."
          : "O mural ainda está vazio. Que tal a primeira publicação?"));
    }
    lista.append(...posts.map(cartaoPost));
    ultimo = data?.at(-1)?.criado_em ?? ultimo;
    acabou = (data?.length ?? 0) < 20;
    mais.hidden = acabou;
  }

  async function recomecar() {
    ultimo = null; acabou = false;
    lista.replaceChildren();
    await carregar();
  }

  async function destacar(id) {
    const { data } = await sb.rpc("mural_post", { p_post: id });
    if (!data) return toast("Esta publicação não está mais disponível.", "erro");
    lista.querySelector(`#post-${CSS.escape(id)}`)?.remove();
    const li = cartaoPost(data);
    li.classList.add("destaque");
    lista.prepend(li);
    li.scrollIntoView({ block: "start" });
    abrirComentarios(data, li);
  }

  const filtros = !autor && el("div", { class: "abas mural-filtros", role: "group", "aria-label": "Mostrar" },
    [["todos", "Todos"], ["companheiros", "Companheiros"]].map(([id, t]) =>
      el("button", { type: "button", "aria-pressed": String(filtro === id), onclick: (e) => {
        filtro = id;
        for (const b of e.currentTarget.parentElement.children) b.setAttribute("aria-pressed", String(b === e.currentTarget));
        recomecar();
      } }, t)));
  raiz.append(...[compor && compositor(), filtros, lista, mais].filter(Boolean));
  const pronto = carregar().then(() => opcoes.destaque && destacar(opcoes.destaque));
  return { raiz, destacar: async (id) => { await pronto; return destacar(id); }, recomecar };
}

export { cartaoAnexo };
export const linkPessoa = (p) => el("a", { href: pessoaHref(p.id), class: "link" }, p.nome);
