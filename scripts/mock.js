// Modo de exemplo: com ?mock=1, as páginas do membro usam estes dados em vez do Supabase.
// Membro no Grau I, subgrau 2, com padrinho, a conversa da antiga dupla e monografia em rascunho; duas provas para ler.
// ?reuniao=agora abre a sala da reunião de quinta; ?reuniao=ontem mostra a que passou; ?aviso=1, o aviso do fim das duplas.
// Nada aqui sai do navegador: as ações só mudam os dados na memória.

import { instalarOficio } from "./mock-oficio.js";
import { instalarAssinantes } from "./mock-assinantes.js";
import { instalarSocial } from "./mock-social.js";
import { instalarCursos } from "./mock-cursos.js";
import { instalarMercado } from "./mock-mercado.js";

const dia = 86400000;
const hojeISO = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const daqui = (n) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(Date.now() + n * dia));
const instante = (n) => new Date(Date.now() + n * dia).toISOString();

const ME = "00000000-0000-4000-8000-000000000001";
const DUPLA = "00000000-0000-4000-8000-0000000000d1";

const GRADES = [
  { level: 0, name: "Ágora aberta", meaning: "a porta", sphere: "fora da escada", symbol: "✶", is_free: true, metal: null, color: null, description: "Para qualquer pessoa da comunidade, sem rito.", min_moons: 0, requires_monograph: false, min_checkins: 0 },
  { level: 1, name: "Mystes", meaning: "o iniciado", sphere: "Lua", symbol: "☾", metal: "prata", color: "#C7CBD6", vice: "crescer e minguar", word: "ΘΕΜΕΛΙΟΣ", word_meaning: "fundação", office: "Ritos e rodas de estudo", magic_square: 369, dante: "Paraíso, cantos II a V (o céu da Lua, o dos votos quebrados)", agrippa: "Livro I, cap. 24 (o que é lunar)", practice: "Olhar a Lua toda noite por três ciclos e anotar a fase, a hora e o lugar onde ela nasce. A primeira página do diário é a \"Carta do Limiar\".", journal_question: "O que eu deixo na porta?", is_free: true, description: "Aprender a ver: a Lua muda de rosto todas as noites e continua a mesma. O Grau I é a fundação: ritmo, atenção e o pacto com o estudo.", min_moons: 3, requires_monograph: true, min_checkins: 0, monograph_theme: "O que você consagrou, a partir do pacto e da Carta do Limiar.", monograph_min_words: 600, monograph_max_words: 1000 },
  { level: 2, name: "Hermeneus", meaning: "o intérprete", sphere: "Mercúrio", symbol: "☿", metal: "mercúrio", color: "#8E949E", is_free: false, min_moons: 3, requires_monograph: true, min_checkins: 0, monograph_theme: "Comentário linha a linha de um trecho de uma fonte do grau.", monograph_min_words: 800, monograph_max_words: 1200 },
  { level: 3, name: "Philos", meaning: "o amigo", sphere: "Vênus", symbol: "♀", metal: "cobre", color: "#5E9E7A", is_free: false, min_moons: 3, requires_monograph: true, min_checkins: 6, monograph_theme: "A obra que você fez para o seu irmão de selo, e o que ela ensinou.", monograph_min_words: 1000, monograph_max_words: 1500 },
  { level: 4, name: "Epoptes", meaning: "o que viu", sphere: "Sol", symbol: "☉", metal: "ouro", color: "#C9A45A", is_free: false, requires_monograph: true, min_checkins: 0 },
  { level: 5, name: "Phylax", meaning: "o guardião", sphere: "Marte", symbol: "♂", metal: "ferro", color: "#B5483B", is_free: false, requires_monograph: true, min_checkins: 0 },
  { level: 6, name: "Euergetes", meaning: "o benfeitor", sphere: "Júpiter", symbol: "♃", metal: "estanho", color: "#4A6FA5", is_free: false, requires_monograph: true, min_checkins: 0 },
  { level: 7, name: "Didaskalos", meaning: "o mestre", sphere: "Saturno", symbol: "♄", metal: "chumbo", color: "#2A2B33", is_free: false, requires_monograph: true, min_checkins: 0 },
  { level: 8, name: "Oitava", meaning: "theophilía", sphere: "Estrelas fixas", symbol: "✶", metal: null, color: null, is_free: false, requires_monograph: false, min_checkins: 0 },
];

const SUBGRADES = [
  { grade_level: 1, position: 1, name: "Katharmós", meaning: "Purificação", practice_step: "Limpar o altar, a casa e o corpo. Firmar o horário.", journal_question: "O que eu deixo na porta?" },
  { grade_level: 1, position: 2, name: "Parádosis", meaning: "Transmissão", practice_step: "Receber a chave e o rito. Aprender a abrir e fechar.", journal_question: "Que porta eu pedi para abrir?" },
  { grade_level: 1, position: 3, name: "Epopteía", meaning: "Visão", practice_step: "Olhar o sigilo e os sonhos. Selar o que se viu.", journal_question: "O que eu pedi para ver?" },
  { grade_level: 1, position: 4, name: "Stemmátōn epíthesis", meaning: "Coroação", practice_step: "Tecer a coroa de nove nós. Consagrar o talismã.", journal_question: "O que ficou firme em mim?" },
];

const MEETINGS = [
  { date: daqui(9), name: "Porta de Prata" },
  { date: daqui(38), name: "Porta de Prata" },
  { date: daqui(68), name: "Porta de Prata" },
  { date: daqui(96), name: "Segundo Selo" },
  { date: daqui(126), name: "Porta de Prata" },
];

