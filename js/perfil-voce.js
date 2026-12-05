// Perfil, vista "Você": o cartão de membro (a foto e o cartão para baixar), o resumo do próximo
// grau, as conquistas do tarô e os convites (padrinho, afilhados e código).
import { authMessage, avatar, el, formatDate, gradeLabel, icon, praticaLiberada, sb, signedUrl, toast } from "./sb.js";
import { GRAUS, selo } from "./ui.js";
import { PLANETAS } from "./horas.js";
import { CONQUISTAS_TARO } from "./social.js";
import { badges, fact, feedback, grade, invites, me, redesenhar, refresh, rel, reqs, section, uid } from "./perfil-comum.js";

// ---------- Cartão de membro ----------

export function renderCard() {
  const initials = (me.nickname || me.name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const foto = el("button", { type: "button", class: "foto", "aria-label": "Trocar foto", onclick: () => document.getElementById("arquivo-foto").click() },
    initials, el("span", { class: "trocar" }, "Trocar foto"));
  if (me.avatar_path) {
    signedUrl("avatars", me.avatar_path)
      .then((url) => foto.replaceChildren(el("img", { src: url, alt: "" }), el("span", { class: "trocar" }, "Trocar foto")))
      .catch(() => {});
  }
  const g = grade(me.grade_level);
  const planeta = GRAUS[me.grade_level].planeta;
  const numero = String(me.member_number ?? 0).padStart(4, "0");

  const cartao = el("div", { class: "cartao-desenho", id: "cartao-desenho" },
    el("div", { class: "cartao-cabeca" },
      el("span", { class: "cartao-escola" }, "Ágora · escola livre"),
      el("span", { class: "cartao-numero numero" }, `Nº ${numero}`)),
    el("div", { class: "cartao-miolo" },
      selo(me.grade_level, 112),
      el("div", {},
        el("p", { class: "cartao-nome serif" }, me.name || "Sem nome"),
        el("p", { class: "cartao-grau" }, me.grade_level === 8 ? g.name : `${gradeLabel(me.grade_level)} · ${g.name}${me.grade_level ? ` · ${planeta}` : ""}`),
        me.subgrade && me.grade_level >= 1 && me.grade_level <= 7 && el("p", { class: "cartao-sub" }, `Subgrau ${me.grade_level}.${me.subgrade}`),
        me.nascimento_dia && me.nascimento_hora && el("p", { class: "cartao-sub" }, `Céu de nascimento: dia ${PLANETAS[me.nascimento_dia]?.artigo ?? "de"} ${PLANETAS[me.nascimento_dia]?.nome ?? ""}, hora ${PLANETAS[me.nascimento_hora]?.artigo ?? "de"} ${PLANETAS[me.nascimento_hora]?.nome ?? ""}`))),
    el("dl", { class: "cartao-rodape" },
      el("div", {}, el("dt", {}, "Membro desde"), el("dd", {}, formatDate(me.created_at))),
      el("div", {}, el("dt", {}, "No grau desde"), el("dd", {}, formatDate(me.grade_since))),
      el("div", { class: "cartao-sigilo" }, el("dt", {}, "Sigilo"), el("dd", {}, sigiloDesde()
        ? `Sigilo ativo desde ${formatDate(sigiloDesde())}` : praticaLiberada(me) ? "Sigilo ativo" : "Sigilo desativado")),
      me.founder && el("div", {}, el("dt", {}, "Título"), el("dd", {}, "Fundador do Primeiro Selo")),
      me.subscription?.status === "ativo" && el("div", { class: "cartao-assinante" }, el("dt", {}, "Assinatura"), el("dd", { class: "selo-assinante" }, "✦ Assinante")),
      badges.some((b) => b.code === "tres_luas") && el("div", { class: "cartao-insignia" }, el("dt", {}, "Insígnia"), el("dd", {}, "✶ Três luas"))));

  return el("div", { class: "cartao-area" },
    cartao,
    el("div", { class: "cartao-lado" },
      foto,
      el("div", { class: "cartao-botoes" },
        el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: baixarCartao }, icon("arquivo", "16"), "Baixar cartão (PNG)")),
      me.nickname && el("p", { class: "apelido" }, `Prefere ser chamado(a) de ${me.nickname}`)),
    el("dl", { class: "fatos" },
      fact("Luas no grau", String(me.moons_in_grade ?? 0)),
      fact("Padrinho/madrinha", rel?.padrinho ? (rel.padrinho.nickname || rel.padrinho.name) : "—"),
      fact("Irmão de selo", rel?.dupla?.membros?.length ? rel.dupla.membros.map((x) => x.nickname || x.name).join(" e ") : "—"),
      fact("Núcleo", me.nucleus || "—"),
      g.office && fact("Ofício do grau", g.office),
      me.is_staff && fact("Equipe", me.staff_area || "sim")));
}

