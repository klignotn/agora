// As 8 etapas da prática do Grau I, copiadas da aba "Práticas do Grau I" do documento "Ofício diário da Ágora".
// Fonte única para a migração 20261201000100_praticas_grau1.sql (gerada por scripts/oficio/gerar.ts).
// Não alterar os textos. Abertura, Fechamento, Fixação e Imagem sem texto próprio recebem o texto da moldura.
export type Passo = { titulo: string; segundos: number; texto: string; sigilo?: boolean };
export type Etapa = {
  position: number; subgrade_position: number; title: string; text_base: string;
  duration_min: number; question: string; steps: Passo[];
};

export const MOLDURA = {
  introducao: "São oito sessões curtas de hermetismo básico, de 5 a 20 minutos, que crescem uma sobre a outra. Cada passo tem o seu tempo, e o portal toca um sino suave na troca de passo. Se um passo não couber no tempo, siga com o sino: não há erro. A respiração é sempre natural, e a etapa seguinte só abre depois de sete sessões feitas.",
  abertura: "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\"",
  fechamento: "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia.",
  fixacao: "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  imagem: "Em seguida, de olhos fechados, sustente a imagem que ficou na vista. Quando ela sumir, repita por dentro: themélios.",
};

const abertura = (): Passo => ({ titulo: "Abertura", segundos: 60, texto: MOLDURA.abertura });
const fechamento = (extra = ""): Passo => ({ titulo: "Fechamento", segundos: 60, texto: extra ? `${MOLDURA.fechamento} ${extra}` : MOLDURA.fechamento });
const fixacao = (segundos: number, texto = MOLDURA.fixacao, titulo = "Fixação"): Passo => ({ titulo, segundos, texto, sigilo: true });
const imagem = (segundos: number, texto = MOLDURA.imagem): Passo => ({ titulo: "Imagem", segundos, texto, sigilo: true });
const passo = (titulo: string, segundos: number, texto: string): Passo => ({ titulo, segundos, texto });

