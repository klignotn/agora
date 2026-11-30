// Modo de exemplo (?mock=1) das funções dos assinantes: arquivo das leituras, sorte do dia, nascimento
// planetário, práticas marcadas, círculos de leitura, Magia antecipada, pausa e livro impresso.
//   &anual=1   a conta assina o plano anual (lugar garantido nos círculos, Magia antecipada)
//   &livro=1   a conta assina o plano anual com livro (pedido de impressão em livro.html)
//   &pausa=1   a assinatura tem uma pausa marcada; &pausado=1, a pausa já começou
//   &circulo=1 a conta já está num círculo
import { LEITURAS } from "./oficio/dados.js";

const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ORDEM = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"];
const planetaDe = (iso) => ORDEM[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const semAcento = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function instalarAssinantes({ RPC, TABLES, state, hojeISO, q }) {
  const hoje = hojeISO();
  const p = state.profile;
  const assina = () => Boolean(p.subscribed);

  if (q.has("anual")) Object.assign(p.subscription ?? {}, { plan: "anual", price: 299 });
  if (q.has("livro")) Object.assign(p.subscription ?? {}, { plan: "anual_livro", price: 449 });
  p.anual = q.has("anual") || q.has("livro");
  if (q.has("pausa") || q.has("pausado")) {
    const inicio = q.has("pausado") ? somaDias(hoje, -10) : p.subscription.paid_until;
    Object.assign(p.subscription, { pausa_inicio: inicio, pausa_ate: somaDias(inicio, 30), ultima_pausa: new Date().toISOString() });
    if (q.has("pausado")) Object.assign(p.subscription, { status: "pausado", paid_until: inicio }), (p.subscribed = false);
  }

  // As leituras de exemplo, uma por dia, dos últimos 40 dias (as mesmas da 1ª lunação, em volta).
  const arquivo = [];
  const porPlaneta = Object.fromEntries(ORDEM.map((x) => [x, LEITURAS.filter((l) => l.planet === x && l.body)]));
  for (let n = 1; n <= 40; n++) {
    const d = somaDias(hoje, -n);
    const lista = porPlaneta[planetaDe(d)];
    if (!lista?.length) continue;
    arquivo.push({ ...lista[n % lista.length], date: d, planet: planetaDe(d), kind: "dia" });
  }

  RPC.leituras_arquivo = ({ p_planeta, p_termo, p_antes, p_limite = 30 } = {}) => {
    const termo = semAcento(p_termo).trim();
    const itens = arquivo
      .filter((r) => (!p_planeta || r.planet === p_planeta) && (!p_antes || r.date < p_antes)
        && (!termo || (assina() && semAcento(`${r.title} ${r.body} ${r.source}`).includes(termo))))
      .slice(0, assina() ? p_limite : 7)
      .map((r) => ({ date: r.date, title: r.title, planet: r.planet, context: assina() ? r.context?.slice(0, 240) : null }));
    return { assinante: assina(), itens };
  };
  RPC.leitura_arquivo = ({ p_date }) => {
    if (!assina()) throw new Error("O arquivo das leituras é para assinantes.");
    return arquivo.find((r) => r.date === p_date) ?? null;
  };

  // A sorte do dia: a mesma passagem enquanto a página estiver aberta.
  let sorte = null;
  RPC.tirar_sorte = () => {
    if (!assina()) throw new Error("A sorte do dia é para assinantes.");
    if (!sorte) {
      const r = arquivo[Math.floor(Math.random() * arquivo.length)];
      const partes = r.body.split(/\n\s*\n/).filter((t) => t.trim().length >= 60);
      sorte = { date: hoje, reading_date: r.date, title: r.title, source: r.source, planet: r.planet,
        trecho: partes[Math.floor(Math.random() * partes.length)] ?? r.body };
    }
    return sorte;
  };

  RPC.salvar_nascimento = ({ p_dia, p_hora }) => { Object.assign(p, { nascimento_dia: p_dia, nascimento_hora: p_hora }); return null; };

  // Práticas marcadas.
  state.praticas = [{ id: "pa-1", profile_id: p.id, quando: new Date(Date.now() + 26 * 3600e3).toISOString(),
    ate: new Date(Date.now() + 27 * 3600e3).toISOString(), planeta: "venus", tipo: "sigilo", nota: null, cidade: "Belo Horizonte", avisado_em: null }];
  TABLES.praticas_agendadas = () => state.praticas;
  RPC.agendar_pratica = ({ p_quando, p_ate, p_planeta, p_tipo, p_nota, p_cidade }) => {
    if (!assina()) throw new Error("Marcar a prática na hora do planeta é para assinantes.");
    const id = `pa-${Date.now()}`;
    state.praticas.push({ id, profile_id: p.id, quando: p_quando, ate: p_ate, planeta: p_planeta, tipo: p_tipo, nota: p_nota, cidade: p_cidade, avisado_em: null });
    return id;
  };

  // Círculos de leitura do grau.
  const pessoas = ["Rafael", "Beatriz", "Joana", "Tomás", "Lívia", "André", "Cecília"];
  const circulos = [
    { id: "c-1", nome: "Círculo de Apuleio", descricao: "Lemos as Metamorfoses devagar, um livro por mês.", leitura: "Apuleio, Metamorfoses, livro XI",
      proximo_em: new Date(Date.now() + 6 * 86400e3).toISOString().slice(0, 10) + "T23:30:00.000Z", vagas: 8, aberto: true,
      membros: pessoas.slice(0, 3), call_url: "https://meet.google.com/abc-defg-hij" },
    { id: "c-2", nome: "Círculo de Plutarco", descricao: "Ísis e Osíris, com as notas de cada um.", leitura: "Plutarco, Sobre Ísis e Osíris",
      proximo_em: new Date(Date.now() + 12 * 86400e3).toISOString().slice(0, 10) + "T22:00:00.000Z", vagas: 8, aberto: true,
      membros: pessoas.slice(0, 6), call_url: "https://meet.google.com/xyz-abcd-efg" },
  ];
  if (q.has("circulo")) circulos[0].membros.push(p.nickname);
  RPC.circulos_lista = () => ({
    assinante: assina(), anual: p.anual,
    itens: circulos.map((c) => {
      const dentro = c.membros.includes(p.nickname);
      return { id: c.id, nome: c.nome, descricao: c.descricao, leitura: c.leitura, proximo_em: c.proximo_em, vagas: c.vagas,
        ocupadas: c.membros.length, aberto: c.aberto, dentro, call_url: dentro ? c.call_url : null, pessoas: dentro ? [...c.membros] : null };
    }),
  });
  RPC.entrar_circulo = ({ p_id }) => {
    if (!assina()) throw new Error("Os círculos de leitura são para assinantes.");
    const c = circulos.find((x) => x.id === p_id);
    if (circulos.some((x) => x.membros.includes(p.nickname))) throw new Error("Você já está num círculo deste grau. Saia dele antes de entrar em outro.");
    if (c.membros.length >= c.vagas) throw new Error("O círculo está completo.");
    if (c.membros.length >= c.vagas - 2 && !p.anual) throw new Error("As últimas vagas deste círculo são de quem assina o plano anual.");
    c.membros.push(p.nickname);
    return null;
  };
  RPC.sair_circulo = ({ p_id }) => {
    const c = circulos.find((x) => x.id === p_id);
    c.membros = c.membros.filter((n) => n !== p.nickname);
    return null;
  };

  // Magia na Prática: um item novo, aberto antes para o plano anual.
  const magia = RPC.magia_lista;
  RPC.magia_lista = () => {
    const r = magia();
    const antecipado = { id: "mg-4", kind: "oficina", title: "Oficina: a água lunar e o espelho negro", summary: "Como preparar a água da lua cheia e o espelho de vidência.",
      preview: "A oficina deste mês, gravada. Abre primeiro para o plano anual.", duration_min: 52, tem_texto: true, tem_audio: false, tem_pdf: false, tem_video: false,
      liberado_em: new Date(Date.now() + 7 * 86400e3).toISOString(), antecipado: true };
    const abre = assina() && p.anual;
    r.itens.push(abre ? { ...antecipado, body: "## O que preparar\n\nUma tigela escura, água limpa e a janela aberta para a lua.", locked: false }
      : { ...antecipado, locked: true });
    r.anual = p.anual;
    return r;
  };

  // Livro impresso (plano anual com livro).
  const pedidos = [];
  RPC.meu_livro_impresso = () => {
    const plano = p.subscription?.plan === "anual_livro" && p.subscription?.status === "ativo";
    const pode = plano && !pedidos.length;
    return { plano, pode, motivo: !plano ? "A impressão vem com o plano anual com livro." : pedidos.length ? "Um livro por ano de assinatura." : null, pedidos };
  };
  RPC.pedir_livro = ({ p_grade }) => {
    pedidos.unshift({ id: `pl-${Date.now()}`, grade_level: p_grade, status: "recebido", rastreio: null, created_at: new Date().toISOString() });
    return pedidos[0].id;
  };
  RPC.staff_pedidos_livro = () => [
    { id: "pl-1", nome: "Helena Duarte Vasconcelos", numero: 42, grade_level: 1, status: "recebido", rastreio: null, pdf_path: "x/livro.pdf",
      created_at: new Date(Date.now() - 2 * 86400e3).toISOString(),
      endereco: { cep: "30130000", logradouro: "Av. Afonso Pena", numero: "1000", complemento: "apto 12", bairro: "Centro", cidade: "Belo Horizonte", uf: "MG" } },
  ];
  RPC.staff_pedido_livro = () => null;
  RPC.staff_circulos = () => circulos.map((c, i) => ({ id: c.id, grade_level: 1, nome: c.nome, descricao: c.descricao, leitura: c.leitura,
    proximo_em: c.proximo_em, call_url: c.call_url, vagas: c.vagas, aberto: c.aberto, pessoas: c.membros.map((n, j) => ({ id: `${i}-${j}`, nome: n })) }));
}