/** Data do rito de entrada no Grau I (primeira subida para o grau 1), se houver. */
function sigiloDesde() {
  if (me.grade_level < 1) return null;
  return [...(me.history ?? [])].filter((h) => h.to >= 1).sort((a, b) => a.at.localeCompare(b.at))[0]?.at ?? null;
}

/** Desenha o cartão num canvas (1200 × 720) e baixa como PNG. */
async function baixarCartao(e) {
  const botao = e.currentTarget;
  botao.disabled = true;
  try {
    await document.fonts?.ready;
    const W = 1200, H = 720;
    const c = el("canvas", { width: W, height: H });
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#141626"; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "#C9A45A"; ctx.lineWidth = 2; ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.lineWidth = 1; ctx.globalAlpha = .5; ctx.strokeRect(40, 40, W - 80, H - 80); ctx.globalAlpha = 1;
    // selo: o SVG do <agora-selo>, com o símbolo do planeta embutido
    const img = await seloImagem(me.grade_level);
    if (img) ctx.drawImage(img, 92, 200, 300, 300);
    const serif = "'Cormorant Garamond', Garamond, serif";
    const sans = "Inter, system-ui, sans-serif";
    ctx.fillStyle = "rgba(237,231,217,.7)"; ctx.font = `500 22px ${sans}`;
    ctx.fillText("ÁGORA · ESCOLA LIVRE", 92, 120);
    ctx.textAlign = "right"; ctx.fillText(`Nº ${String(me.member_number ?? 0).padStart(4, "0")}`, W - 92, 120); ctx.textAlign = "left";
    ctx.fillStyle = "#EDE7D9"; ctx.font = `500 64px ${serif}`;
    quebrar(ctx, me.name || "Membro da Ágora", 440, 300, W - 440 - 92, 70);
    const g = grade(me.grade_level);
    ctx.fillStyle = "#C9A45A"; ctx.font = `500 34px ${serif}`;
    ctx.fillText(me.grade_level === 8 ? g.name : `${gradeLabel(me.grade_level)} · ${g.name}${me.grade_level ? ` · ${GRAUS[me.grade_level].planeta}` : ""}`, 440, 440);
    ctx.fillStyle = "rgba(237,231,217,.7)"; ctx.font = `500 20px ${sans}`;
    ctx.fillText("MEMBRO DESDE", 92, 600); ctx.fillText("NO GRAU DESDE", 440, 600);
    ctx.fillStyle = "#EDE7D9"; ctx.font = `500 34px ${serif}`;
    ctx.fillText(formatDate(me.created_at), 92, 642); ctx.fillText(formatDate(me.grade_since), 440, 642);
    const blob = await new Promise((r) => c.toBlob(r, "image/png"));
    const url = URL.createObjectURL(blob);
    const a = el("a", { href: url, download: `cartao-agora-${String(me.member_number ?? "").padStart(4, "0")}.png`, hidden: true });
    document.body.append(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    toast("Cartão baixado.");
  } catch {
    toast("Não foi possível gerar o cartão agora.", "erro");
  } finally {
    botao.disabled = false;
  }
}

function quebrar(ctx, texto, x, y, largura, linha) {
  const palavras = texto.split(/\s+/);
  let atual = "";
  for (const p of palavras) {
    const teste = atual ? `${atual} ${p}` : p;
    if (ctx.measureText(teste).width > largura && atual) { ctx.fillText(atual, x, y); y += linha; atual = p; } else atual = teste;
  }
  ctx.fillText(atual, x, y);
}

/** Imagem do selo: o SVG da página com o símbolo do planeta copiado do sprite. */
async function seloImagem(nivel) {
  const vivo = document.querySelector(`agora-selo[nivel="${nivel}"] svg`);
  if (!vivo) return null;
  const svg = vivo.cloneNode(true);
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("width", "600"); svg.setAttribute("height", "600");
  const use = svg.querySelector("use");
  if (use) {
    const sprite = new DOMParser().parseFromString(await (await fetch("icons.svg")).text(), "image/svg+xml");
    const sym = sprite.getElementById(use.getAttribute("href").split("#")[1]);
    if (sym) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      for (const k of ["x", "y", "width", "height", "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]) g.setAttribute(k, use.getAttribute(k));
      g.setAttribute("viewBox", sym.getAttribute("viewBox") ?? "0 0 24 24");
      g.innerHTML = sym.innerHTML;
      use.replaceWith(g);
    }
  }
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: "image/svg+xml" }));
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  return img;
}