const state = {
  profile: {
    id: ME, name: "Helena Duarte Vasconcelos", nickname: "Helena", email: "helena@exemplo.org", member_number: 42,
    grade_level: 1, grade_since: instante(-40), created_at: instante(-140), subgrade: 2, moons_in_grade: 1,
    subscribed: true, is_staff: false, founder: false, reviewer_volunteer: true, sponsor_volunteer: false,
    whatsapp: "5511987654321", birth_date: "1991-04-12", city: "Belo Horizonte", state: "MG", country: "Brasil",
    instagram: "helena.dv", discord: "helena#2041", nucleus: "Núcleo BH", bio: "Professora de história. Vim pela Cabala, fiquei pela filosofia.",
    avatar_path: null, invite_code: null, horario_fixo: "21:00:00", ai_consent_at: instante(-20),
    subscription: { status: "ativo", plan: "mensal", payment_method: "pix", paid_until: daqui(20), price: 29.9, joined_at: instante(-50), welcome_sent_at: instante(-50) },
    history: [{ from: 0, to: 1, at: instante(-40) }],
  },
  rel: {
    padrinho: { id: "p-1", name: "Marcos Albuquerque", nickname: "Marcos", avatar_path: null, since: instante(-40), rel_id: "r-pad", steps: [1] },
    afilhados: [],
    antiga_dupla: { group_id: DUPLA, membros: [{ id: "d-1", name: "Ana Clara Ribeiro", nickname: "Ana", avatar_path: null }] },
  },
mensagens: {    "grau:1": [      { id: 1, corpo: "Alguém mais sentiu a Lua pesar nesta semana? A leitura do hino ficou comigo o dia todo.", criada_em: instante(-1), minha: false, nome: "Helena", apagada: false, pode_apagar: false, nova: false },      { id: 2, corpo: "Senti. Anotei a fase todas as noites e percebi que durmo pior na crescente.", criada_em: instante(-0.5), minha: false, nome: "Rafael", apagada: false, pode_apagar: false, nova: true },      { id: 3, corpo: "Vou tentar olhar a Lua no mesmo horário amanhã.", criada_em: instante(-0.1), minha: false, nome: "Helena", apagada: false, pode_apagar: false, nova: true },    ],    [`dupla:${DUPLA}`]: [{ id: 10, corpo: "Terça às 21h continua bom para você?", criada_em: instante(-2), minha: false, nome: "Ana", apagada: false, pode_apagar: false, nova: false }],  },
  monos: [{ id: "m-1", profile_id: ME, grade_level: 1, title: "O que deixei na porta", status: "rascunho", file_path: null, feedback: null,
    body: "## A pergunta do grau, e a minha resposta\n\nDeixei na porta a pressa de chegar. " + "Escrevo devagar sobre o que ficou do lado de fora. ".repeat(30) + "\n\n## Diálogo com as leituras (pelo menos duas, com a referência)\n\n\n## A prática, a partir do diário\n\n\n## O que é fonte e o que é interpretação minha\n",
    created_at: instante(-6), updated_at: instante(-1), submitted_at: null }],
  journal: [
    { id: "j-1", kind: "grau", date: daqui(-2), grade_level: 1, body: "Lua crescente às 19h40, nascendo atrás do prédio da esquina. Pensei na Carta do Limiar o dia inteiro.", tags: [], created_at: instante(-2) },
    { id: "j-2", kind: "grau", date: daqui(-9), grade_level: 1, body: "Li o Hino a Deméter. A parte do jejum ficou comigo.", tags: [], created_at: instante(-9) },
    { id: "s-1", kind: "sonho", date: daqui(-1), hour: "06:40:00", grade_level: 1, title: "A porta na água", dream_type: "somnium", intention: "Mostrar o que deixo na porta.",
      body: "Eu estava numa casa antiga à beira de um rio. A porta da frente abria para dentro da água, e a água era clara. Uma mulher de branco segurava uma lanterna e não dizia nada. Acordei com a sensação de ter esquecido uma chave.",
      tags: ["água", "porta", "lanterna", "chave"], created_at: instante(-1) },
    { id: "s-2", kind: "sonho", date: daqui(-6), hour: "05:15:00", grade_level: 1, title: "Escada de prata", dream_type: "visio", intention: null,
      body: "Subia uma escada de prata que dava num terraço. Lá de cima a lua estava enorme e eu contava as fases nos dedos.", tags: ["lua", "escada", "prata"], created_at: instante(-6) },
    { id: "s-3", kind: "sonho", date: daqui(-12), hour: "07:05:00", grade_level: 1, title: "O mestre no mercado", dream_type: "oraculum", intention: null,
      body: "Um velho no mercado me entregou um livro sem título e disse: leia em voz alta. Acordei antes de abrir.", tags: ["livro", "velho", "porta"], created_at: instante(-12) },
    { id: "m-1", kind: "meditacao", date: daqui(0), grade_level: 1, title: "Meditação com o sigilo", duration_min: 5, intensity: 3, tags: ["luz"],
      body: "Imagem residual dourada, depois um círculo azul.", felt: "Calor nas mãos, respiração lenta.", created_at: instante(0) },
    { id: "m-2", kind: "meditacao", date: daqui(-2), grade_level: 1, title: "Meditação com o sigilo", duration_min: 5, intensity: 2, tags: [],
      body: "Pouca imagem; a mente voltava ao trabalho.", felt: "Inquietação no começo, calma no fim.", created_at: instante(-2) },
    { id: "m-3", kind: "meditacao", date: daqui(-4), grade_level: 1, title: "Meditação com o sigilo", duration_min: 6.5, intensity: 4, tags: ["luz", "porta"],
      body: "O heptagrama girou devagar; vi uma porta no centro.", felt: "Arrepio na nuca.", created_at: instante(-4) },
    { id: "m-4", kind: "meditacao", date: daqui(-8), grade_level: 1, title: "Meditação com o sigilo", duration_min: 4, intensity: 3, tags: ["água"],
      body: "Cor de prata e um som de água.", felt: "Sono.", created_at: instante(-8) },
  ],
  analyses: [
    { id: "a-1", entry_id: "s-1", month: null, kind: "registro", model: "claude-sonnet-5-5", created_at: instante(-1),
      body: "É um somnium: imagens que pedem interpretação. A casa antiga à beira do rio é o limiar do Grau I, e a porta que se abre para a água mostra que a passagem não é para fora, mas para dentro. A mulher de branco com a lanterna lembra Ártemis e a Lua que guia sem falar.\n\nA chave esquecida volta no seu histórico (porta, chave, livro sem título): algo está pronto para ser aberto e ainda espera um gesto seu.\n\nNa prática, mantenha a vela no seu horário e anote, por uma semana, o que você deixa na porta ao entrar no estudo.\n\nQue chave você ainda carrega no bolso sem usar?" },
    { id: "a-2", entry_id: null, month: `${hojeISO().slice(0, 7)}-01`, kind: "sintese", model: "claude-sonnet-5-5", created_at: instante(0),
      body: "O mês gira em torno de portas e de água: a porta aparece em três registros, a água em dois. As meditações mostram a imagem residual ficando mais firme, de cinco para seis minutos e meio.\n\nO céu da Lua pede ritmo: os sonhos mais claros vieram depois dos dias em que a vela foi acesa no horário.\n\nPergunta para o diário: o que muda quando você volta ao mesmo lugar todos os dias?" },
  ],
  notes: [
    { reading_id: "l-1", body: "O livro XI: a deusa aparece na lua cheia, depois das sete imersões. Ligação com a Porta de Prata.", updated_at: instante(-5) },
    { reading_id: "l-2", body: "Ártemis pede ao pai as montanhas e a virgindade: o limiar como lugar próprio.", updated_at: instante(-3) },
  ],
  presencas: Array.from({ length: 30 }, (_, i) => 29 - i)
    .filter((n) => ![12, 13, 14, 15, 21, 25].includes(n))
    .map((n) => ({ date: daqui(-n), at: instante(-n), no_horario: n % 4 !== 1 })),
  encontros: [],
  invites: [],
  reviews: [
    { id: "rv-1", assigned_at: instante(-3), due_at: instante(4), verdict: null, comment: null, criteria: null, grade_level: 1, title: "A porta que não fecha",
      body: "## A pergunta do grau\n\nO que eu deixo na porta? Deixo a ideia de que estudar é acumular. " + "A Lua me ensinou a voltar todos os dias ao mesmo lugar. ".repeat(40) + "\n\n## Diálogo com as leituras\n\nEliade, em O sagrado e o profano (cap. 1), fala do limiar como fronteira e passagem. " + "Faivre separa o esoterismo como forma de pensamento. ".repeat(12),
      file_path: null, submitted_at: instante(-4), status: "em_leitura", theme: GRADES[1].monograph_theme, question: GRADES[1].journal_question },
    { id: "rv-2", assigned_at: instante(-10), due_at: instante(1), verdict: null, comment: null, criteria: null, grade_level: 1, title: "Três ciclos de Lua",
      body: "Anotei a Lua por três ciclos. " + "Cada noite uma hora diferente, cada noite o mesmo silêncio. ".repeat(60),
      file_path: null, submitted_at: instante(-11), status: "em_leitura", theme: GRADES[1].monograph_theme, question: GRADES[1].journal_question },
    { id: "rv-3", assigned_at: instante(-30), due_at: instante(-16), verdict: "passa", comment: "Bom diálogo com Eliade.", criteria: { pergunta: true, leituras: true, pratica: true, fonte: true }, grade_level: 1, title: "O pacto e a Lua", body: "…", file_path: null, submitted_at: instante(-31), status: "passa" },
  ],
};

