// @ts-check
// O que falta para a banca ir ao ar: só a conta, sem tela. O painel (js/minha-banca.js) mostra os
// passos no Início e, nas outras abas, uma faixa com o próximo.

/** @typedef {{ abas: string[], titulo: string, texto: string, link: string, botao: string, ok: boolean, opcional: boolean }} Passo */

/** A banca ainda não foi para a conferência, ou voltou dela com um pedido de ajuste. @param {any} B */
export const abrindo = (B) => ["rascunho", "ajuste"].includes(B.banca.status);

const SEM_HORARIO = "Marque os seus horários da semana.";

/** O mesmo que anuncio_falta() no banco, com a parte do formulário em que se resolve. @param {any} a @param {any} B @returns {[string, string] | null} */
function falta(a, B) {
  if (a.descricao.length < 60) return ["texto", "Descreva o anúncio em pelo menos algumas linhas."];
  if (!a.inclui?.length) return ["itens", "Liste o que a pessoa recebe."];
  if (a.tipo === "produto" && !a.fotos?.length) return ["fotos", "Coloque pelo menos uma foto do produto."];
  if (a.tipo === "produto" && a.categoria === "roupas" && !a.variantes) return ["tamanhos", "Diga os tamanhos e quantas peças há de cada um."];
  if (a.tipo === "produto" && !a.estoque) return [a.variantes ? "tamanhos" : "preco", "Diga quantas peças você tem."];
  if (a.tipo === "arquivo" && !a.arquivo) return ["fotos", "Envie o arquivo que a pessoa vai baixar."];
  if (a.tipo === "hora" && a.datas?.length && !a.datas.some((/** @type {string} */ d) => new Date(d) > new Date())) return ["preco", "As datas marcadas já passaram."];
  if (a.tipo === "hora" && !a.datas?.length && !B.horarios.length) return ["preco", SEM_HORARIO];
  return null;
}
/** O que impede o envio para a conferência. @param {any} a @param {any} B */
export const faltaNoAnuncio = (a, B) => falta(a, B)?.[1] ?? null;
/** A parte do formulário do anúncio (js/banca-formularios.js) em que isso se resolve. @param {any} a @param {any} B */
export const parteQueFalta = (a, B) => falta(a, B)?.[0] ?? null;

/** @param {any} B @returns {Passo[]} */
export function passosDaBanca(B) {
  // Os horários têm um passo só deles: não contam como falta do anúncio.
  const pede = (/** @type {any} */ a) => { const f = faltaNoAnuncio(a, B); return f === SEM_HORARIO ? null : f; };
  const comHora = B.anuncios.some((/** @type {any} */ a) => a.tipo === "hora" && !a.datas?.length);
  const pronto = B.anuncios.find((/** @type {any} */ a) => !pede(a)), primeiro = B.anuncios[0];
  const bio = B.banca.bio.length >= 40, horarios = B.horarios.length > 0, dados = Boolean(B.dados);
  const passos = [
    { abas: ["banca"], titulo: "Conte quem você é", texto: "Duas ou três frases sobre o seu trabalho.", link: "#banca/apresentacao", botao: bio ? "Editar" : "Contar", ok: bio, opcional: false },
    pronto ? { abas: ["anuncios", "anuncio"], titulo: "Crie o primeiro anúncio", texto: `“${pronto.titulo}”. Pode criar outros.`, link: "#anuncios", botao: "Ver anúncios", ok: true, opcional: false }
      : primeiro ? { abas: ["anuncios", "anuncio"], titulo: "Termine o primeiro anúncio", texto: pede(primeiro) ?? "", link: `#anuncio/${primeiro.id}/${parteQueFalta(primeiro, B)}`, botao: "Completar", ok: false, opcional: false }
      : { abas: ["anuncios", "anuncio"], titulo: "Crie o primeiro anúncio", texto: "Uma consulta, uma aula, uma peça ou um arquivo.", link: "#anuncio/novo", botao: "Criar anúncio", ok: false, opcional: false },
  ];
  if (comHora || !B.anuncios.length) passos.push({ abas: ["agenda"], titulo: "Marque os seus horários", texto: comHora ? "Os dias e as horas em que você atende por vídeo." : "Só para quem atende por vídeo com hora marcada.", link: "#agenda", botao: horarios ? "Editar" : "Marcar horários", ok: horarios, opcional: !comHora });
  passos.push({ abas: ["dados", "dinheiro"], titulo: "Seus dados e a chave Pix", texto: "CPF ou CNPJ e endereço. A equipe confere.", link: "#dados", botao: dados ? "Editar" : "Preencher", ok: dados, opcional: false });
  return passos;
}

/** Os passos que ainda impedem o envio, na ordem. @param {any} B */
export const faltam = (B) => passosDaBanca(B).filter((p) => !p.ok && !p.opcional);