document.getElementById("arquivo-foto").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return alert("Use uma foto em JPG, PNG ou WebP.");
  try {
    const blob = await squareJpeg(file, 512);
    const path = `${uid}/avatar-${Date.now()}.jpg`;
    const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg" });
    if (up.error) throw up.error;
    const old = me.avatar_path;
    const { error } = await sb.from("profiles").update({ avatar_path: path }).eq("id", uid);
    if (error) throw error;
    if (old) sb.storage.from("avatars").remove([old]);
    me.avatar_path = path;
    redesenhar();
    toast("Foto atualizada.");
  } catch (err) {
    alert(`Não foi possível trocar a foto: ${authMessage(err)}`);
  }
});

/** Corta a foto no centro em quadrado e reduz para size×size, em JPEG. */
async function squareJpeg(file, size) {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = Math.min(size, side);
  canvas.getContext("2d").drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error("Foto inválida.")), "image/jpeg", 0.85));
}

// ---------- Requisitos para o próximo grau ----------

/**
 * Uma linha sobre o próximo grau. A lista dos requisitos mora no Início ("Caminho até o selo"),
 * junto do que fazer para cumpri-los; aqui fica só o resumo e o caminho até lá.
 */
export function renderProximoGrau() {
  if (!reqs?.next) return el("p", { class: "secundario proximo-grau" }, "Você chegou à Oitava, o fim da escada.");
  const n = reqs.next;
  const itens = reqs.items ?? []; // mesma conta do Início
  const feitos = itens.filter((i) => i.done).length;
  return el("p", { class: "proximo-grau" },
    el("span", {}, `Rumo ao ${n.level === 8 ? n.name : `${gradeLabel(n.level)} · ${n.name}`}: `,
      el("strong", {}, reqs.ready ? "tudo pronto" : `${feitos} de ${itens.length} requisitos`),
      reqs.next_date ? `, selo em ${formatDate(reqs.next_date)}.` : "."),
    " ", el("a", { class: "link link-ouro", href: "portal.html#requisitos" }, "Ver o que falta", icon("seta", "16")));
}