function gradeContent(level) {
  const g = GRADES[level];
  const isCur = level === state.profile.grade_level;
  const subs = level >= 1 && level <= 7 ? SUBGRADES.map((s) => ({ ...s, grade_level: level })) : [];
  const cur = isCur ? state.profile.subgrade : 4;
  const lock = (pos) => (isCur && pos > cur ? "subgrau" : null);
  const texts = level === 1 ? [
    { id: "t-1", subgrade_position: 1, kind: "instrucao", code: "Instrução I", title: "A Porta", summary: "A porta, o céu da Lua e a primeira purificação: Apuleio, Metamorfoses XI.1–6.", pdf_path: "x.pdf", audio_path: "x.mp3", has_body: true, locked: lock(1) },
    { id: "t-2", subgrade_position: 2, kind: "monografia", code: "I.1", title: "Ártemis, a parteira", summary: "Parádosis: quem ajuda a nascer não é dono do que nasce. Calímaco, Hino a Ártemis.", pdf_path: "x.pdf", audio_path: null, has_body: true, locked: lock(2) },
    { id: "t-3", subgrade_position: 3, kind: "monografia", code: "I.2", title: "Breve história dos selos", summary: null, pdf_path: "x.pdf", locked: lock(3) },
    { id: "t-4", subgrade_position: 4, kind: "monografia", code: "I.3", title: "A Lua e a escada dos céus", summary: null, pdf_path: "x.pdf", locked: lock(4) },
  ] : [];
  const readings = level === 1 ? [
    { id: "l-1", subgrade_position: 1, layer: "central", author: "Apuleio", title: "O asno de ouro", excerpt: "livro XI", url: "https://drive.google.com/", audio_path: "grau-1/exemplo.mp3", read: true, locked: lock(1) },
    { id: "l-2", subgrade_position: 2, layer: "central", author: "Calímaco", title: "Hino a Ártemis", excerpt: null, url: "https://drive.google.com/", audio_path: "grau-1/exemplo-2.mp3", read: false, locked: lock(2) },
    { id: "l-3", subgrade_position: 2, layer: "complementar", author: "Walter Burkert", title: "Religião grega", excerpt: "cap. III.3", read: false, locked: lock(2) },
    { id: "l-6", subgrade_position: 2, layer: "complementar", author: "Hinos Órficos", title: "Hinos 2 (Prothyraia) e 36 (Ártemis)", excerpt: null, note: "páginas 98 e 167 do PDF", url: "https://www.teses.usp.br/", read: false, locked: lock(2) },
    { id: "l-7", subgrade_position: 1, layer: "complementar", author: "Pastor de Hermas", title: "Parábola IX.16", excerpt: null, note: '"o selo é a água" · em inglês: Similitude 9, cap. 16', url: "https://www.newadvent.org/fathers/02013.htm", read: false, locked: lock(1) },
    { id: "l-4", subgrade_position: 3, layer: "central", author: "João", title: "Apocalipse", excerpt: "cap. 12", read: false, locked: lock(3) },
    { id: "l-5", subgrade_position: 4, layer: "central", author: "Cícero", title: "O sonho de Cipião", excerpt: null, read: false, locked: lock(4) },
  ] : [];
  return {
    grade: g, subgrades: subs, subgrade: subs.length ? cur : null, texts, readings: state.profile.subscribed ? readings : readings.map((r) => (r.url || r.pdf_path ? { ...r, url: undefined, pdf_path: undefined, file_locked: "assinatura" } : r)),
    lessons: level === 1 ? [{ id: "a-1", subgrade_position: 2, title: "Como ler um hino antigo", description: "Aula de abertura do subgrau", duration_min: 24, youtube_id: null, locked: null }] : [],
  };
}

function requirements() {
  const mono = state.monos.find((m) => m.grade_level === state.profile.grade_level);
  const det = { rascunho: "Rascunho, ainda não enviada", enviada: "Enviada, aguardando avaliadores", passa: "Passa" }[mono?.status] ?? "Ainda não começada";
  // Grau 0: a próxima Porta de Prata leva ao Grau I, sem outros requisitos.
  if (state.profile.grade_level === 0) {
    return { next: { level: 1, name: "Mystes", sphere: "Lua", symbol: "☾" }, ready: true, items: [],
      next_date: MEETINGS.find((m) => /porta/i.test(m.name) && m.date > hojeISO())?.date ?? null };
  }
  return {
    next: { level: 2, name: "Hermeneus", sphere: "Mercúrio", symbol: "☿" },
    next_date: MEETINGS.find((m) => /selo/i.test(m.name)).date,
    ready: false,
    items: [
      { key: "luas", done: false, label: "Pelo menos 3 luas cheias no grau", detail: "1 de 3" },
      { key: "leituras", done: false, label: "Leituras centrais do grau marcadas como lidas", detail: "1 de 4" },
      { key: "monografia", done: mono?.status === "passa", label: "Monografia do grau com \"passa\"", detail: det },
      { key: "assinatura", done: true, label: "Assinatura ativa", detail: "Exigida do Grau II em diante" },
    ],
  };
}

const ASSID = {
  score: 72, nivel: "assíduo", janela: `${daqui(-90).split("-").reverse().join("/")} a ${hojeISO().split("-").reverse().join("/")}`,
  itens: [
    { key: "encontros", label: "Presença nas luas cheias", max: 30, aplica: true, pontos: 20, detalhe: "2 de 3" },
    { key: "leituras", label: "Leituras centrais do grau", max: 20, aplica: true, pontos: 5, detalhe: "1 de 4" },
    { key: "reunioes", label: "Reuniões de quinta", max: 15, aplica: true, pontos: 11.3, detalhe: "3 de 4" },
    { key: "monografia", label: "Monografia do grau no prazo", max: 15, aplica: false, pontos: null, detalhe: "prazo ainda não chegou" },
    { key: "avaliacoes", label: "Monografias avaliadas como leitor", max: 10, aplica: true, pontos: 3.3, detalhe: "1 de 3" },
    { key: "acesso", label: "Ofício diário (vela)", max: 5, aplica: true, pontos: 1.4, detalhe: "16,5 pontos em 90 dias" },
    { key: "padrinho", label: "Encontros com afilhados", max: 5, aplica: false, pontos: null, detalhe: "0 de 0" },
  ],
};

