// As 28 leituras da 1ª lunação (24/12/2026 a 20/01/2027), copiadas do documento "Ofício diário da Ágora".
// Fonte única para a migração 20261201000000_leituras_lunacao_1.sql e para o modelo leituras-lunacao-1.csv
// (gerados por scripts/oficio/gerar.ts). Não alterar os textos.
export type Leitura = { date: string; planet: string; kind: string; title: string; context: string; body: string; source: string };

const p = (...par: string[]) => par.join("\n\n");

export const LEITURAS: Leitura[] = [
  // Semana 1 · 24 a 30 de dezembro
  {
    date: "2026-12-24", planet: "jupiter", kind: "dia", title: "Põe a mão no hoje",
    context: "Sêneca, filósofo estóico romano, escreveu no fim da vida 124 cartas ao amigo Lucílio. Esta é a primeira delas, e abre o nosso ofício.",
    body: p(
      "Faz assim, meu Lucílio: reivindica-te para ti mesmo. O tempo que até agora te era tomado, roubado ou que simplesmente te escapava, recolhe-o e guarda-o. Convence-te de que é como te escrevo: certas horas nos são arrancadas, outras desviadas, outras escorrem. Mas a perda mais vergonhosa é a que vem da negligência.",
      "Que homem me mostrarás que dê algum preço ao tempo, que dê valor ao dia, que entenda que morre um pouco a cada dia? Nisto nos enganamos: olhamos a morte à nossa frente, mas grande parte dela já passou. Tudo o que da vida ficou para trás, a morte já o tem.",
      "Faz, pois, meu Lucílio, o que me escreves que fazes: abraça todas as horas. Assim dependerás menos do amanhã, se puseres a mão no hoje. Enquanto se adia, a vida passa. Tudo, Lucílio, é alheio; só o tempo é nosso.",
    ),
    source: "Sêneca, Cartas a Lucílio, carta 1, 1–3.",
  },
  {
    date: "2026-12-25", planet: "venus", kind: "dia", title: "O maior deles é o amor",
    context: "Paulo de Tarso escreveu esta carta à comunidade cristã de Corinto por volta do ano 55. Corinto era a cidade do grande templo de Afrodite.",
    body: p(
      "Ainda que eu fale as línguas dos homens e dos anjos, se não tiver amor, sou bronze que soa ou címbalo que retine. Ainda que eu tenha o dom da profecia e conheça todos os mistérios e toda a ciência, ainda que eu tenha toda a fé, a ponto de transportar montanhas, se não tiver amor, nada sou.",
      "O amor é paciente, o amor é bondoso. Não tem inveja, não se vangloria, não se incha de orgulho. Não é inconveniente, não busca o seu próprio interesse, não se irrita, não guarda rancor. Não se alegra com a injustiça, mas se alegra com a verdade. Tudo desculpa, tudo crê, tudo espera, tudo suporta. O amor nunca passa.",
      "Agora vemos como num espelho, em enigma; então veremos face a face. Agora conheço em parte; então conhecerei como também sou conhecido. Agora permanecem a fé, a esperança e o amor, estes três. Mas o maior deles é o amor.",
    ),
    source: "Primeira Carta aos Coríntios 13, 1–7 e 12–13.",
  },
  {
    date: "2026-12-26", planet: "saturno", kind: "dia", title: "Há tempo para tudo",
    context: "O Eclesiastes, ou Qohélet, é um livro de sabedoria da Bíblia hebraica, provavelmente do século III a.C. Seu tema é o tempo e o limite de tudo o que é humano.",
    body: p(
      "Tudo tem a sua hora, e há um tempo para cada coisa debaixo do céu.",
      "Tempo de nascer e tempo de morrer. Tempo de plantar e tempo de arrancar o que se plantou. Tempo de matar e tempo de curar. Tempo de derrubar e tempo de construir. Tempo de chorar e tempo de rir. Tempo de prantear e tempo de dançar. Tempo de espalhar pedras e tempo de juntá-las. Tempo de abraçar e tempo de se afastar do abraço. Tempo de buscar e tempo de perder. Tempo de guardar e tempo de jogar fora. Tempo de rasgar e tempo de costurar. Tempo de calar e tempo de falar. Tempo de amar e tempo de odiar. Tempo de guerra e tempo de paz.",
      "Ele fez tudo belo no seu tempo, e pôs a eternidade no coração do homem, sem que o homem possa compreender a obra que Deus fez do começo ao fim.",
    ),
    source: "Eclesiastes 3, 1–8 e 11.",
  },
  {
    date: "2026-12-27", planet: "sol", kind: "dia", title: "O Sol, filho do Bem",
    context: "Na República de Platão, Sócrates tenta explicar a Gláucon o que é o Bem. Como não consegue dizê-lo diretamente, fala do \"filho\" do Bem: o Sol.",
    body: p(
      "— Entre os deuses do céu, qual é o senhor que faz a nossa vista ver do melhor modo e as coisas visíveis serem vistas?",
      "— O mesmo que tu e todos chamam: é o Sol.",
      "— O olho não é o Sol, mas é, de todos os órgãos dos sentidos, o mais parecido com o Sol. Pois bem: é a isso que chamo o filho do Bem, que o Bem gerou semelhante a si. O que o Bem é no mundo inteligível, em relação à inteligência e ao que se pensa, isso o Sol é no mundo visível, em relação à vista e ao que se vê.",
      "Quando os olhos se voltam para as coisas iluminadas pela luz da noite, enxergam mal, como se fossem cegos. Quando se voltam para o que o Sol ilumina, veem com clareza. Assim também a alma: quando se fixa no que a verdade e o ser iluminam, compreende; quando se volta para o que nasce e morre, só tem opiniões e parece não ter inteligência.",
      "O Sol dá às coisas visíveis não só o poder de serem vistas, mas também o nascimento, o crescimento e o alimento, sem ser ele mesmo nascimento. Do mesmo modo, o Bem dá ao que se conhece não só o ser conhecido, mas o próprio ser, e ainda está além do ser, em dignidade e em poder.",
    ),
    source: "Platão, República VI, 508a–509b (trechos).",
  },
  {
    date: "2026-12-28", planet: "lua", kind: "dia", title: "A lua que faz crescer e minguar",
    context: "No romance de Apuleio, do século II, Lúcio vive há meses no corpo de um asno. Uma noite, numa praia perto de Corinto, ele acorda diante da lua cheia.",
    body: p(
      "Por volta da primeira vigília da noite, acordei num sobressalto e vi a lua cheia, branca demais, que acabava de sair das ondas do mar. Diante do silêncio e da solidão da noite escura, compreendi que aquela deusa soberana governa com majestade; que todas as coisas humanas são regidas pela sua providência; que não só os animais mansos e os selvagens, mas até as coisas sem alma ganham vida pela força divina da sua luz; e que os próprios corpos, na terra, no céu e no mar, ora crescem com o seu crescer, ora diminuem com o seu minguar.",
      "Então, como se a sorte, cansada de tantas desgraças, me oferecesse enfim uma esperança, ainda que tarde, decidi suplicar à deusa presente. Sacudi de mim toda preguiça, levantei-me alegre e, querendo me purificar, entrei no mar e mergulhei a cabeça sete vezes, porque o divino Pitágoras ensinou que esse número é o mais próprio dos ritos sagrados. E, com o rosto banhado em lágrimas, comecei a rezar.",
    ),
    source: "Apuleio, Metamorfoses (O Asno de Ouro), XI.1. No PDF da Ágora: Décimo primeiro livro, Capítulo I.",
  },
  {
    date: "2026-12-29", planet: "marte", kind: "dia", title: "A guerra, o arco e a lira",
    context: "Heráclito viveu em Éfeso por volta de 500 a.C. e, segundo a tradição, depositou o seu livro no templo de Ártemis. Do livro restam só frases soltas, citadas por outros autores.",
    body: p(
      "A guerra é pai de todas as coisas e rei de todas. A uns revela como deuses, a outros como homens; a uns faz escravos, a outros livres.",
      "É preciso saber que a guerra é comum, que a justiça é discórdia, e que tudo acontece pela discórdia e pela necessidade.",
      "O que se opõe converge, e das diferenças nasce a mais bela harmonia.",
      "Não compreendem como o que diverge concorda consigo mesmo: harmonia de tensões opostas, como a do arco e a da lira.",
      "O nome do arco é vida; a sua obra, morte.",
    ),
    source: "Heráclito, fragmentos B53, B80, B8, B51 e B48 (numeração de Diels-Kranz). Em grego, \"arco\" (biós) e \"vida\" (bíos) são quase a mesma palavra.",
  },
  {
    date: "2026-12-30", planet: "mercurio", kind: "dia", title: "A Tábua de Esmeralda",
    context: "O texto mais citado do hermetismo. Atribuído a Hermes Trismegisto, chegou à Europa em latim no século XII, a partir de fontes árabes. É curto o bastante para ser lido inteiro.",
    body: p(
      "Verdadeiro, sem mentira, certo e verdadíssimo.",
      "O que está embaixo é como o que está em cima, e o que está em cima é como o que está embaixo, para realizar os milagres de uma só coisa. E assim como todas as coisas vieram do Um, pela meditação do Um, assim todas as coisas nasceram dessa coisa única, por adaptação.",
      "O seu pai é o Sol, a sua mãe é a Lua. O vento a carregou no ventre, a Terra é a sua ama. Ela é o pai de toda perfeição do mundo inteiro. A sua força é inteira se for convertida em terra.",
      "Separarás a terra do fogo, o sutil do espesso, com doçura e com grande engenho. Ela sobe da terra ao céu, desce de novo à terra e recebe a força das coisas de cima e das de baixo. Assim terás a glória do mundo inteiro, e toda obscuridade fugirá de ti.",
      "É a força forte de toda força, porque vencerá toda coisa sutil e penetrará toda coisa sólida. Assim foi criado o mundo. Daqui virão adaptações admiráveis, cujo modo está aqui. Por isso fui chamado Hermes Trismegisto, pois tenho as três partes da filosofia do mundo inteiro. Está completo o que eu disse da obra do Sol.",
    ),
    source: "Tábua de Esmeralda, versão latina medieval, inteira.",
  },
  // Semana 2 · 31 de dezembro a 6 de janeiro
  {
    date: "2026-12-31", planet: "jupiter", kind: "dia", title: "O que recebi de cada um",
    context: "O imperador Marco Aurélio escreveu as Meditações para si mesmo, em grego, durante as campanhas militares. O primeiro livro é uma lista de gratidão. Um bom texto para o último dia do ano.",
    body: p(
      "De meu avô Vero: o bom caráter e a serenidade.",
      "Da fama e da lembrança de meu pai: a modéstia e a firmeza.",
      "De minha mãe: a devoção e a generosidade; abster-se não só de fazer o mal, mas até de pensá-lo; e a simplicidade no viver, longe do modo de vida dos ricos.",
      "De meu bisavô: não ter frequentado as escolas públicas, ter tido bons mestres em casa e ter aprendido que nisso se deve gastar sem medida.",
      "Dos deuses: ter tido bons avós, bons pais, uma boa irmã, bons mestres, bons familiares, parentes e amigos, quase todos bons. E não ter caído em falta com nenhum deles, embora tivesse a disposição para isso: foi a bondade dos deuses que não deixou acontecer a ocasião.",
    ),
    source: "Marco Aurélio, Meditações, I.1–4 e I.17 (início). Experimente escrever no diário a sua própria lista do ano.",
  },
  {
    date: "2027-01-01", planet: "venus", kind: "dia", title: "Mãe de tudo o que nasce",
    context: "Lucrécio, poeta romano do século I a.C., abriu o seu grande poema sobre a natureza com uma invocação a Vênus, a força que faz todas as coisas nascerem. Um começo de ano.",
    body: p(
      "Mãe dos descendentes de Eneias, prazer dos homens e dos deuses, Vênus que nutre: sob os astros que deslizam no céu, tu povoas o mar que leva os navios e as terras que dão frutos. Por ti toda espécie de ser vivo é concebida e, nascida, contempla a luz do sol.",
      "De ti, deusa, fogem os ventos; de ti e da tua chegada fogem as nuvens do céu. Para ti a terra engenhosa faz brotar flores suaves, para ti sorriem as águas do mar, e o céu sereno brilha com uma luz derramada.",
      "Assim que se mostra a face primaveril do dia e o vento fecundo se solta, as aves do ar são as primeiras a anunciar-te, tocadas no coração pela tua força. Depois os rebanhos saltam pelos pastos alegres e atravessam a nado os rios rápidos, e, presos pelo teu encanto, te seguem com desejo aonde quer que os leves. Enfim, pelos mares, pelos montes, pelos rios que arrastam tudo, pelas casas frondosas das aves e pelos campos verdes, tu derramas em todos os peitos o doce amor e fazes com que, desejando, perpetuem as gerações, cada um segundo a sua espécie.",
    ),
    source: "Lucrécio, Sobre a natureza das coisas, I.1–20.",
  },
  {
    date: "2027-01-02", planet: "saturno", kind: "dia", title: "A vida não é curta",
    context: "Sêneca de novo, agora num pequeno tratado dedicado ao amigo Paulino. O ano novo é um bom dia para fazer as contas com o tempo.",
    body: p(
      "Não é que tenhamos pouco tempo: é que perdemos muito. A vida é longa o bastante, e nos foi dada com generosidade para realizar as maiores coisas, se fosse toda bem empregada. Mas quando ela se escoa no luxo e na negligência, quando não se gasta em nada de bom, só quando a última necessidade nos aperta percebemos que passou aquela que não sentíamos passar.",
      "É assim: não recebemos uma vida breve, nós a tornamos breve. Não somos pobres de tempo, somos perdulários. Como uma fortuna grande e régia, quando cai nas mãos de um mau dono, se dissipa num instante, e uma fortuna modesta, confiada a um bom guardião, cresce com o uso, assim a nossa vida se estende muito para quem sabe administrá-la.",
    ),
    source: "Sêneca, Sobre a brevidade da vida, 1, 3–4.",
  },
  {
    date: "2027-01-03", planet: "sol", kind: "dia", title: "O sol é novo a cada dia",
    context: "Mais fragmentos de Heráclito de Éfeso, todos sobre o Sol. Leia devagar: cada frase é um enigma inteiro.",
    body: p(
      "O sol é novo a cada dia.",
      "O sol tem a largura de um pé humano.",
      "O Sol não ultrapassará as suas medidas; se o fizer, as Erínias, auxiliares da Justiça, o encontrarão.",
      "Se não houvesse sol, apesar dos outros astros, seria noite.",
      "Como alguém se esconderia daquilo que nunca se põe?",
    ),
    source: "Heráclito, fragmentos B6, B3, B94, B99 e B16 (numeração de Diels-Kranz).",
  },
  {
    date: "2027-01-04", planet: "lua", kind: "dia", title: "Hino a Selene",
    context: "Os hinos homéricos são cantos gregos anônimos, atribuídos na Antiguidade a Homero. Este, um dos mais tardios, é dedicado à própria Lua.",
    body: p(
      "Musas de doce voz, filhas de Zeus, hábeis no canto, cantai a Lua de longas asas. Do seu rosto imortal, um brilho vindo do céu envolve a terra, e grande é a beleza que nasce da sua luz. O ar, antes sem luz, cintila com a sua coroa de ouro, e os seus raios se espalham quando a brilhante Selene, depois de banhar o belo corpo no Oceano e vestir as roupas que brilham ao longe, atrela os seus cavalos de pescoço forte e cintilante e os conduz, de longas crinas, a toda a pressa.",
      "É ao entardecer, no meio do mês: então a sua grande órbita está cheia, e os seus raios, ao crescer, são os mais brilhantes. Por isso ela é para os mortais um sinal e um marco seguro.",
      "Salve, deusa de braços brancos, divina Selene, benevolente rainha de belos cabelos. Começando por ti, cantarei agora os feitos dos semideuses.",
    ),
    source: "Hino Homérico 32, a Selene (trechos).",
  },
  {
    date: "2027-01-05", planet: "marte", kind: "dia", title: "O que depende de nós",
    context: "Epicteto nasceu escravo na Frígia, no século I, e se tornou um dos grandes mestres estóicos. O seu aluno Arriano resumiu o ensino dele num Manual. Esta é a primeira lição.",
    body: p(
      "Das coisas, umas dependem de nós e outras não. Dependem de nós o juízo, o impulso, o desejo, a aversão: numa palavra, tudo o que é obra nossa. Não dependem de nós o corpo, os bens, a reputação, os cargos: tudo o que não é obra nossa.",
      "O que depende de nós é por natureza livre, sem impedimento, sem entrave. O que não depende é fraco, escravo, impedido, alheio. Lembra-te, então: se tomares por livre o que por natureza é escravo, e por teu o que é alheio, serás impedido, sofrerás, te perturbarás e culparás deuses e homens.",
      "Diante de toda impressão difícil, treina dizer logo: \"És uma impressão, e não de todo aquilo que pareces.\" Depois examina-a com as regras que tens, e antes de tudo com esta: ela é das coisas que dependem de nós ou das que não dependem? Se for das que não dependem, tem pronta a resposta: \"Isto não é nada para mim.\"",
    ),
    source: "Epicteto, Manual, 1 (trechos).",
  },
  {
    date: "2027-01-06", planet: "mercurio", kind: "dia", title: "O remédio da escrita",
    context: "No Fedro, Sócrates conta um mito egípcio: o deus Theuth, que os gregos identificavam com Hermes, oferece ao rei Thamus as artes que inventou. A última é a escrita.",
    body: p(
      "— Esta ciência, rei, tornará os egípcios mais sábios e com mais memória. Inventei um remédio para a memória e para a sabedoria.",
      "E o rei respondeu:",
      "— Engenhosíssimo Theuth, um é capaz de criar as artes, outro de julgar o dano e o proveito que trarão a quem as usar. Tu, como pai da escrita, por afeição lhe atribuíste o contrário do que ela pode. Ela vai produzir esquecimento nas almas de quem a aprender, porque deixarão de exercitar a memória: confiando no escrito, vão se lembrar de fora, por sinais alheios, e não de dentro, por si mesmos. Não descobriste um remédio para a memória, mas para a lembrança. Aos teus discípulos ofereces a aparência da sabedoria, não a verdade: tendo ouvido muitas coisas sem ensino, parecerão saber muito, sendo quase todos ignorantes, e difíceis de conviver, porque se terão tornado sábios na aparência, em vez de sábios.",
    ),
    source: "Platão, Fedro, 274c–275b (trechos). Uma boa pergunta para quem guarda um Florilégio.",
  },
  // Semana 3 · 7 a 13 de janeiro
  {
    date: "2027-01-07", planet: "jupiter", kind: "dia", title: "Hino a Zeus",
    context: "Cleantes sucedeu a Zenão na direção da escola estóica, em Atenas, no século III a.C. O seu hino canta Zeus como a razão que governa o cosmos. Repare no começo: \"de muitos nomes\", como Ártemis e Ísis.",
    body: p(
      "O mais glorioso dos imortais, de muitos nomes, sempre todo-poderoso, Zeus, princípio da natureza, que governas tudo com a lei: salve! A todos os mortais é justo dirigir-te a palavra, pois de ti nascemos, e só nós, entre todos os que vivem e se movem sobre a terra, recebemos uma imagem do teu ser. Por isso te cantarei e sempre louvarei o teu poder.",
      "A ti obedece todo este cosmos que gira em torno da terra, aonde quer que o conduzas, e de bom grado se deixa governar por ti. Nada acontece sem ti, ó deus, nem na terra, nem no céu divino, nem no mar, exceto o que os maus fazem por sua loucura. Mas tu sabes tornar ordenado o que é desordenado, e o que não é amado é amado por ti. Assim harmonizaste numa só coisa o bem e o mal, para que houvesse uma única razão de todas as coisas, eterna.",
      "Dá-nos alcançar o entendimento com que governas tudo com justiça, para que, honrados, te honremos de volta, cantando sempre as tuas obras. Pois não há, para mortais nem para deuses, privilégio maior do que cantar com justiça, para sempre, a lei comum.",
    ),
    source: "Cleantes, Hino a Zeus (trechos), preservado por Estobeu.",
  },
  {
    date: "2027-01-08", planet: "venus", kind: "dia", title: "Prece a Afrodite",
    context: "Safo viveu na ilha de Lesbos por volta de 600 a.C. Dos seus nove livros de poemas, este é o único que chegou inteiro até nós.",
    body: p(
      "Imortal Afrodite de trono colorido, filha de Zeus, tecelã de ardis, eu te suplico: não domes com dores e angústias, senhora, o meu coração.",
      "Vem aqui, se alguma vez, ouvindo de longe a minha voz, me escutaste e, deixando a casa de ouro do teu pai, vieste, atrelando o carro. Belos pardais velozes te traziam sobre a terra escura, batendo as asas densas, do céu através do ar.",
      "Logo chegaram. E tu, bem-aventurada, sorrindo com o rosto imortal, perguntavas o que eu sofria de novo, por que eu chamava de novo e o que mais queria que acontecesse ao meu coração louco: \"Quem devo convencer, desta vez, a voltar ao teu amor? Quem, Safo, te faz mal? Se ela foge, logo vai te perseguir; se não aceita presentes, vai dá-los; se não ama, logo vai amar, mesmo sem querer.\"",
      "Vem a mim também agora, livra-me das penas duras, e tudo o que o meu coração deseja que se cumpra, cumpre. E tu mesma sê a minha aliada.",
    ),
    source: "Safo, fragmento 1.",
  },
  {
    date: "2027-01-09", planet: "saturno", kind: "dia", title: "O exame da noite",
    context: "Os Versos Áureos são um poema curto, de data incerta, que reúne preceitos atribuídos a Pitágoras. Este trecho é a base da etapa 3 da prática do Grau I.",
    body: p(
      "Não deixes o sono descer sobre os teus olhos cansados antes de teres repassado três vezes cada ação do dia.",
      "Em que falhei? O que fiz? Que dever deixei de cumprir?",
      "Começa pelo primeiro e percorre todos. Pelo que fizeste de mal, repreende-te; pelo que fizeste de bem, alegra-te.",
      "Trabalha nestes preceitos, medita-os, aprende a amá-los: eles te porão no rastro da virtude divina.",
      "Começa a tua obra depois de pedir aos deuses que a levem a termo.",
    ),
    source: "Versos Áureos pitagóricos, versos 40–49 (trechos).",
  },
  {
    date: "2027-01-10", planet: "sol", kind: "dia", title: "A flor que reza ao Sol",
    context: "Proclo dirigiu a escola platônica de Atenas no século V. Neste pequeno texto, ele explica como os antigos sacerdotes viam o divino em todas as coisas, a começar pelas plantas.",
    body: p(
      "Assim como os amantes partem da beleza que se vê nos corpos e sobem até o princípio de toda beleza, assim os antigos sábios, vendo a simpatia que une todas as coisas, umas às outras e todas aos poderes invisíveis, viram tudo em tudo.",
      "Por que o heliotrópio se move junto com o Sol, e a flor da lua junto com a Lua, acompanhando, até onde podem, as luzes do cosmos? Porque todas as coisas rezam, cada uma segundo a sua ordem, e cantam hinos aos que conduzem as suas séries. Umas rezam pelo intelecto, outras pela razão, outras pela natureza, outras pelos sentidos. O heliotrópio, movendo-se como pode, canta ao seu rei o hino que uma planta pode cantar.",
    ),
    source: "Proclo, Sobre a arte hierática (trechos).",
  },
  {
    date: "2027-01-11", planet: "lua", kind: "dia", title: "Os cinco tipos de sonho",
    context: "Macróbio, escritor romano do século V, comentou o Sonho de Cipião de Cícero. Antes de interpretar o sonho, ele explica quais sonhos merecem interpretação. É a classificação usada no nosso diário de sonhos.",
    body: p(
      "Tudo o que se vê dormindo pertence a cinco tipos. Há o enigma, que os gregos chamam óneiros; a visão, hórama; o oráculo, khrematismós; o pesadelo, enhýpnion; e a aparição, phántasma.",
      "Os dois últimos não merecem interpretação, porque nada têm de divinação. O pesadelo nasce das preocupações do dia, do corpo ou da mente, e devolve ao sono o que ocupava a vigília: o faminto sonha com comida, o amante com quem ama. A aparição vem no primeiro torpor, quando a pessoa ainda pensa estar acordada e julga ver figuras que se aproximam ou vagueiam.",
      "Os outros três dão a ciência da adivinhação. Há oráculo quando, no sono, um pai, um homem sério e venerado, um sacerdote ou mesmo um deus revela claramente o que vai acontecer ou o que se deve fazer ou evitar. Há visão quando se vê algo que depois acontece tal como apareceu. E há enigma quando o sonho esconde o seu sentido sob figuras estranhas, como num véu, e precisa de interpretação para ser compreendido.",
    ),
    source: "Macróbio, Comentário ao Sonho de Cipião, I.3 (trechos).",
  },
  {
    date: "2027-01-12", planet: "marte", kind: "dia", title: "Tens direito à ação",
    context: "A Bhagavad Gita é o diálogo entre o guerreiro Arjuna e o deus Krishna no campo de batalha, às vésperas da guerra. É parte do Mahabharata, em sânscrito, de data discutida.",
    body: p(
      "Os contatos dos sentidos com os seus objetos, ó filho de Kunti, trazem frio e calor, prazer e dor. Eles vêm e vão, não duram. Suporta-os, ó Bharata.",
      "O homem que eles não perturbam, igual na dor e no prazer, firme, esse está pronto para a imortalidade.",
      "Tens direito apenas à ação, nunca aos seus frutos. Não faças do fruto da ação o teu motivo, nem te apegues à inação.",
      "Firme na disciplina, realiza as ações abandonando o apego, igual no êxito e no fracasso. A essa igualdade se chama yoga.",
    ),
    source: "Bhagavad Gita, 2.14–15 e 2.47–48.",
  },
  {
    date: "2027-01-13", planet: "mercurio", kind: "dia", title: "Eu sou Poimandres",
    context: "O primeiro tratado do Corpus Hermeticum, escrito em grego no Egito romano, começa com uma visão. É o texto em que a Ágora encontrou a escada dos sete céus.",
    body: p(
      "Certa vez, quando comecei a pensar sobre as coisas que são, e o meu pensamento subiu muito alto, enquanto os meus sentidos do corpo estavam contidos, como os de quem pesa de sono depois de muita comida ou de muito cansaço, pareceu-me que um ser imenso, de tamanho sem medida, me chamava pelo nome e me dizia:",
      "— O que queres ouvir e ver, e, tendo pensado, aprender e conhecer?",
      "— Quem és tu? — perguntei.",
      "— Eu sou Poimandres, o Intelecto da soberania. Sei o que queres, e estou contigo em toda parte.",
      "— Quero aprender as coisas que são, compreender a natureza delas e conhecer a Deus.",
      "— Guarda na tua mente tudo o que queres aprender, e eu te ensinarei.",
      "Dizendo isso, mudou de forma, e de repente tudo se abriu diante de mim num instante. Vi uma visão sem limites: tudo se tornou luz, serena e alegre, e, ao vê-la, me apaixonei por ela.",
    ),
    source: "Corpus Hermeticum I (Poimandres), 1–4 (trechos).",
  },
  // Semana 4 · 14 a 20 de janeiro
  {
    date: "2027-01-14", planet: "jupiter", kind: "dia", title: "As três Graças",
    context: "No tratado sobre os benefícios, Sêneca explica a imagem das três Graças, as deusas da dádiva. É a parádosis vista por um romano: o bem que passa de mão em mão.",
    body: p(
      "Por que as Graças são três, por que são irmãs, por que andam de mãos dadas, sorrindo, jovens e virgens, com vestes soltas e transparentes?",
      "Uns querem que uma dê o benefício, outra o receba e a terceira o devolva. Outros dizem que são três os tipos de benefício: o de quem dá, o de quem devolve e o de quem recebe e devolve ao mesmo tempo.",
      "Por que se dão as mãos? Porque o benefício, passando de mão em mão, volta a quem o deu. A beleza do conjunto se perde se a corrente se rompe em algum ponto; ela é mais bela quando segue unida e passa de um para outro sem parar. Sorriem porque quem faz o bem tem o rosto alegre. São jovens porque a memória dos benefícios não deve envelhecer. São virgens porque o benefício é puro e santo, e não deve prender ninguém. E as vestes são transparentes porque os benefícios querem ser vistos.",
    ),
    source: "Sêneca, Sobre os benefícios, I.3 (trechos).",
  },
  {
    date: "2027-01-15", planet: "venus", kind: "dia", title: "Esculpe a tua própria estátua",
    context: "Plotino, filósofo do século III, escreveu sobre o Belo um tratado que foi lido por toda a tradição mística posterior. Neste trecho, a beleza vira um trabalho de purificação, como no nosso primeiro subgrau.",
    body: p(
      "Volta-te para ti mesmo e olha. Se ainda não te vês belo, faz como o escultor de uma estátua que deve ficar bela: ele tira aqui, raspa ali, alisa um lugar, limpa outro, até fazer aparecer na estátua um belo rosto.",
      "Assim também tu: tira o que é excessivo, endireita o que é torto, limpa o que é escuro para que fique brilhante, e não pares de esculpir a tua própria estátua até que brilhe em ti o esplendor divino da virtude.",
      "Pois nenhum olho jamais viu o sol sem ter se tornado semelhante ao sol, e nenhuma alma verá o belo sem ter se tornado bela.",
    ),
    source: "Plotino, Enéadas I.6, 9 (trechos).",
  },
  {
    date: "2027-01-16", planet: "saturno", kind: "dia", title: "Aprender a morrer",
    context: "No Fédon, Platão conta o último dia de Sócrates, condenado à morte. Diante dos amigos que choram, ele explica por que um filósofo não deve temer o fim.",
    body: p(
      "Os que se dedicam corretamente à filosofia correm o risco de passar despercebidos aos outros: não se ocupam de outra coisa senão de morrer e de estar morto. Se isso é verdade, seria absurdo desejar isso a vida inteira e, quando chega, irritar-se com o que por tanto tempo se desejou e praticou.",
      "A libertação e a separação da alma em relação ao corpo é justamente o exercício dos filósofos. Seria ridículo que um homem que se preparou a vida toda para viver o mais perto possível da morte se revoltasse quando ela chega.",
    ),
    source: "Platão, Fédon, 64a e 67d–e (trechos).",
  },
  {
    date: "2027-01-17", planet: "sol", kind: "dia", title: "A saída da caverna",
    context: "A imagem mais famosa de Platão. Repare na ordem da subida: antes de ver o Sol, o prisioneiro libertado aprende a ver de noite, pela Lua e pelas estrelas.",
    body: p(
      "Imagina homens numa morada subterrânea, em forma de caverna, com uma entrada aberta para a luz. Estão ali desde a infância, com as pernas e o pescoço acorrentados, de modo que só podem olhar para a frente. Atrás deles, ao longe e no alto, arde um fogo, e entre o fogo e os prisioneiros passam objetos cujas sombras se projetam na parede. Para eles, a verdade não seria outra coisa senão as sombras.",
      "Se um deles fosse solto e levado para fora, à luz do sol, sofreria e não conseguiria ver nada daquilo que agora chamamos real. Precisaria se acostumar. Primeiro veria mais facilmente as sombras, depois as imagens dos homens e das coisas refletidas na água, e só depois as próprias coisas. Em seguida, contemplaria o que há no céu e o próprio céu, mais facilmente de noite, olhando a luz das estrelas e da Lua, do que de dia, olhando o Sol e a sua luz. Por último, poderia olhar o Sol, não o seu reflexo na água, mas o próprio Sol, no seu lugar, e contemplá-lo como ele é.",
    ),
    source: "Platão, República VII, 514a–516b (trechos).",
  },
  {
    date: "2027-01-18", planet: "lua", kind: "dia", title: "Abaixo da Lua, tudo é mortal",
    context: "No sonho que Cícero conta no fim da sua República, o jovem Cipião é levado ao alto do céu pelo avô e vê as esferas do cosmos. A Lua é a fronteira entre o que passa e o que não passa.",
    body: p(
      "Vês nove círculos, ou antes, nove esferas, que ligam todas as coisas. Uma delas é a celeste, a mais exterior, que abraça todas as outras: é o próprio deus supremo, que encerra e contém as demais, e nela estão fixados os cursos eternos das estrelas. Abaixo dela há sete esferas que giram ao contrário do céu. Uma tem a estrela que na terra chamam de Saturno; depois vem o brilho propício e salutar ao gênero humano que se chama Júpiter; depois o vermelho e terrível para a terra, que chamais Marte. Logo abaixo, quase na região do meio, está o Sol, guia, príncipe e regente das outras luzes, mente e medida do mundo. Seguem-no, como companheiros, os cursos de Vênus e de Mercúrio. E na esfera mais baixa gira a Lua, acesa pelos raios do Sol.",
      "Abaixo dela já não há nada que não seja mortal e passageiro, exceto as almas, dadas ao gênero humano por presente dos deuses. Acima da Lua, tudo é eterno.",
    ),
    source: "Cícero, Sonho de Cipião (República VI), 17 (trechos).",
  },
  {
    date: "2027-01-19", planet: "marte", kind: "dia", title: "Ao amanhecer, diz a ti mesmo",
    context: "Marco Aurélio de novo, agora no início do segundo livro, escrito no acampamento de Carnunto, na fronteira do Danúbio. É a coragem de começar o dia sabendo o que vai encontrar.",
    body: p(
      "Ao amanhecer, diz a ti mesmo: vou encontrar o intrometido, o ingrato, o arrogante, o desleal, o invejoso, o egoísta. Tudo isso lhes acontece por ignorarem o que é bom e o que é mau.",
      "Mas eu, que vi a natureza do bem, que é belo, e a do mal, que é feio, e a do próprio homem que erra, que é meu parente, não pelo sangue nem pela semente, mas por participar da mesma inteligência e da mesma parcela divina, não posso ser prejudicado por nenhum deles, porque nenhum deles pode me arrastar para o que é feio. Tampouco posso me irritar com o meu parente nem odiá-lo.",
      "Nascemos para colaborar, como os pés, as mãos, as pálpebras, as fileiras de dentes de cima e de baixo. Agir uns contra os outros é contra a natureza.",
    ),
    source: "Marco Aurélio, Meditações, II.1.",
  },
  {
    date: "2027-01-20", planet: "mercurio", kind: "dia", title: "Mergulha nesta cratera",
    context: "O quarto tratado do Corpus Hermeticum fala de uma grande cratera, a taça em que os antigos misturavam vinho e água, cheia de Intelecto e enviada aos homens. É o texto da etapa 2 da prática, e fecha a lunação às vésperas da segunda Porta de Prata.",
    body: p(
      "Deus encheu uma grande cratera com o Intelecto e a enviou para baixo, junto com um arauto, a quem mandou proclamar aos corações dos homens:",
      "\"Mergulha nesta cratera, tu que podes; tu que crês que subirás até aquele que enviou a cratera; tu que sabes para que vieste a ser.\"",
      "Todos os que compreenderam a proclamação e se banharam no Intelecto participaram do conhecimento e se tornaram homens completos, porque receberam o Intelecto. Mas os que não compreenderam a proclamação têm apenas a palavra e não receberam o Intelecto: não sabem para que vieram a ser, nem por quem.",
    ),
    source: "Corpus Hermeticum IV, 3–4 (trechos).",
  },
];

/** Dias de rito da 1ª lunação: ficam vazios, para o editor do painel avisar. */
export const RITOS = [
  { date: "2026-12-23", planet: "mercurio", title: "Porta de Prata" },
  { date: "2027-01-21", planet: "jupiter", title: "Véspera da Porta de Prata" },
  { date: "2027-01-22", planet: "venus", title: "Porta de Prata" },
];
