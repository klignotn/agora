// Aba "Tarô" de Magia na Prática: as 22 aulas dos Arcanos Maiores (Rider-Waite-Smith).
// A grade mostra as lâminas com os marcadores de cada pessoa (estudada, guardada, com nota) e o
// progresso; a aula abre no lugar da grade (#taro-N), com a imagem, o texto, a nota privada, quem
// dos companheiros já estudou e o caminho para a anterior e a próxima. Quem não assina vê as cartas,
// o resumo e as palavras-chave; a aula marcada como gratuita (o Louco) abre para todos, como prévia.
// O texto e o áudio vêm de tarot_aula(), que só responde a quem assina (ou na aula gratuita).
import { authMessage, avatar, el, icon, sb, toast } from "./sb.js";
import { markdown } from "./markdown.js";
import { filhos } from "./ui.js";
import { playerLeitura } from "./player.js";
import { arcano, CONQUISTAS_TARO, dialogoCompartilhar, pessoaHref } from "./social.js";

const img = (n, mini = false) => `img/tarot/${String(n).padStart(2, "0")}${mini ? "-p" : ""}.jpg`;
const FILTROS = [["todas", "Todas"], ["estudar", "A estudar"], ["guardadas", "Guardadas"], ["estudadas", "Estudadas"]];

/**
 * Monta a aba dentro de `alvo`. ctx: { me, assinante, assinarHref }.
 * Devolve { abrir(n) } para a página levar o endereço (#taro-N) até a aula.
 */