/** Reuniões de quinta: quatro já feitas (a pessoa foi a três) e dez por vir, a partir da próxima quinta às 21h. */
const PAUTAS = [
  ["A Lua dos antigos", "Plutarco, trechos escolhidos", null], ["Dormir e sonhar", "Macróbio, os cinco tipos de sonho", null], ["A Carta do Limiar", "Caderno de Instrução", null], ["O jejum e a tocha", "Hino Homérico a Deméter", null],
  ["A lua cheia e as sete imersões", "Apuleio, O Asno de Ouro, livro XI, capítulos 1 e 2", "l-1"], ["A deusa de muitos nomes", "Apuleio, O Asno de Ouro, livro XI, capítulos 3 a 6", "l-1"], ["O selo é a água", "Pastor de Hermas, Parábola IX.16", "l-7"],
  ["O que Ártemis pede ao pai", "Calímaco, Hino a Ártemis, começo", "l-2"], ["A guardiã da porta", "Hinos Órficos 2 e 36", "l-6"], ["A Lua de três rostos", "Papiros Mágicos Gregos, IV 2785 a 2890", null], ["Quem ajuda a nascer", "Caderno I.1", null],
  ["O livro dos sete selos", "Apocalipse, capítulos 5 e 6", null], ["Meia hora de silêncio no céu", "Apocalipse, capítulos 7 e 8", null], ["Dez, e não nove", "Sefer Yetzirah, capítulo 1", null],
];
const REUNIOES = (() => {
  const quer = new URLSearchParams(location.search).get("reuniao");
  const hoje = Date.parse(`${hojeISO()}T21:00:00-03:00`);
  let quinta = hoje + ((4 - new Date(`${hojeISO()}T12:00:00-03:00`).getUTCDay() + 7) % 7) * 86400000;
  if (quinta + 3 * 3600000 < Date.now()) quinta += 7 * 86400000;
  if (quer === "agora") quinta = Date.now() - 10 * 60000;
  if (quer === "ontem") quinta = hoje + 6 * 86400000;
  return PAUTAS.map(([titulo, leitura, id], i) => ({ id: `re-${i}`, quando: new Date(quinta + (i - 4) * 7 * 86400000).toISOString(), titulo, leitura,
    resumo: i === 4 ? "Lúcio acorda na praia, vê a lua cheia subir do mar, mergulha a cabeça sete vezes e pede ajuda à deusa." : "Uma leitura curta e a conversa de todos os graus em volta dela.",
    perguntas: i === 4 ? ["Por que Lúcio se lava antes de pedir?", "Ele chama a deusa por vários nomes, sem saber qual é o certo. O que isso ensina sobre pedir?", "O que eu deixo na porta?"] : ["O que ficou com você do texto?", "O que você faria diferente depois de ler?"],
    link: null, estive: i < 4 && i !== 1 && !(quer === "ontem" && i === 3),
    texto: id ? { id, fechado: state.profile.subscribed ? null : "assinatura", url: state.profile.subscribed ? "https://www.newadvent.org/" : null, pdf_path: null } : null }));
})();

