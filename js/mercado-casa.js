// @ts-check
// O que a banca da casa (/banca/agora) mostra: o que a Ágora já oferece no site, com os links de sempre.
// Só dados; a tela é montada por mercado-vistas.js. Os preços são conferidos por _shared/precos_test.ts.

/** A primeira oferta abre a vitrine, em destaque. */
export const OFERTAS = [
  { arte: "agora-escada", cor: "#2B2C63", titulo: "A escada dos oito graus", texto: "Do Grau II em diante: cadernos, textos da lua cheia, aulas, o rito do mês e o grupo dos assinantes.",
    preco: "R$ 29,90", periodo: "por mês", ou: "ou R$ 299 por ano, com dois meses de graça", botao: "Assinar", link: "/assinar.html?plano=mensal" },
  { arte: "agora-porta", cor: "#33506B", titulo: "Comece de graça", texto: "Os graus 0 e I, com as leituras, o ofício diário e a reunião de quinta.", preco: "R$ 0", periodo: "", botao: "Criar conta grátis", link: "/entrar.html#cadastro" },
  { arte: "agora-roda-mensal", cor: "#1F5A52", titulo: "O Círculo", texto: "Roda mensal com a equipe e devolutiva escrita da monografia.", preco: "R$ 79,90", periodo: "por mês", botao: "Entrar no Círculo", link: "/assinar.html?plano=circulo" },
  { arte: "agora-presente", cor: "#6B2440", titulo: "Dar de presente", texto: "Uma compra só, sem renovação. Quem recebe resgata com um código.", preco: "De 1 mês a 1 ano", periodo: "", botao: "Escolher o presente", link: "/presente.html" },
];

/** Os oito graus, na ordem da subida: [número, nome, tema, medalha em img/mercado/grau-*.webp]. */
export const GRAUS = [
  ["I", "Lua", "Mito e narrativa", "lua"], ["II", "Mercúrio", "Leitura crítica de fontes", "mercurio"], ["III", "Vênus", "Amor e amizade", "venus"], ["IV", "Sol", "Conhecimento de si", "sol"],
  ["V", "Marte", "Ética e disciplina", "marte"], ["VI", "Júpiter", "Dádiva e vida em comum", "jupiter"], ["VII", "Saturno", "Silêncio, morte e crítica", "saturno"], ["VIII", "Oitava", "Síntese", "oitava"],
];

/** As ferramentas abertas a todos: [nome, o que é, link]. */
export const FERRAMENTAS = [
  ["Horas planetárias", "As horas de cada planeta, hoje, onde você está.", "/horas-planetarias.html"], ["Leitura do dia", "Um trecho das fontes, escolhido para hoje.", "/leitura-do-dia.html"],
  ["Gerador de sigilo", "Uma intenção escrita vira sigilo.", "/sigilo.html"], ["Glossário", "Graus, selos, ofício, lunação.", "/glossario.html"],
];

/** Quem responde pela banca: os mesmos dados do rodapé do site. */
export const EMPRESA = { nome: "Iuri Piragibe Comunicação e Audiovisual Ltda.", cnpj: "68.595.950/0001-40" };