export const ETAPAS: Etapa[] = [
  {
    position: 1, subgrade_position: 1, title: "Conter os sentidos", duration_min: 5,
    text_base: "A primeira coisa que Hermes faz, antes de qualquer visão, é recolher os sentidos. Esta etapa ensina só isso: ficar.",
    question: "O que me distraiu hoje?",
    steps: [
      abertura(),
      passo("Leitura", 20, "\"Certa vez, quando o meu pensamento subiu muito alto, os meus sentidos do corpo estavam contidos, como os de quem pesa de sono.\" (Poimandres 1)"),
      passo("Respirações contadas", 40, "Conte dez respirações naturais, de um a dez. Se perder a conta, recomece do um, sem pressa."),
      fixacao(90, "Olhar no centro do sigilo, sem desviar."),
      imagem(30, "Olhos fechados, sustentando a imagem do sigilo. Quando sumir: themélios."),
      fechamento(),
    ],
  },
  {
    position: 2, subgrade_position: 1, title: "A Cratera", duration_min: 7,
    text_base: "No Corpus Hermeticum IV, Deus envia aos homens uma cratera cheia de Intelecto e manda que mergulhem nela. Lúcio, em Apuleio, mergulha a cabeça sete vezes no mar. Esta etapa junta os dois gestos. Tenha à mão uma tigela com água limpa.",
    question: "O que lavei hoje?",
    steps: [
      abertura(),
      passo("Leitura", 20, "\"Mergulha nesta cratera, tu que podes; tu que sabes para que vieste a ser.\" (Corpus Hermeticum IV.4)"),
      passo("Ablúção", 100, "Molhe as mãos na tigela e passe-as no rosto sete vezes, contando em silêncio. A cada vez, entregue à água uma coisa que você deixa na porta. Seque o rosto."),
      fixacao(150, "Olhar no centro do sigilo. Sinta o rosto fresco como sinal de que a passagem foi feita."),
      imagem(30, "Olhos fechados, sustentando a imagem. Quando sumir: themélios."),
      fechamento("Ao terminar, despeje a água da tigela na terra ou na pia."),
    ],
  },
  {
    position: 3, subgrade_position: 2, title: "Devolver", duration_min: 10,
    text_base: "No Poimandres, a alma devolve ao céu da Lua a força de crescer e minguar. Nos Versos Áureos, ninguém dorme sem repassar o dia. Esta etapa é melhor feita à noite.",
    question: "O que cresceu e o que minguou hoje?",
    steps: [
      abertura(),
      passo("Leitura", 20, "\"Ao primeiro céu, a alma entrega a força de crescer e minguar.\" (Poimandres 25)"),
      fixacao(180),
      passo("Exame", 180, "Olhos fechados, repasse o dia do fim para o começo, como quem rebobina. Faça as três perguntas: em que falhei? O que fiz? Que dever deixei de cumprir? Pelo que fez mal, repreenda-se sem crueldade; pelo que fez bem, alegre-se."),
      passo("Devolver", 100, "Escolha uma coisa que cresceu e uma que minguou hoje: um humor, um desejo, uma preguiça. Imagine a Lua acima de você e, a cada expiração natural, entregue a ela esse vaivém, até que fique em você só o que é firme. Diga por dentro: themélios."),
      fechamento(),
    ],
  },
  {
    position: 4, subgrade_position: 2, title: "A palavra recebida", duration_min: 10,
    text_base: "A tradição chega primeiro como palavra dita. Nesta etapa, a voz entra na prática, com os hinos lidos no Caderno I.1.",
    question: "O que recebi hoje sem pedir?",
    steps: [
      abertura(),
      passo("Recitação", 150, "Recite em voz baixa, devagar, três vezes: \"Salve, deusa de braços brancos, divina Selene, benevolente rainha de belos cabelos.\" Depois, as palavras de Ártemis: \"Às cidades descerei raramente, só quando me chamarem em socorro.\" Deixe as palavras soarem no peito, não na garganta."),
      passo("Silêncio", 60, "Escute o que restou das palavras no ar e em você."),
      fixacao(210, "Olhar no centro do sigilo, entoando por dentro a palavra do selo no ritmo natural da respiração: thé-me ao inspirar, li-os ao expirar.", "Fixação com a palavra"),
      imagem(60),
      fechamento(),
    ],
  },
  {
    position: 5, subgrade_position: 3, title: "Em cima e embaixo", duration_min: 15,
    text_base: "A primeira lei da Tábua de Esmeralda é a correspondência. Nesta etapa, o céu de fora vira espelho do de dentro.",
    question: "O que em mim está como a Lua de hoje?",
    steps: [
      abertura(),
      passo("Observação", 240, "Vá até a janela ou para fora e procure a Lua. Anote a fase, a hora e onde ela está. Se ela não estiver visível, olhe o céu como estiver e consulte no portal a fase de hoje."),
      passo("Leitura", 30, "\"O que está embaixo é como o que está em cima, e o que está em cima é como o que está embaixo.\" (Tábua de Esmeralda)"),
      passo("Correspondência", 240, "De volta ao lugar da prática, olhos fechados, percorra o corpo dos pés à cabeça e procure nele a fase da Lua de hoje: o que em você está cheio, o que está crescendo, o que está minguando, o que está escuro. Não mude nada: só reconheça."),
      fixacao(210),
      imagem(60),
      fechamento(),
    ],
  },
  {
    position: 6, subgrade_position: 3, title: "A ordem visível", duration_min: 15,
    text_base: "O quinto tratado do Corpus Hermeticum diz que Deus, invisível, é também o mais visível, porque se mostra na ordem do cosmos. Esta etapa é um exercício de ver essa ordem.",
    question: "Onde vi ordem hoje?",
    steps: [
      abertura(),
      passo("Leitura", 30, "\"Ele é invisível e é o mais visível de todos: tu o vês pela ordem do cosmos.\" (Corpus Hermeticum V, paráfrase)"),
      passo("Contemplação", 420, "Na janela ou ao ar livre, olhe sem pressa o que está diante de você: o céu, uma árvore, a rua. Nomeie em silêncio três ciclos que acontecem agora (a noite que avança, a sua respiração, a estação do ano) e três proporções que você vê (a forma de uma folha, o espaço entre as coisas, a curva do horizonte). Depois, apenas olhe."),
      fixacao(270),
      imagem(60),
      fechamento(),
    ],
  },
  {
    position: 7, subgrade_position: 4, title: "Crescer até o cosmos", duration_min: 20,
    text_base: "O exercício hermético clássico do Corpus Hermeticum XI: para compreender o que é imenso, a mente precisa se fazer imensa. Depois desta etapa, faça o fechamento com calma; se precisar, coma algo leve.",
    question: "O que ficou pequeno quando eu cresci?",
    steps: [
      abertura(),
      passo("Leitura", 40, "\"Faz-te crescer até uma grandeza sem medida, salta para fora de todo corpo, ultrapassa todo tempo, torna-te eternidade, e compreenderás Deus.\" (Corpus Hermeticum XI.20)"),
      fixacao(240),
      passo("Expansão", 600, "Olhos fechados, sinta o corpo inteiro, sentado. Deixe a sua presença crescer devagar: ela enche o quarto; depois a casa; a rua; a cidade; o país. Continue: a Terra inteira está dentro de você, girando. Passe pela Lua, pelos planetas, pelo Sol, até as estrelas fixas. Por fim, deixe crescer também no tempo: o que já foi e o que ainda vai ser estão presentes ao mesmo tempo. Não force as imagens: se uma não vier, siga para a próxima."),
      passo("Sustentar", 120, "Fique nessa grandeza, em silêncio, sem pensar em nada."),
      passo("Volta", 80, "Volte pelo mesmo caminho, sem pular nenhum degrau: as estrelas, o Sol, a Lua, a Terra, o país, a cidade, a casa, o quarto, o corpo. Sinta o peso do corpo e os pés no chão."),
      fechamento(),
    ],
  },
  {
    position: 8, subgrade_position: 4, title: "A subida", duration_min: 20,
    text_base: "A última etapa do grau junta o Sonho de Cipião e o Poimandres: a subida até o primeiro céu e a entrega do que pertence à Lua. É a preparação para a noite do segundo selo, em 20 de março de 2027.",
    question: "O que eu deixo no primeiro céu?",
    steps: [
      abertura(),
      passo("Leitura", 60, "\"Abaixo da Lua, nada há que não seja mortal e passageiro, exceto as almas. Acima da Lua, tudo é eterno.\" (Sonho de Cipião 17) E: \"Ao primeiro céu, a alma entrega a força de crescer e minguar.\" (Poimandres 25)"),
      fixacao(240),
      passo("Subida", 300, "Olhos fechados, veja-se subindo devagar: acima da casa, das nuvens, do ar, até que o céu escurece e a Lua aparece grande e prateada diante de você. Pare diante dela."),
      passo("Entrega", 180, "Entregue à Lua a força de crescer e minguar: tudo o que em você vai e volta sem firmeza. Veja isso deixando você como uma maré que recua. Diga por dentro: themélios. Sinta o que fica, firme como pedra de fundação."),
      passo("A Terra vista do alto", 120, "Do alto da Lua, olhe para baixo e veja a Terra pequena, como Cipião a viu. Fique em silêncio e escute: os antigos diziam que daqui se ouve a música das esferas."),
      passo("Descida", 180, "Desça devagar pelo mesmo caminho: o ar, as nuvens, a cidade, a casa, o corpo. Sinta os pés no chão e as mãos sobre as pernas."),
      fechamento(),
    ],
  },
];