const RPC = {
  my_profile: () => state.profile,
  // Magia na Prática: quem não assina recebe só título, resumo e prévia.
  magia_lista: () => {
    const assina = Boolean(state.profile.subscribed);
    const base = [
      { id: "mg-1", kind: "ritual", title: "Rito da Lua cheia: a taça e o espelho", summary: "O rito desta lunação, para fazer em casa na noite de lua cheia.",
        preview: "Prepare uma taça de água limpa e um espelho pequeno. O rito começa no pôr do sol, com a janela aberta para o leste.",
        body: "## Preparação\n\nLimpe o espaço e acenda uma vela branca.\n\n## O rito\n\n1. Encha a taça.\n2. Segure o espelho de modo que reflita a Lua na água.\n3. Entoe a palavra do grau três vezes.",
        duration_min: 30, tem_texto: true, tem_audio: false, tem_pdf: false, tem_video: false },
      { id: "mg-2", kind: "oficina", title: "Oficina: como traçar um sigilo pessoal", summary: "Do desejo à figura: o método das letras e o da roda.",
        preview: "Nesta oficina gravada, você escreve uma intenção, reduz as letras e monta a figura do sigilo passo a passo.",
        duration_min: 48, tem_texto: false, tem_audio: false, tem_pdf: true, tem_video: true, youtube_id: "dQw4w9WgXcQ", pdf_path: "oficina/sigilo.pdf" },
      { id: "mg-3", kind: "ao_vivo", title: "Perguntas e respostas de dezembro", summary: "Tire suas dúvidas sobre a prática do mês.",
        preview: "Envie sua pergunta antes ou faça na hora.", starts_at: instante(5), duration_min: 60, link: "https://meet.google.com/abc-defg-hij",
        tem_texto: false, tem_audio: false, tem_pdf: false, tem_video: false },
    ];
    return { assinante: assina, itens: base.map((i) => assina ? { ...i, locked: false }
      : { ...i, body: undefined, youtube_id: undefined, pdf_path: undefined, link: undefined, audio_path: undefined, locked: true }) };
  },
  // Conversas: sala do grau (com duas mensagens novas) e a antiga dupla, só para ler.
  conversa: ({ p_dupla } = {}) => {
    const chave = p_dupla ? `dupla:${p_dupla}` : `grau:${state.profile.grade_level}`;
    const lista = (state.mensagens[chave] ??= []);
    const r = { sala: chave, mensagens: lista.map((m) => ({ ...m })) };
    for (const m of lista) m.nova = false;
    return r;
  },
  enviar_mensagem: ({ p_corpo, p_anexo }) => {
    const chave = `grau:${state.profile.grade_level}`;
    const lista = (state.mensagens[chave] ??= []);
    const id = Date.now();
    const HREF = { oficio: "portal.html#oficio", insignia: "perfil.html#ceu", leitura: "portal.html#estudo", caderno: `caderno.html?id=${p_anexo?.ref}`, magia: `magia.html#m-${p_anexo?.ref}` };
    const anexo = p_anexo ? { tipo: p_anexo.tipo, titulo: { oficio: "Ofício completo", insignia: "Insígnia" }[p_anexo.tipo] ?? `Compartilhado: ${p_anexo.ref}`, detalhe: "exemplo", href: HREF[p_anexo.tipo] } : null;
    lista.push({ id, anexo, corpo: p_corpo || null, criada_em: new Date().toISOString(), minha: true, nome: state.profile.nickname || state.profile.name, apagada: false, pode_apagar: true, nova: false });
    return id;
  },
  apagar_mensagem: ({ p_id }) => {
    for (const lista of Object.values(state.mensagens)) for (const m of lista) if (m.id === p_id) Object.assign(m, { apagada: true, corpo: null, pode_apagar: false });
    return null;
  },
  mensagens_novas: () => ({
    grau: (state.mensagens[`grau:${state.profile.grade_level}`] ?? []).filter((m) => m.nova).length,
    dupla: (state.mensagens[`dupla:${DUPLA}`] ?? []).filter((m) => m.nova).length,
  }),
  graus_visiveis: () => GRADES,
  grupo_assinantes: () => (state.profile.subscribed ? "https://chat.whatsapp.com/exemplo" : null),
  my_relationships: () => state.rel,
  my_requirements: requirements,
  my_reviews: () => state.reviews,
  my_invites: () => state.invites,
  grade_content: ({ p_level }) => gradeContent(p_level),
  set_sponsor_step: ({ p_step, p_done }) => {
    const s = new Set(state.rel.padrinho.steps); p_done ? s.add(p_step) : s.delete(p_step); state.rel.padrinho.steps = [...s];
  },
  submit_review: ({ p_review, p_criteria, p_comment }) => {
    const r = state.reviews.find((x) => x.id === p_review);
    Object.assign(r, { criteria: p_criteria, comment: p_comment, verdict: Object.values(p_criteria).every(Boolean) ? "passa" : "ainda_nao", decided_at: new Date().toISOString() });
  },
  create_invite: () => { const i = { code: `AGORA-${Math.random().toString(36).slice(2, 8).toUpperCase()}`, created_at: instante(0), expires_at: instante(30), status: "aberto" }; state.invites.unshift(i); return i; },
  redeem_invite: () => ({ name: "Marcos" }),
  set_pending_invite: () => ({ ok: true }),
  log_text_open: () => null,
  next_seal_date: () => MEETINGS.find((m) => /selo/i.test(m.name)).date,
  caderno: async ({ p_id }) => {
    const t = gradeContent(1).texts.find((x) => x.id === p_id);
    if (!t) throw new Error("Caderno não encontrado.");
    if (t.locked) throw new Error(`Este Caderno abre com o subgrau 1.${t.subgrade_position}.`);
    const arquivo = { "t-1": "instrucao-1", "t-2": "caderno-1-1" }[t.id];
    // O texto integral não vai para o site publicado: sem o arquivo local, o exemplo mostra um aviso.
    const res = t.has_body && arquivo ? await fetch(`conteudo/${arquivo}.md`).catch(() => null) : null;
    const aviso = "## Texto de exemplo\n\nO texto integral dos Cadernos fica só no banco (e em `conteudo/`, fora do git).";
    const body = res?.ok ? await res.text() : t.has_body ? aviso : null;
    return { ...t, grade_level: 1, body, body_updated_at: instante(0) };
  },
  registrar_presenca: ({ p_vela }) => {
    const hoje = hojeISO();
    let p = state.presencas.find((x) => x.date === hoje);
    if (!p) { p = { date: hoje, at: new Date().toISOString(), no_horario: Boolean(p_vela) }; state.presencas.push(p); }
    if (p_vela) Object.assign(p, { no_horario: true, at: new Date().toISOString() });
    return p;
  },
  marcar_presenca_encontro: () => { state.encontros.push({ event_date: hojeISO(), kind: "encontro", created_at: new Date().toISOString() }); return { date: hojeISO(), kind: "encontro" }; },
  reunioes_de_quinta: () => ({ lembrete: Boolean(state.profile.lembrete_reuniao), desde: instante(-1),
    lista: REUNIOES.map((r) => ({ ...r, texto: r.texto && !state.profile.subscribed ? { ...r.texto, fechado: "assinatura", url: null } : r.texto })) }),
  marcar_presenca_reuniao: () => { const r = REUNIOES.find((x) => !x.estive && Date.parse(x.quando) - 30 * 60000 <= Date.now() && Date.now() < Date.parse(x.quando) + 27 * 3600000); if (r) r.estive = true; return { data: hojeISO() }; },
  staff_reunioes: () => REUNIOES.filter((r) => Date.parse(r.quando) < Date.now() + 7 * 86400000).reverse().map((r, i) => ({ data: new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date(r.quando)), titulo: r.titulo, leitura: r.leitura, passou: Date.parse(r.quando) < Date.now(),
    pessoas: Date.parse(r.quando) < Date.now() ? [["s-1", "Ana Clara Ribeiro", 1], ["s-0", "Helena Duarte Vasconcelos", 1], ["s-2", "Marcos Albuquerque", 3]].slice(0, 3 - (i % 2)).map(([id, nome, grau]) => ({ id, nome, grau })) : [] })),
  staff_presenca_reuniao: () => null,
  my_ai_status: () => ({ ok: true, reason: null, used: state.analyses.length, limit: 20, consent_at: state.profile.ai_consent_at, grade: 1, subgrade: 2 }),
  set_ai_consent: ({ p_on }) => { state.profile.ai_consent_at = p_on ? new Date().toISOString() : null; return state.profile.ai_consent_at; },
  my_assiduidade: () => ASSID,
  ranking_membros: () => {
    const participa = state.profile.aparece_no_ranking !== false;
    const outros = [["Ana R.", 1, 71], ["Tomás", 2, 64], ["Júlia M.", 1, 58], ["Rafael", 1, 41], ["Cecília B.", 1, 33]];
    const eu = { nome: "Helena", grau: 1, pontos: 47, eu: true };
    const lista = [...outros.map(([nome, grau, pontos]) => ({ nome, grau, pontos, eu: false })), ...(participa ? [eu] : [])]
      .sort((a, b) => b.pontos - a.pontos).map((l, i) => ({ ...l, pos: i + 1 }));
    return { dias: 30, top: lista.slice(0, 5), eu: { pos: participa ? lista.findIndex((l) => l.eu) + 1 : 5, pontos: 47 }, participa, equipe: false };
  },
  delete_my_account: () => { throw new Error("No modo de exemplo a conta não é excluída."); },
  staff_assiduidade: () => ({
    atual: ASSID,
    meses: Array.from({ length: 6 }, (_, i) => ({ mes: daqui(-30 * (5 - i)).slice(0, 7), score: [48, 55, 61, 58, 66, 72][i] })),
    contatos: [{ date: daqui(-20), note: "Conversamos no WhatsApp; voltou a acender a vela." }],
  }),
  staff_assiduidade_listas: () => ({
    cuidar: [
      { id: "s-4", name: "Beatriz Nogueira", grade_level: 2, score: 31, nivel: "esfriando", antes: "regular", motivo: "caiu de faixa", ultimo_contato: null },
      { id: "s-3", name: "Joaquim Teles", grade_level: 0, score: 22, nivel: "esfriando", antes: "esfriando", motivo: "esfriando há 30 dias", ultimo_contato: daqui(-40) },
    ],
    convidar: [{ id: "s-2", name: "Marcos Albuquerque", grade_level: 3, score: 88, sugestao: "padrinho ou madrinha" }],
  }),
  staff_registrar_contato: () => null,
  registrar_acesso: () => null,
  staff_emails: ({ p_busca }) => ({
    resumo: { contas_7d: 363, confirmadas_7d: 339, pendentes: 24, confirmar_min: 0.3, fila: 0, aguardando: 2, erros_7d: 1, enviados_24h: 41, atraso_min: 0.6 },
    pendentes: [["Rafaela Pires", "rafaela@exemplo.org", -0.2, -0.2], ["Otávio Lins", "otavio@exemplo.org", -1, -1], ["(sem nome)", "teste@exemplo.org", -3, -3]]
      .map(([nome, email, c, e], i) => ({ id: `u-${i}`, nome, email, criada: instante(c), enviado: instante(e), acesso_enviado: null })),
    fila: [],
    recentes: [
      { id: "e-1", para: "helena@exemplo.org", nome: "Helena", assunto: "Hoje, às 21h: A Lua de três rostos", tipo: "reuniao:1", criado: instante(-0.01), entregue: instante(-0.0095), tentativas: 0, erro: null, estado: "entregue" },
      { id: "e-2", para: "marcos@exemplo.org", nome: "Marcos", assunto: "Uma nova conversa no seu grau", tipo: "conversa:1", criado: instante(-0.001), entregue: null, tentativas: 1, erro: null, estado: "aguardando" },
      { id: "e-3", para: "errado@exemplo", nome: null, assunto: "Hoje, às 21h: A Lua de três rostos", tipo: "reuniao:2", criado: instante(-0.3), entregue: null, tentativas: 0, erro: '{"message":"Invalid `to` field."}', estado: "erro" },
    ],
    busca: p_busca ? [{ id: "u-0", email: "rafaela@exemplo.org", nome: "Rafaela Pires", criada: instante(-0.2), confirmada: null, ultimo_login: null,
      confirmacao_enviada: instante(-0.2), acesso_enviado: null, emails: [] }] : null,
  }),
  staff_pedir_email_auth: () => 1,
  staff_resultado_pedido: () => ({ pronto: true, ok: true }),
  staff_reenviar_email: () => "e-9",
  staff_atividade: ({ p_dias = 30 }) => {
    const dias = Math.min(90, Math.max(7, p_dias));
    const visto = (d) => (d == null ? null : instante(-d));
    const gente = [
      ["s-0", "Helena Duarte Vasconcelos", "Helena", 1, 0, 26, { oficio: 22, vela: 25, texto: 6, pratica: 18, reuniao: 3, mensagem: 31 }],
      ["s-1", "Ana Clara Ribeiro", null, 1, 1, 21, { oficio: 15, vela: 20, texto: 4, pratica: 9, reuniao: 3, mensagem: 12 }],
      ["s-2", "Marcos Albuquerque", null, 3, 0, 29, { oficio: 27, vela: 29, texto: 8, leitura: 3, pratica: 24, reuniao: 4, mural: 2, encontro: 1 }],
      ["s-4", "Beatriz Nogueira", "Bia", 3, 16, 5, { vela: 4, texto: 1 }],
      ["s-5", "Ícaro Menezes", null, 1, 9, 8, { vela: 7, pratica: 2 }],
      ["s-3", "Joaquim Teles", null, 0, 2, 11, { texto: 3, taro: 2 }],
      ["s-6", "Rita Sampaio", null, 2, null, 0, {}],
    ].map(([id, name, nickname, grade_level, d, dd, feito]) => ({ id, name, nickname, grade_level, nivel: null, avatar_path: null,
      visto: visto(d), dias: dd, feito, atividades: Object.values(feito).reduce((s, v) => s + v, 0) }));
    return {
      dias,
      resumo: { contas: 7, hoje: 2, semana: 4, periodo: 6, sumidos: 2, nunca: 1 },
      por_dia: Array.from({ length: dias }, (_, i) => ({ dia: daqui(i - dias + 1), pessoas: Math.round(118 + 30 * Math.sin(i / 2.3) + i * 0.8 - (i % 7 === 6 ? 25 : 0)) })),
      paginas: [["portal", 141], ["perfil", 96], ["caderno", 64], ["conversa", 52], ["magia", 33], ["leituras", 18]].map(([pagina, pessoas]) => ({ pagina, pessoas })),
      atividades: [["vela", 2210, 131], ["oficio", 1630, 104], ["texto", 410, 187], ["pratica", 980, 88], ["reuniao", 88, 46], ["mensagem", 720, 74], ["padrinho", 41, 38], ["leitura", 120, 64], ["mural", 35, 19], ["taro", 58, 23], ["encontro", 90, 90]]
        .map(([chave, vezes, pessoas]) => ({ chave, vezes, pessoas })),
      pessoas: gente,
    };
  },
  check_coupon: ({ p_code }) => (/^BOLSA/i.test(p_code ?? "") ? 50 : null),
  // Painel da equipe: só o suficiente para ver a lista de membros.
  staff_me: () => ({ roles: ["fundador"], founder_exists: true }),
  staff_pratica_grau0: () => true, staff_set_pratica_grau0: ({ p_on }) => p_on,
  staff_members: () => [
    ["Helena Duarte Vasconcelos", 1, 2, "ativo", "Marcos"], ["Ana Clara Ribeiro", 1, 2, "ativo", "Marcos"], ["Marcos Albuquerque", 3, 1, "ativo", null],
    ["Joaquim Teles", 0, null, null, null], ["Beatriz Nogueira", 2, 3, "inadimplente", "Marcos"], ["Ícaro Menezes", 1, 4, "pendente", null],
  ].map(([name, g, s, sub, pad], i) => ({ id: `s-${i}`, name, email: `${name.split(" ")[0].toLowerCase()}@exemplo.org`, grade_level: g, subgrade: s, subscription: sub, padrinho: pad, created_at: instante(-30 * (i + 1)), avatar_path: null,
    assiduidade_score: [72, 65, 88, 22, 31, 9][i], assiduidade_nivel: ["assíduo", "regular", "assíduo", "esfriando", "esfriando", "ausente"][i] })),
  staff_member: ({ p_id }) => ({ id: p_id, name: "Joaquim Teles", email: "joaquim@exemplo.org", whatsapp: null, member_number: 4, grade_level: 0, subgrade: null,
    grade_since: instante(-40), subscription: null, roles: [], relationships: [], monographs: [], history: [], requirements: null, staff_notes: "", avatar_path: null }),
  staff_set_grade: ({ p_reason }) => { if ((p_reason ?? "").trim().length < 3) throw new Error("Informe o motivo."); return null; },
  staff_set_notes: () => null,
  staff_reviews_queue: () => [], staff_cohorts: () => [{ grade_level: 1, cohort: daqui(-40), membros: [{ id: "s-0", name: "Helena Duarte Vasconcelos" }, { id: "s-1", name: "Ana Clara Ribeiro" }, { id: "s-5", name: "Ícaro Menezes" }] }, { grade_level: 3, cohort: daqui(-130), membros: [{ id: "s-2", name: "Marcos Albuquerque" }, { id: "s-4", name: "Beatriz Nogueira" }] }],
  staff_relations_queue: () => ({ sem_padrinho: [], voluntarios: [] }),
  staff_finance: () => ({ ativos: 312, ativos_pagantes: 298, bolsistas: 14, mensais: 221, anuais: 77, pendentes: 9, cancelados: 41, inadimplentes: 6,
    receita_mes: 8650.4, receita_recorrente: 8525.7,
    por_mes: ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].map((mes, i) => ({ mes, entradas: [18, 25, 31, 44, 58, 12][i], saidas: [2, 4, 3, 6, 5, 1][i] })) }),
  staff_metrics: () => ({ leram_texto_mes: 187, ativos_portal: 290, marcaram_leitura: 164, ultima_quinta: 46, provas_abertas: 4, provas_passa: 27, provas_ainda_nao: 5 }),
  // Fase 3: a pergunta da noite do selo (?selo=1 mostra no portal), a bolsa solidária e a satisfação.
  pergunta_selo: () => (new URLSearchParams(location.search).get("selo") === "1"
    ? { id: "gh-1", grau: state.profile.grade_level, de: Math.max(0, state.profile.grade_level - 1), em: new Date().toISOString() } : null),
  responder_selo: () => null,
  minhas_respostas_selo: () => [{ grau: 1, nota: 9, porque: "O ofício deu ritmo aos meus dias.", em: instante(-40) }],
  minha_bolsa_padrinho: () => ({ afilhados: 4, bolsas: 1 }),
  staff_bolsas_padrinhos: () => [
    { padrinho: "Helena Duarte", grau: 4, afilhados: 5, assinantes: 4, bolsas: [{ cupom: "BOLSA-7F3A2C", usada: true, ativa: true, desde: new Date(Date.now() - 20 * 864e5).toISOString() }] },
    { padrinho: "Tomás Vieira", grau: 3, afilhados: 2, assinantes: 1, bolsas: [] },
  ],
  staff_satisfacao: () => ({ dias: 180, respostas: 23, dispensaram: 4, media: 8.6, nps: 48, promotores: 14, neutros: 6, detratores: 3,
    comentarios: [
      { nota: 10, grau: 2, porque: "A leitura do dia virou o meu ritual da manhã.", em: new Date(Date.now() - 3 * 864e5).toISOString() },
      { nota: 6, grau: 1, porque: "Gostei, mas o horário do encontro é difícil para mim.", em: new Date(Date.now() - 9 * 864e5).toISOString() },
    ] }),
  staff_funil: () => ({
    dias: 90,
    por_origem: [["instagram", 412, 268, 61], ["direto", 133, 70, 22], ["youtube", 58, 35, 11], ["não registrada", 40, 12, 9], ["discord", 21, 15, 6]]
      .map(([origem, cadastros, ativaram_48h, assinaram]) => ({ origem, cadastros, ativaram_48h, assinaram })),
    pct_anual: 26, coorte_2o_mes: 64, retencao_2o_mes: 81, pct_convite: 7, estrela_norte: 143,
    estrela_semanas: [96, 101, 99, 112, 118, 126, 131, 143].map((pessoas, i) => ({ semana: new Date(Date.now() - (7 - i) * 7 * 864e5).toISOString().slice(0, 10), pessoas })),
  }),
  registrar_origem: () => null,
  confirmar_idade: () => new Date().toISOString(),
  push_inscrever: () => null,
  push_cancelar: () => null,
  push_meus_aparelhos: () => [],
  // A mesma forma de buscar_portal(): sem acento, nos graus abertos, nas anotações e no diário.
  buscar_portal: ({ p_termo }) => {
    const norm = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    const termo = norm(p_termo).trim();
    if (termo.length < 3) return [];
    const tem = (...partes) => norm(partes.filter(Boolean).join(" ")).includes(termo);
    const nivelAtual = state.profile.grade_level;
    const todos = [];
    for (let nivel = nivelAtual; nivel >= 0; nivel -= 1) {
      const gc = gradeContent(nivel);
      for (const r of gc.readings) if (tem(r.author, r.title, r.excerpt)) todos.push({ tipo: "leitura", id: r.id, grau: nivel, titulo: r.title, autor: r.author, detalhe: r.excerpt, trava: r.locked, href: nivel === nivelAtual ? `portal.html#leitura-${r.id}` : null });
      for (const t of gc.texts) if (tem(t.code, t.title, t.summary)) todos.push({ tipo: "caderno", id: t.id, grau: nivel, titulo: [t.code, t.title].filter(Boolean).join(" · "), detalhe: t.summary, trava: t.locked, href: !t.locked && t.has_body ? `caderno.html?id=${t.id}` : null });
      for (const l of gc.lessons) if (tem(l.title, l.description)) todos.push({ tipo: "aula", id: l.id, grau: nivel, titulo: l.title, detalhe: l.description, trava: l.locked, href: nivel === nivelAtual ? `portal.html#aula-${l.id}` : null });
    }
    const leituras = gradeContent(1).readings;
    for (const n of state.notes) {
      const r = leituras.find((x) => x.id === n.reading_id);
      if (r && tem(n.body)) todos.push({ tipo: "anotacao", id: n.reading_id, grau: 1, titulo: r.title, autor: r.author, detalhe: n.body, data: n.updated_at, href: `portal.html#nota-${n.reading_id}` });
    }
    for (const j of state.journal) {
      if (tem(j.title, j.body, j.felt, j.intention)) todos.push({ tipo: "diario", id: j.id, grau: j.grade_level, titulo: j.title || "Anotação do diário", detalhe: [j.body, j.felt, j.intention].filter(Boolean).join(" "), data: j.date, href: "perfil.html#diario" });
    }
    return todos;
  },
  staff_team: () => [], staff_audit: () => [],
};