/** Conquistas do estudo do tarô (o caminho feito nas lâminas). Os companheiros moram na Conversa. */
export function renderConquistas() {
  const conquistas = el("ul", { class: "taro-conquistas" });
  const tem = new Set(badges.map((b) => b.code));

  const desenharConquistas = (estudadas = 0, notas = 0) => conquistas.replaceChildren(...Object.entries(CONQUISTAS_TARO).map(([code, c]) => {
    const ganha = tem.has(code);
    const feito = Math.min(c.meta, c.conta === "notas" ? notas : estudadas);
    return el("li", { class: `taro-conquista${ganha ? " ganha" : ""}`, title: c.desc },
      el("span", { class: "taro-conquista-marca", "aria-hidden": "true" }, ganha ? "✶" : "✧"),
      el("span", {}, el("strong", {}, c.nome), el("span", { class: "ajuda" }, ganha ? "conquistada" : `${feito} de ${c.meta}`)),
      ganha && el("a", { class: "link", href: `conversa.html?anexo=insignia:${code}` }, "Compartilhar"));
  }));
  desenharConquistas();
  sb.rpc("tarot_lista").then(({ data }) => {
    const aulas = data?.aulas ?? [];
    desenharConquistas(aulas.filter((a) => a.estudada).length, aulas.filter((a) => a.tem_nota).length);
  }, () => {});

  return section("conquistas", "Conquistas do tarô",
    el("p", { class: "secundario prosa" }, "O caminho feito no estudo das lâminas. Compartilhe as conquistas com o grau, se quiser."),
    conquistas,
    el("p", {}, el("a", { class: "link link-ouro", href: "magia.html#taro" }, "Ir às lâminas", icon("seta", "16"))),
    el("p", { class: "ajuda" }, "Seus companheiros e os pedidos de companhia ficam na ",
      el("a", { class: "link", href: "conversa.html" }, "Conversa"), "."));
}

// ---------- Convites: padrinho, afilhados e código ----------

export function renderInvites() {
  const parts = [];

  // Quem já tem padrinho vê quem é; quem não tem pode usar um código.
  if (rel?.padrinho) {
    parts.push(el("div", { class: "vinculo" }, avatar(rel.padrinho, "m"),
      el("div", {}, el("p", { class: "rotulo" }, "Padrinho ou madrinha"),
        el("p", { class: "vinculo-nome" }, rel.padrinho.nickname || rel.padrinho.name),
        el("p", { class: "ajuda" }, `Desde ${formatDate(rel.padrinho.since)}`))));
  } else {
    const input = el("input", { id: "codigo-convite", type: "text", maxlength: "20", placeholder: "AGORA-XXXXXX", autocapitalize: "characters", autocomplete: "off" });
    const msg = el("p", { hidden: true });
    parts.push(el("form", { class: "form-grade form-convite", onsubmit: async (e) => {
      e.preventDefault();
      if (!input.value.trim()) return feedback(msg, "Digite o código.");
      const { data, error } = await sb.rpc("redeem_invite", { p_code: input.value });
      if (error) return feedback(msg, authMessage(error));
      toast(`Pronto: ${data.name} agora é seu padrinho ou madrinha.`);
      await refresh();
    } },
    el("div", {}, el("label", { for: "codigo-convite" }, "Tenho um código de convite"), input,
      el("p", { class: "ajuda" }, "Sem código, a equipe indica um padrinho ou madrinha entre os voluntários.")),
    el("div", { class: "acoes-form" }, msg, el("button", { type: "submit", class: "btn btn-linha" }, "Usar código"))));
  }

  // Do Grau III em diante (ou equipe): convites, afilhados e a vontade de apadrinhar.
  if (me.grade_level >= 3 || me.is_staff) {
    const abertos = invites.filter((i) => i.status === "aberto").length;
    const msg = el("p", { hidden: true });
    parts.push(el("div", { class: "convites" },
      el("div", { class: "convites-topo" },
        el("p", { class: "rotulo" }, "Seus convites"),
        el("button", {
          type: "button", class: "btn btn-pequeno", disabled: abertos >= 3, onclick: async (e) => {
            const botao = e.currentTarget;
            botao.disabled = true;
            const { error } = await sb.rpc("create_invite");
            if (error) { botao.disabled = false; return feedback(msg, authMessage(error)); }
            toast("Convite gerado. Ele vale por 30 dias.");
            await refresh();
          },
        }, "Gerar convite")),
      el("p", { class: "ajuda" }, abertos >= 3
        ? "Você tem 3 convites abertos, o máximo. Quando um for usado ou vencer, dá para gerar outro."
        : "Cada convite vale para uma pessoa, por 30 dias. Quem assinar com ele vira seu afilhado ou afilhada."),
      msg,
      invites.length ? el("ul", { class: "lista-convites" }, invites.map(renderInvite)) : null));

    const vol = el("input", { type: "checkbox", checked: me.sponsor_volunteer, onchange: async (e) => {
      const { error } = await sb.from("profiles").update({ sponsor_volunteer: e.target.checked }).eq("id", uid);
      if (error) { e.target.checked = !e.target.checked; return toast(authMessage(error), "erro"); }
      me.sponsor_volunteer = e.target.checked;
      toast(e.target.checked ? "Você está na lista de voluntários para apadrinhar." : "Você saiu da lista de voluntários.");
    } });
    parts.push(el("label", { class: "check" }, vol, "Aceito apadrinhar quem entrar sem código (a equipe faz a indicação)."));

    const afilhados = rel?.afilhados ?? [];
    parts.push(el("div", {}, el("p", { class: "rotulo" }, "Seus afilhados"),
      afilhados.length
        ? el("ul", { class: "vinculos" }, afilhados.map((a) => el("li", { class: "vinculo" }, avatar(a, "s"),
          el("span", {}, a.nickname || a.name), el("span", { class: "ajuda" }, gradeLabel(a.grade_level)))))
        : el("p", { class: "ajuda" }, "Ninguém ainda. Compartilhe o link de convite.")));

    // Bolsa solidária: só o número de bolsas abertas (quem dos afilhados assina é dado de cada um).
    const bolsa = el("p", { class: "ajuda" }, "A cada três afilhados com a assinatura em dia, a Ágora abre uma bolsa integral em seu nome, para quem não pode pagar.");
    sb.rpc("minha_bolsa_padrinho").then(({ data }) => {
      const n = Number(data?.bolsas ?? 0);
      if (n) bolsa.append(n === 1 ? " Em seu nome, já abriu 1 bolsa." : ` Em seu nome, já abriram ${n} bolsas.`);
    });
    parts.push(el("div", {}, el("p", { class: "rotulo" }, "Bolsa solidária"), bolsa));
  }

  return section("convites", "Convites",
    el("p", { class: "ajuda intro-secao" }, "O padrinho é quem te convidou. Acompanha seus primeiros passos no Grau I, em três conversas. Não manda em você nem avalia seu trabalho."),
    el("div", { class: "pilha" }, parts));
}