export function montarTarot(alvo, ctx) {
  let aulas = [], assinante = ctx.assinante, filtro = "todas", insignias = new Set(), voz = null;
  // Para o áudio da aula ao trocar de lâmina ou voltar à grade.
  const calar = () => { voz?.parar(); voz = null; };
  const corpo = el("div", { class: "taro" });
  alvo.replaceChildren(corpo);

  async function carregar() {
    corpo.replaceChildren(el("p", { class: "ajuda" }, "Carregando as lâminas…"));
    const [l, b] = await Promise.all([sb.rpc("tarot_lista"), sb.from("badges").select("code")]);
    if (l.error) return corpo.replaceChildren(el("p", { class: "erro" }, authMessage(l.error)));
    aulas = l.data?.aulas ?? [];
    assinante = Boolean(l.data?.assinante);
    insignias = new Set((b.data ?? []).map((x) => x.code).filter((c) => c.startsWith("tarot_")));
  }

  const estudadas = () => aulas.filter((a) => a.estudada).length;
  const proxima = () => aulas.find((a) => a.aberta && !a.estudada) ?? aulas.find((a) => !a.estudada) ?? null;

  // ---------- Grade ----------

  function conquistas() {
    const notas = aulas.filter((a) => a.tem_nota).length;
    return el("ul", { class: "taro-conquistas", "aria-label": "Conquistas do tarô" },
      Object.entries(CONQUISTAS_TARO).map(([code, c]) => {
        const tem = insignias.has(code);
        const feito = Math.min(c.meta, c.conta === "notas" ? notas : estudadas());
        return el("li", { class: `taro-conquista${tem ? " ganha" : ""}`, title: c.desc },
          el("span", { class: "taro-conquista-marca", "aria-hidden": "true" }, tem ? "✶" : "✧"),
          el("span", {}, el("strong", {}, c.nome), el("span", { class: "ajuda" }, tem ? "conquistada" : `${feito} de ${c.meta}`)));
      }));
  }

  function cartaoLamina(a) {
    const livre = assinante || a.gratuita;
    const estado = [a.estudada && "estudada", a.guardada && "guardada", a.tem_nota && "com nota"].filter(Boolean).join(", ");
    return el("li", {},
      el("a", { class: `lamina${a.estudada ? " estudada" : ""}${livre ? "" : " trancada"}`, href: `#taro-${a.numero}`,
        "aria-label": `Arcano ${arcano(a.numero)}, ${a.nome}${estado ? ` (${estado})` : ""}${a.novo && !a.aberta && assinante ? ", novo" : ""}${!assinante && a.gratuita ? ", prévia gratuita" : ""}` },
        el("span", { class: "lamina-figura" },
          el("img", { src: img(a.numero, true), alt: "", loading: "lazy", width: "220", height: "377" }),
          a.novo && !a.aberta && assinante && el("span", { class: "tag tag-ouro lamina-novo" }, "Novo"),
          !assinante && a.gratuita && el("span", { class: "tag tag-ouro lamina-novo" }, "Prévia gratuita"),
          !livre && el("span", { class: "lamina-cadeado" }, icon("cadeado", "16"))),
        el("span", { class: "lamina-legenda" },
          el("span", { class: "lamina-numero" }, arcano(a.numero)),
          el("span", { class: "lamina-nome" }, a.nome),
          el("span", { class: "lamina-marcas", "aria-hidden": "true" },
            a.estudada && el("span", { class: "marca-estudada", title: "Estudada" }, icon("check", "16")),
            a.guardada && el("span", { class: "marca-guardada", title: "Guardada" }, "❖"),
            a.companheiros > 0 && el("span", { class: "marca-comp", title: `${a.companheiros} companheiro(s) estudaram` }, icon("pessoa", "16"), a.companheiros)))));
  }

  function grade() {
    calar();
    const previa = aulas.find((a) => a.gratuita);
    const n = estudadas();
    const prox = proxima();
    const filtradas = aulas.filter((a) => filtro === "todas" || (filtro === "estudar" && !a.estudada)
      || (filtro === "guardadas" && a.guardada) || (filtro === "estudadas" && a.estudada));
    const abas = el("div", { class: "abas taro-filtros", role: "group", "aria-label": "Mostrar" },
      FILTROS.map(([id, t]) => el("button", { type: "button", "aria-pressed": String(filtro === id), onclick: () => { filtro = id; grade(); } }, t)));
    corpo.replaceChildren(...filhos(
      el("header", { class: "taro-cabeca" },
        el("p", { class: "rotulo" }, "Arcanos Maiores · Rider-Waite-Smith"),
        el("h2", {}, "O caminho das vinte e duas lâminas"),
        el("p", { class: "secundario prosa" }, "Do Louco ao Mundo, uma aula por arcano: a imagem, o significado, a sombra e o diálogo com as outras cartas. Marque o que já estudou, guarde as que quer rever e escreva as suas notas; elas ficam só para você."),
        assinante && el("div", { class: "taro-progresso" },
          el("div", { class: "taro-barra", role: "progressbar", "aria-valuemin": "0", "aria-valuemax": String(aulas.length), "aria-valuenow": String(n), "aria-label": "Lâminas estudadas" },
            el("span", { style: `width:${aulas.length ? (n / aulas.length) * 100 : 0}%` })),
          el("p", { class: "ajuda" }, `${n} de ${aulas.length} estudadas`),
          prox && el("a", { class: "btn btn-pequeno", href: `#taro-${prox.numero}` }, n || prox.aberta ? "Continuar" : "Começar pelo Louco",
            el("span", { class: "sr-only" }, `: ${prox.nome}`), icon("seta", "16"))),
        assinante && conquistas(),
        !assinante && el("p", { class: "magia-trancado" }, icon("cadeado", "16"),
          el("span", {}, "As aulas completas, os marcadores e as conquistas são para assinantes. "),
          previa && el("a", { class: "link link-ouro", href: `#taro-${previa.numero}` }, `Ouça e leia ${previa.nome}, aberto a todos`),
          previa && el("span", {}, " · "),
          el("a", { class: "link link-ouro", href: ctx.assinarHref }, "Assinar"))),
      assinante && abas,
      filtradas.length ? el("ol", { class: "taro-grade" }, filtradas.map(cartaoLamina))
        : el("p", { class: "ajuda taro-vazio" }, filtro === "guardadas" ? "Nenhuma lâmina guardada. Use “Guardar” numa aula para voltar a ela depois." : "Nada aqui por enquanto."),
      dedicatoria()));
  }

  /** Carta aberta ao idealizador do manual que deu origem às aulas. */
  function dedicatoria() {
    return el("aside", { class: "taro-dedicatoria folha", "aria-labelledby": "t-dedicatoria" },
      el("p", { class: "rotulo", id: "t-dedicatoria" }, "Dedicatória"),
      el("p", { class: "taro-dedicatoria-a" }, "A Lúcio Schlinz Bruxo,"),
      el("p", {}, "Este caminho pelas vinte e duas lâminas nasceu do manual que você idealizou. Por trás de cada aula estão anos de estudo, de prática e de paciência com as cartas, e a generosidade de pôr tudo isso em palavras para quem vem depois."),
      el("p", {}, "Quem abre o Louco aqui e chega ao Mundo caminha por uma trilha que você abriu. Obrigado pelo trabalho, pelo cuidado com cada imagem e pela confiança de entregá-lo a nós."),
      el("p", { class: "taro-dedicatoria-assina" }, "Com gratidão,", el("br"), "a Ágora"));
  }

  // ---------- Aula ----------

  async function aula(n) {
    calar();
    const a = aulas.find((x) => x.numero === n);
    if (!a) { history.replaceState(null, "", "#taro"); return grade(); }
    const i = aulas.indexOf(a);
    const anterior = aulas[i - 1], seguinte = aulas[i + 1];
    const navegar = el("nav", { class: "taro-navega", "aria-label": "Outras lâminas" },
      anterior ? el("a", { href: `#taro-${anterior.numero}`, class: "taro-navega-ant" }, icon("seta", "16"),
        el("span", {}, el("span", { class: "ajuda" }, "Anterior"), `${arcano(anterior.numero)} · ${anterior.nome}`)) : el("span"),
      seguinte ? el("a", { href: `#taro-${seguinte.numero}`, class: "taro-navega-seg" },
        el("span", {}, el("span", { class: "ajuda" }, "Próxima"), `${arcano(seguinte.numero)} · ${seguinte.nome}`), icon("seta", "16")) : el("span"));
    const voltar = el("a", { class: "link taro-voltar", href: "#taro" }, "← Todas as lâminas");
    const figura = el("figure", { class: "taro-figura" },
      el("img", { src: img(n), alt: `Carta ${a.nome} do tarô Rider-Waite-Smith`, width: "520", height: "891" }));
    const texto = el("div", { class: "taro-texto" },
      el("p", { class: "rotulo" }, `Arcano ${arcano(n)}`),
      el("h2", { tabindex: "-1" }, a.nome),
      a.palavras_chave?.length > 0 && el("ul", { class: "taro-palavras", "aria-label": "Palavras-chave" }, a.palavras_chave.map((p) => el("li", {}, p))));
    corpo.replaceChildren(voltar, el("article", { class: "taro-aula" }, figura, texto), navegar);
    texto.querySelector("h2").focus({ preventScroll: true });
    corpo.scrollIntoView({ block: "start" });

    if (!assinante && !a.gratuita) {
      texto.append(el("p", { class: "prosa" }, a.resumo),
        el("p", { class: "magia-trancado" }, icon("cadeado", "16"),
          el("span", {}, "A aula completa é para assinantes. "), el("a", { class: "link link-ouro", href: ctx.assinarHref }, "Assinar")));
      return;
    }
    const carregando = el("p", { class: "ajuda" }, "Abrindo a aula…");
    texto.append(carregando);
    const { data: d, error } = await sb.rpc("tarot_aula", { p_numero: n });
    if (error) return carregando.replaceWith(el("p", { class: "erro" }, authMessage(error)));
    if (!location.hash.startsWith(`#taro-${n}`)) return; // a pessoa já foi para outra
    a.aberta = true;
    if (d.audio_path) {
      voz = playerLeitura({ bucket: "magia", path: d.audio_path, rotulo: `Aula em voz alta · ${a.nome}` });
      carregando.before(voz);
    }
    const md = markdown(d.corpo.replace(/^\*\*Palavras-chave:\*\*.*$/m, ""));
    carregando.replaceWith(el("div", { class: "prosa taro-corpo" }, ...md.nos),
      d.creditos && el("p", { class: "ajuda taro-creditos" }, d.creditos, ". Imagem: Rider-Waite-Smith (Pamela Colman Smith, 1909)."));
    texto.append(assinante ? painelEstudo(a, d) : el("aside", { class: "taro-estudo taro-previa" },
      el("p", { class: "rotulo" }, "Prévia gratuita"),
      el("p", { class: "prosa" }, `Esta é a primeira das vinte e duas lâminas. As outras ${aulas.length - 1} aulas, com o áudio, as notas privadas, os marcadores e as conquistas, são para assinantes.`),
      el("a", { class: "btn btn-pequeno", href: ctx.assinarHref }, "Assinar e seguir o caminho")));
  }

  function painelEstudo(a, d) {
    const marcar = async (args) => {
      const { data, error } = await sb.rpc("tarot_marcar", { p_numero: a.numero, ...args });
      if (error) { toast(authMessage(error), "erro"); return false; }
      for (const code of data?.novas ?? []) {
        insignias.add(code);
        toast(`Nova conquista: ${CONQUISTAS_TARO[code]?.nome ?? code}.`);
      }
      return true;
    };
    const bEstudada = el("button", { type: "button", class: `btn btn-pequeno${a.estudada ? " btn-linha" : ""}`, "aria-pressed": String(a.estudada) });
    const desenharEstudada = () => {
      bEstudada.className = `btn btn-pequeno${a.estudada ? " btn-linha" : ""}`;
      bEstudada.setAttribute("aria-pressed", String(a.estudada));
      bEstudada.replaceChildren(icon("check", "16"), a.estudada ? "Estudada" : "Marcar como estudada");
    };
    bEstudada.addEventListener("click", async () => {
      bEstudada.disabled = true;
      if (await marcar({ p_estudada: !a.estudada })) {
        a.estudada = !a.estudada;
        if (a.estudada) {
          const seg = aulas[aulas.indexOf(a) + 1];
          toast(seg ? `${a.nome} estudada. A próxima é ${seg.nome}.` : "As vinte e duas lâminas estudadas.");
        }
      }
      bEstudada.disabled = false;
      desenharEstudada();
    });
    desenharEstudada();

    const bGuardar = el("button", { type: "button", class: "btn btn-linha btn-pequeno", "aria-pressed": String(a.guardada) });
    const desenharGuardar = () => { bGuardar.setAttribute("aria-pressed", String(a.guardada)); bGuardar.textContent = a.guardada ? "❖ Guardada" : "Guardar"; };
    bGuardar.addEventListener("click", async () => {
      bGuardar.disabled = true;
      if (await marcar({ p_guardada: !a.guardada })) a.guardada = !a.guardada;
      bGuardar.disabled = false;
      desenharGuardar();
    });
    desenharGuardar();

    const anexo = { tipo: "tarot", ref: a.numero, titulo: a.nome };
    const bConversa = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => dialogoCompartilhar(anexo, { me: ctx.me }) }, icon("conversar", "16"), "Enviar na conversa");
    const bMural = el("a", { class: "btn btn-linha btn-pequeno", href: `conversa.html?publicar=tarot:${a.numero}#mural` }, "Levar ao mural");

    // Nota privada: grava sozinha ao sair do campo (e depois de uma pausa na digitação).
    const estado = el("span", { class: "ajuda", "aria-live": "polite" });
    const nota = el("textarea", { id: `nota-${a.numero}`, rows: "4", maxlength: "4000", placeholder: "O que esta lâmina diz a você, as cartas com que ela conversa, um sonho…" });
    nota.value = d.nota ?? "";
    let salvo = nota.value, relogio = null;
    const gravar = async () => {
      clearTimeout(relogio);
      if (nota.value === salvo) return;
      estado.textContent = "Gravando…";
      const valor = nota.value;
      if (await marcar({ p_nota: valor })) {
        salvo = valor;
        a.tem_nota = valor.trim().length > 0;
        estado.textContent = "Nota guardada.";
      } else estado.textContent = "Não foi possível gravar.";
    };
    nota.addEventListener("input", () => { clearTimeout(relogio); estado.textContent = ""; relogio = setTimeout(gravar, 1500); });
    nota.addEventListener("blur", gravar);

    const comp = d.companheiros ?? [];
    return el("aside", { class: "taro-estudo", "aria-label": "Seu estudo desta lâmina" },
      el("div", { class: "item-acoes" }, bEstudada, bGuardar, bConversa, bMural),
      el("label", { class: "taro-nota", for: `nota-${a.numero}` }, el("span", { class: "rotulo" }, "Minha nota"), el("span", { class: "ajuda" }, " · só você vê")),
      nota, estado,
      comp.length > 0 && el("div", { class: "taro-comp" },
        el("p", { class: "ajuda" }, comp.length === 1 ? "Também estudou esta lâmina:" : "Também estudaram esta lâmina:"),
        el("ul", { class: "taro-comp-lista" }, comp.slice(0, 8).map((c) =>
          el("li", {}, el("a", { href: pessoaHref(c.id), title: c.nome }, avatar(c, "s"), el("span", { class: "sr-only" }, c.nome)))))));
  }

  // ---------- Endereço ----------

  async function seguirEndereco() {
    const m = location.hash.match(/^#taro-(\d{1,2})$/);
    if (m) await aula(Number(m[1])); else grade();
  }

  let pronto = carregar().then(seguirEndereco);
  return {
    async atualizar() { await pronto; pronto = seguirEndereco(); await pronto; },
  };
}