const TABLES = {
  grades: () => GRADES,
  subgrades: () => SUBGRADES,
  meetings: () => MEETINGS,
  member_monographs: () => state.monos,
  journal_entries: () => state.journal,
  reading_progress: () => [],
  reading_notes: () => state.notes,
  journal_analyses: () => state.analyses,
  presencas: () => state.presencas,
  meeting_presence: () => state.encontros,
  readings: () => gradeContent(1).readings.map((r) => ({ grade_level: 1, ...r })),
  reunioes: () => REUNIOES.map((r) => ({ id: r.id, starts_at: r.quando, title: r.titulo, description: r.resumo, leitura: r.leitura, reading_id: r.texto?.id ?? null, perguntas: r.perguntas, link: r.link })),
};

/** Consulta encadeável no formato do supabase-js; resolve com { data, error }. */
function query(table) {
  let rows = (TABLES[table] ?? (() => []))().slice();
  let op = "select", payload = null, single = false;
  const filters = [];
  const b = {
    select() { return b; },
    order(col, o = {}) { rows.sort((x, y) => (x[col] > y[col] ? 1 : -1) * (o.ascending === false ? -1 : 1)); return b; },
    gte(col, v) { filters.push((r) => r[col] >= v); return b; },
    lte(col, v) { filters.push((r) => r[col] <= v); return b; },
    eq(col, v) { filters.push((r) => r[col] === v || String(r[col]) === String(v)); return b; },
    in(col, vs) { filters.push((r) => vs.includes(r[col])); return b; },
    limit(n) { b._limit = n; return b; },
    maybeSingle() { single = true; return b; },
    single() { single = true; return b; },
    insert(row) { op = "insert"; payload = row; return b; },
    upsert(row, opts = {}) {
      const list = TABLES[table]?.();
      const chaves = opts.onConflict ? opts.onConflict.split(",") : null;
      for (const r of [].concat(row)) {
        const i = list?.findIndex((x) => (chaves ? chaves.every((k) => x[k] === r[k])
          : x.reading_id === r.reading_id && (!r.profile_id || !x.profile_id || x.profile_id === r.profile_id))) ?? -1;
        if (list && i >= 0) list.splice(i, 1);
      }
      op = "insert"; payload = row; return b;
    },
    neq(col, v) { filters.push((r) => r[col] !== v); return b; },
    is(col, v) { filters.push((r) => (r[col] ?? null) === v); return b; },
    update(row) { op = "update"; payload = row; return b; },
    delete() { op = "delete"; return b; },
    then(resolve, reject) {
      try {
        const list = TABLES[table] ? TABLES[table]() : null;
        if (op === "insert" && list && Array.isArray(payload)) {
          for (const p of payload) list.unshift({ ...p });
          return Promise.resolve({ data: payload, error: null }).then(resolve, reject);
        }
        if (op === "insert" && list) {
          const r = { id: `n-${Date.now()}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...payload };
          if (table === "member_monographs" && r.status === "enviada") r.submitted_at = r.updated_at;
          list.unshift(r);
          return Promise.resolve({ data: r, error: null }).then(resolve, reject);
        }
        let data = rows.filter((r) => filters.every((f) => f(r)));
        if (op === "update") {
          if (table === "profiles") Object.assign(state.profile, payload);
          for (const r of (list ?? []).filter((r) => filters.every((f) => f(r)))) {
            Object.assign(r, payload, { updated_at: new Date().toISOString() });
            if (payload.status === "enviada") r.submitted_at = r.updated_at;
          }
        } else if (op === "delete" && list) {
          for (const r of data) list.splice(list.indexOf(r), 1);
        }
        if (b._limit) data = data.slice(0, b._limit);
        return Promise.resolve({ data: single ? (data[0] ?? null) : data, error: null }).then(resolve, reject);
      } catch (e) { return Promise.resolve({ data: null, error: e }).then(resolve, reject); }
    },
  };
  return b;
}

export function mockClient() {
  // Links internos continuam no modo de exemplo.
  document.addEventListener("click", (e) => {
    const a = e.target.closest?.("a[href]");
    if (!a) return;
    const url = new URL(a.getAttribute("href"), location.href);
    // Sem o Netlify, os endereços do Mercado viram mercado.html?v=... e ?banca=...
    const m = url.origin === location.origin && url.pathname.match(/^\/(mercado|banca|vender)(?:\/([a-z0-9-]+))?$/);
    if (m) {
      url.pathname = m[1] === "vender" ? "/minha-banca.html" : "/mercado.html";
      if (m[1] === "vender") url.searchParams.set("nova", "1");
      if (m[2]) url.searchParams.set(m[1] === "banca" ? "banca" : "v", m[2]);
    }
    if (url.origin === location.origin && /\.html$/.test(url.pathname) && !url.searchParams.has("mock")) {
      url.searchParams.set("mock", "1");
      const grau = new URLSearchParams(location.search).get("grau");
      if (grau !== null) url.searchParams.set("grau", grau);
      a.href = (m ? url.pathname : url.pathname.split("/").pop()) + url.search + url.hash;
    }
  }, true);
  const aviso = () => document.body.append(Object.assign(document.createElement("p"), { className: "aviso-mock", textContent: "Dados de exemplo" }));
  if (document.body) aviso(); else document.addEventListener("DOMContentLoaded", aviso);

  // Páginas de assinatura: quem ainda não assina; o pagamento "cai" aos poucos.
  const pagina = location.pathname.split("/").pop();
  if (pagina === "assinar.html") Object.assign(state.profile, { grade_level: 0, subscribed: false, subscription: null });
  // ?mock=1&grau=0 mostra a conta de quem ainda não passou pela Porta de Prata.
  // Com a prática liberada para o Grau 0 (chave do painel); ?pratica=0 mostra o Grau 0 sem ela.
  if (new URLSearchParams(location.search).get("grau") === "0") Object.assign(state.profile, { grade_level: 0, subgrade: null, pratica: new URLSearchParams(location.search).get("pratica") !== "0" });
  // ?mock=1&assina=0 mostra a conta de quem ainda não assina (convite para o grupo dos assinantes).
  if (new URLSearchParams(location.search).get("assina") === "0") Object.assign(state.profile, { subscribed: false, subscription: null });
  // assinar.html?mock=1&apoiador=1 mostra o plano apoiador, como com planoApoiador: true no config.js.
  if (new URLSearchParams(location.search).get("apoiador") === "1") window.AGORA_CONFIG.planoApoiador = true;
  // assinar.html?mock=1&planolivro=1 mostra o plano anual com o livro impresso, como com planoLivro: true.
  if (new URLSearchParams(location.search).get("planolivro") === "1") window.AGORA_CONFIG.planoLivro = true;
  if (pagina === "pagamento.html") {
    let n = 0;
    const final = state.profile.subscription;
    RPC.my_profile = () => {
      n += 1;
      return { ...state.profile, subscribed: n >= 3,
        subscription: { ...final, status: n >= 2 ? "ativo" : "pendente", last_charge_at: n >= 2 ? final.joined_at : null, welcome_sent_at: n >= 4 ? final.welcome_sent_at : null } };
    };
  }

  const q = new URLSearchParams(location.search);
  instalarOficio({ RPC, TABLES, state, hojeISO, q });
  instalarAssinantes({ RPC, TABLES, state, hojeISO, q });
  instalarSocial({ RPC, TABLES, state, hojeISO, q });
  instalarCursos({ RPC, TABLES, state, hojeISO, q });
  instalarMercado({ RPC });
  // entrar.html?mock=1&fila=1: o teto de e-mails foi atingido e o cadastro vai para a fila (a posição cai a cada consulta).
  // Conta recém-criada: mostra a apresentação e os primeiros passos (js/jornada.js).
  if (q.has("novo")) state.profile.created_at = instante(0);
  if (q.has("fila")) {
    let pos = 37;
    const lugar = () => ({ posicao: pos, total: 52, minutos: Math.ceil(pos / 2) * 5, enviado: pos === 0, assinou: false, email: "voce@exemplo.com" });
    RPC.fila_cadastro_status = () => ({ aguardando: 51, livre: false });
    RPC.entrar_na_fila = () => ({ ...lugar(), token: "00000000-0000-4000-8000-000000000000" });
    RPC.posicao_na_fila = () => { pos = Math.max(0, pos - 1 - (pos % 3 === 0 ? 1 : 0)); return lugar(); };
  }
  // entrar.html?mock=1&criar=1: a pessoa abriu o link da fila e precisa escolher a senha.
  const session = { user: { id: ME, email: state.profile.email, user_metadata: { trocar_senha: q.has("senha"), criar_senha: q.has("criar") } }, access_token: "mock" };
  return {
    auth: {
      getSession: async () => ({ data: { session: (pagina === "entrar.html" && !q.has("criar")) || (pagina === "assinar.html" && q.has("fila")) ? null : session } }),
      getUser: async () => ({ data: { user: session.user } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { location.href = "index.html"; return { error: null }; },
      signInWithPassword: async () => ({ data: { session }, error: null }),
      signUp: async () => ({ data: { session }, error: null }),
      resetPasswordForEmail: async () => ({ error: null }),
      updateUser: async () => ({ error: null }),
    },
    // Sem Realtime no exemplo: a conversa relê sozinha de tempos em tempos.
    channel: () => { const c = { on: () => c, subscribe: () => c, unsubscribe() {} }; return c; },
    removeChannel: async (c) => { c?._fechar?.(); return "ok"; },
    realtime: { setAuth: () => {} },
    rpc: async (name, args = {}) => {
      const fn = RPC[name];
      if (!fn) return { data: null, error: null };
      try { return { data: structuredClone((await fn(args)) ?? null), error: null }; } catch (e) { return { data: null, error: e }; }
    },
    from: (table) => query(table),
    storage: {
      from: () => ({
        // O manual de exemplo vem de conteudo/ (fora do git), se existir na máquina.
        createSignedUrl: async (caminho) => ({ data: { signedUrl: caminho?.startsWith("manual/") ? `conteudo/${caminho}` : "img/gravuras/lua.webp" }, error: null }),
        upload: async () => ({ data: {}, error: null }),
        remove: async () => ({ data: {}, error: null }),
        list: async () => ({ data: [], error: null }),
      }),
    },
  };
}