const INVITE_STATUS = { aberto: "aberto", usado: "usado", vencido: "vencido" };

function renderInvite(i) {
  const link = new URL(`assinar.html?convite=${i.code}`, location.href).href;
  const texto = `Quero te convidar para a Ágora, uma escola livre de filosofia, religiões e esoterismo. Ao assinar, use o meu código de convite ${i.code}: ${link}`;
  const status = i.status === "usado"
    ? `usado por ${i.used_by_name ?? "alguém"}${i.used_at ? ` em ${formatDate(i.used_at)}` : ""}`
    : i.status === "vencido" ? `vencido em ${formatDate(i.expires_at)}` : `aberto até ${formatDate(i.expires_at)}`;
  return el("li", { class: `convite-item convite-${i.status}` },
    el("div", {},
      el("p", { class: "convite-codigo numero" }, i.code),
      el("p", { class: "ajuda" }, el("span", { class: `tag${i.status === "aberto" ? " tag-ouro" : ""}` }, INVITE_STATUS[i.status]), " ", status)),
    i.status === "aberto" && el("div", { class: "item-acoes" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
        try { await navigator.clipboard.writeText(link); toast("Link do convite copiado."); } catch { prompt("Copie o link:", link); }
      } }, "Copiar link"),
      el("a", { class: "btn btn-linha btn-pequeno", href: `https://wa.me/?text=${encodeURIComponent(texto)}`, target: "_blank", rel: "noopener" },
        icon("seta-fora", "16"), "Enviar no WhatsApp")));
}
