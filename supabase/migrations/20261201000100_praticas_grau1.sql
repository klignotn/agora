-- As 8 etapas da prática do Grau I, da aba "Práticas do Grau I" do documento "Ofício diário da Ágora".
-- Gerado por scripts/oficio/gerar.ts a partir de scripts/oficio/praticas-grau1.ts. Não alterar os textos.
-- Cada passo: {titulo, segundos, texto, sigilo}. Os passos com sigilo (Fixação e Imagem) correm em tela escura.
begin;

insert into practice_stages (grade_level, position, subgrade_position, title, text_base, steps, duration_min, question, min_sessions) values
  (1, 1, 1, $t$Conter os sentidos$t$,
   $t$A primeira coisa que Hermes faz, antes de qualquer visão, é recolher os sentidos. Esta etapa ensina só isso: ficar.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 20,
  "texto": "\"Certa vez, quando o meu pensamento subiu muito alto, os meus sentidos do corpo estavam contidos, como os de quem pesa de sono.\" (Poimandres 1)"
 },
 {
  "titulo": "Respirações contadas",
  "segundos": 40,
  "texto": "Conte dez respirações naturais, de um a dez. Se perder a conta, recomece do um, sem pressa."
 },
 {
  "titulo": "Fixação",
  "segundos": 90,
  "texto": "Olhar no centro do sigilo, sem desviar.",
  "sigilo": true
 },
 {
  "titulo": "Imagem",
  "segundos": 30,
  "texto": "Olhos fechados, sustentando a imagem do sigilo. Quando sumir: themélios.",
  "sigilo": true
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   5, $t$O que me distraiu hoje?$t$, 7),
  (1, 2, 1, $t$A Cratera$t$,
   $t$No Corpus Hermeticum IV, Deus envia aos homens uma cratera cheia de Intelecto e manda que mergulhem nela. Lúcio, em Apuleio, mergulha a cabeça sete vezes no mar. Esta etapa junta os dois gestos. Tenha à mão uma tigela com água limpa.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 20,
  "texto": "\"Mergulha nesta cratera, tu que podes; tu que sabes para que vieste a ser.\" (Corpus Hermeticum IV.4)"
 },
 {
  "titulo": "Ablúção",
  "segundos": 100,
  "texto": "Molhe as mãos na tigela e passe-as no rosto sete vezes, contando em silêncio. A cada vez, entregue à água uma coisa que você deixa na porta. Seque o rosto."
 },
 {
  "titulo": "Fixação",
  "segundos": 150,
  "texto": "Olhar no centro do sigilo. Sinta o rosto fresco como sinal de que a passagem foi feita.",
  "sigilo": true
 },
 {
  "titulo": "Imagem",
  "segundos": 30,
  "texto": "Olhos fechados, sustentando a imagem. Quando sumir: themélios.",
  "sigilo": true
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia. Ao terminar, despeje a água da tigela na terra ou na pia."
 }
]$t$::jsonb,
   7, $t$O que lavei hoje?$t$, 7),
  (1, 3, 2, $t$Devolver$t$,
   $t$No Poimandres, a alma devolve ao céu da Lua a força de crescer e minguar. Nos Versos Áureos, ninguém dorme sem repassar o dia. Esta etapa é melhor feita à noite.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 20,
  "texto": "\"Ao primeiro céu, a alma entrega a força de crescer e minguar.\" (Poimandres 25)"
 },
 {
  "titulo": "Fixação",
  "segundos": 180,
  "texto": "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  "sigilo": true
 },
 {
  "titulo": "Exame",
  "segundos": 180,
  "texto": "Olhos fechados, repasse o dia do fim para o começo, como quem rebobina. Faça as três perguntas: em que falhei? O que fiz? Que dever deixei de cumprir? Pelo que fez mal, repreenda-se sem crueldade; pelo que fez bem, alegre-se."
 },
 {
  "titulo": "Devolver",
  "segundos": 100,
  "texto": "Escolha uma coisa que cresceu e uma que minguou hoje: um humor, um desejo, uma preguiça. Imagine a Lua acima de você e, a cada expiração natural, entregue a ela esse vaivém, até que fique em você só o que é firme. Diga por dentro: themélios."
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   10, $t$O que cresceu e o que minguou hoje?$t$, 7),
  (1, 4, 2, $t$A palavra recebida$t$,
   $t$A tradição chega primeiro como palavra dita. Nesta etapa, a voz entra na prática, com os hinos lidos no Caderno I.1.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Recitação",
  "segundos": 150,
  "texto": "Recite em voz baixa, devagar, três vezes: \"Salve, deusa de braços brancos, divina Selene, benevolente rainha de belos cabelos.\" Depois, as palavras de Ártemis: \"Às cidades descerei raramente, só quando me chamarem em socorro.\" Deixe as palavras soarem no peito, não na garganta."
 },
 {
  "titulo": "Silêncio",
  "segundos": 60,
  "texto": "Escute o que restou das palavras no ar e em você."
 },
 {
  "titulo": "Fixação com a palavra",
  "segundos": 210,
  "texto": "Olhar no centro do sigilo, entoando por dentro a palavra do selo no ritmo natural da respiração: thé-me ao inspirar, li-os ao expirar.",
  "sigilo": true
 },
 {
  "titulo": "Imagem",
  "segundos": 60,
  "texto": "Em seguida, de olhos fechados, sustente a imagem que ficou na vista. Quando ela sumir, repita por dentro: themélios.",
  "sigilo": true
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   10, $t$O que recebi hoje sem pedir?$t$, 7),
  (1, 5, 3, $t$Em cima e embaixo$t$,
   $t$A primeira lei da Tábua de Esmeralda é a correspondência. Nesta etapa, o céu de fora vira espelho do de dentro.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Observação",
  "segundos": 240,
  "texto": "Vá até a janela ou para fora e procure a Lua. Anote a fase, a hora e onde ela está. Se ela não estiver visível, olhe o céu como estiver e consulte no portal a fase de hoje."
 },
 {
  "titulo": "Leitura",
  "segundos": 30,
  "texto": "\"O que está embaixo é como o que está em cima, e o que está em cima é como o que está embaixo.\" (Tábua de Esmeralda)"
 },
 {
  "titulo": "Correspondência",
  "segundos": 240,
  "texto": "De volta ao lugar da prática, olhos fechados, percorra o corpo dos pés à cabeça e procure nele a fase da Lua de hoje: o que em você está cheio, o que está crescendo, o que está minguando, o que está escuro. Não mude nada: só reconheça."
 },
 {
  "titulo": "Fixação",
  "segundos": 210,
  "texto": "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  "sigilo": true
 },
 {
  "titulo": "Imagem",
  "segundos": 60,
  "texto": "Em seguida, de olhos fechados, sustente a imagem que ficou na vista. Quando ela sumir, repita por dentro: themélios.",
  "sigilo": true
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   15, $t$O que em mim está como a Lua de hoje?$t$, 7),
  (1, 6, 3, $t$A ordem visível$t$,
   $t$O quinto tratado do Corpus Hermeticum diz que Deus, invisível, é também o mais visível, porque se mostra na ordem do cosmos. Esta etapa é um exercício de ver essa ordem.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 30,
  "texto": "\"Ele é invisível e é o mais visível de todos: tu o vês pela ordem do cosmos.\" (Corpus Hermeticum V, paráfrase)"
 },
 {
  "titulo": "Contemplação",
  "segundos": 420,
  "texto": "Na janela ou ao ar livre, olhe sem pressa o que está diante de você: o céu, uma árvore, a rua. Nomeie em silêncio três ciclos que acontecem agora (a noite que avança, a sua respiração, a estação do ano) e três proporções que você vê (a forma de uma folha, o espaço entre as coisas, a curva do horizonte). Depois, apenas olhe."
 },
 {
  "titulo": "Fixação",
  "segundos": 270,
  "texto": "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  "sigilo": true
 },
 {
  "titulo": "Imagem",
  "segundos": 60,
  "texto": "Em seguida, de olhos fechados, sustente a imagem que ficou na vista. Quando ela sumir, repita por dentro: themélios.",
  "sigilo": true
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   15, $t$Onde vi ordem hoje?$t$, 7),
  (1, 7, 4, $t$Crescer até o cosmos$t$,
   $t$O exercício hermético clássico do Corpus Hermeticum XI: para compreender o que é imenso, a mente precisa se fazer imensa. Depois desta etapa, faça o fechamento com calma; se precisar, coma algo leve.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 40,
  "texto": "\"Faz-te crescer até uma grandeza sem medida, salta para fora de todo corpo, ultrapassa todo tempo, torna-te eternidade, e compreenderás Deus.\" (Corpus Hermeticum XI.20)"
 },
 {
  "titulo": "Fixação",
  "segundos": 240,
  "texto": "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  "sigilo": true
 },
 {
  "titulo": "Expansão",
  "segundos": 600,
  "texto": "Olhos fechados, sinta o corpo inteiro, sentado. Deixe a sua presença crescer devagar: ela enche o quarto; depois a casa; a rua; a cidade; o país. Continue: a Terra inteira está dentro de você, girando. Passe pela Lua, pelos planetas, pelo Sol, até as estrelas fixas. Por fim, deixe crescer também no tempo: o que já foi e o que ainda vai ser estão presentes ao mesmo tempo. Não force as imagens: se uma não vier, siga para a próxima."
 },
 {
  "titulo": "Sustentar",
  "segundos": 120,
  "texto": "Fique nessa grandeza, em silêncio, sem pensar em nada."
 },
 {
  "titulo": "Volta",
  "segundos": 80,
  "texto": "Volte pelo mesmo caminho, sem pular nenhum degrau: as estrelas, o Sol, a Lua, a Terra, o país, a cidade, a casa, o quarto, o corpo. Sinta o peso do corpo e os pés no chão."
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   20, $t$O que ficou pequeno quando eu cresci?$t$, 7),
  (1, 8, 4, $t$A subida$t$,
   $t$A última etapa do grau junta o Sonho de Cipião e o Poimandres: a subida até o primeiro céu e a entrega do que pertence à Lua. É a preparação para a noite do segundo selo, em 20 de março de 2027.$t$,
   $t$[
 {
  "titulo": "Abertura",
  "segundos": 60,
  "texto": "Acenda a vela. Sente-se com a coluna ereta e os pés no chão, ou de pernas cruzadas sobre uma almofada. Respire três vezes sem forçar, deixando o ar entrar e sair sozinho. Diga em voz baixa: \"Santo é Deus, que quer ser conhecido e é conhecido pelos seus.\""
 },
 {
  "titulo": "Leitura",
  "segundos": 60,
  "texto": "\"Abaixo da Lua, nada há que não seja mortal e passageiro, exceto as almas. Acima da Lua, tudo é eterno.\" (Sonho de Cipião 17) E: \"Ao primeiro céu, a alma entrega a força de crescer e minguar.\" (Poimandres 25)"
 },
 {
  "titulo": "Fixação",
  "segundos": 240,
  "texto": "O sigilo na altura dos olhos, a cerca de um braço de distância, e o olhar no centro dele, sem desviar. Pisque quando precisar. Deixe os sons e os pensamentos passarem como passam os carros na rua, sem segui-los.",
  "sigilo": true
 },
 {
  "titulo": "Subida",
  "segundos": 300,
  "texto": "Olhos fechados, veja-se subindo devagar: acima da casa, das nuvens, do ar, até que o céu escurece e a Lua aparece grande e prateada diante de você. Pare diante dela."
 },
 {
  "titulo": "Entrega",
  "segundos": 180,
  "texto": "Entregue à Lua a força de crescer e minguar: tudo o que em você vai e volta sem firmeza. Veja isso deixando você como uma maré que recua. Diga por dentro: themélios. Sinta o que fica, firme como pedra de fundação."
 },
 {
  "titulo": "A Terra vista do alto",
  "segundos": 120,
  "texto": "Do alto da Lua, olhe para baixo e veja a Terra pequena, como Cipião a viu. Fique em silêncio e escute: os antigos diziam que daqui se ouve a música das esferas."
 },
 {
  "titulo": "Descida",
  "segundos": 180,
  "texto": "Desça devagar pelo mesmo caminho: o ar, as nuvens, a cidade, a casa, o corpo. Sinta os pés no chão e as mãos sobre as pernas."
 },
 {
  "titulo": "Fechamento",
  "segundos": 60,
  "texto": "Abra os olhos devagar. Mexa as mãos e os pés. Beba um pouco de água. Apague a vela dizendo: themélios. Registre no portal o que viu e o que sentiu, e responda à pergunta do dia."
 }
]$t$::jsonb,
   20, $t$O que eu deixo no primeiro céu?$t$, 7)
on conflict (grade_level, position) do update set subgrade_position = excluded.subgrade_position, title = excluded.title,
  text_base = excluded.text_base, steps = excluded.steps, duration_min = excluded.duration_min, question = excluded.question;

commit;
