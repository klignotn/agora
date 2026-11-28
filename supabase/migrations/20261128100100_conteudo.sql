-- Conteúdo da Escada: as 28 monografias da Ágora e as leituras de cada grau e subgrau.
-- Fonte: "A Escada dos Sete Selos", aba "Graus e estudos". Edite à vontade no Table Editor.

-- ---------- Monografias da Ágora (a Instrução no subgrau 1; as três monografias nos subgraus 2 a 4) ----------
insert into texts (grade_level, subgrade_position, kind, code, title, position)
select g.level, t.pos, case when t.pos = 1 then 'instrucao' else 'monografia' end,
       case when t.pos = 1 then 'Instrução ' || g.roman else g.roman || '.' || (t.pos - 1) end,
       t.title, t.pos
from (values
  (1, 'I',   array['A Porta', 'Ártemis, a parteira', 'Breve história dos selos', 'A Lua e a escada dos céus']),
  (2, 'II',  array['A Palavra e o Pacto', 'Hermes, Thoth e a escrita', 'O Poimandres comentado', 'Como ler uma fonte']),
  (3, 'III', array['O Banquete', 'Diotima e a escada do amor', 'Philia: Aristóteles e Epicuro', 'Ártemis e Afrodite']),
  (4, 'IV',  array['O Centro', 'Delfos e Sócrates', 'O Sol dos filósofos', 'Vontade e Besta']),
  (5, 'V',   array['A Espada do Porteiro', 'Os guardiões de Platão', 'Epicteto: o que depende de nós', 'Quarenta dias']),
  (6, 'VI',  array['A Mesa de Júpiter', 'Sêneca: a arte de dar', 'Mauss e a dádiva', 'A coroa das virtudes']),
  (7, 'VII', array['O Silêncio', 'Pitágoras e o voto de silêncio', 'Fédon: aprender a morrer', 'Agrippa contra Agrippa'])
) as g(level, roman, titles)
cross join lateral (select p as pos, g.titles[p] as title from generate_series(1, 4) p) t;

-- ---------- Leituras ----------

-- Grau 0: leituras abertas. Os links do Drive só aparecem para assinantes.
insert into readings (grade_level, subgrade_position, layer, author, title, excerpt, url, position) values
  (0, null, 'central', 'Mircea Eliade', 'O Sagrado e o Profano', 'cap. 1',
      'https://drive.google.com/file/d/1B7U9GYQIbHN358Y5LtJJlVgOZ3Bi1GVN/view', 1),
  (0, null, 'central', 'Antoine Faivre', 'O Esoterismo', 'introdução', null, 2),
  (0, null, 'central', 'Hinos Homéricos', 'Hino a Deméter', null,
      'https://drive.google.com/file/d/18tD1RRyQZ6Kb5qdtcEuJ8bv-FP8YDKpk/view', 3),
  (0, null, 'central', 'Dion Fortune', 'The Training and Work of an Initiate', 'primeiros capítulos',
      'https://drive.google.com/file/d/14kRY-nzxMEguhfPwJ_J9g01IfWBpi-hT/view', 4),
  (0, null, 'complementar', 'Apostila', 'Introdução ao Esoterismo Ocidental', null,
      'https://drive.google.com/file/d/1_lXChykW4I6wJmqd-thJPxtD48Zc_csg/view', 5);

-- Leituras centrais dos Graus I a VII, uma por subgrau (a de cada subgrau acompanha a monografia daquela lua).
insert into readings (grade_level, subgrade_position, layer, author, title, excerpt, note)
select level, pos, 'central', author, title, excerpt, note from (values
  (1, 1, 'Apuleio', 'O Asno de Ouro', 'XI.1–6', 'a lua cheia, as sete imersões, a aparição de Ísis'),
  (1, 2, 'Calímaco', 'Hino a Ártemis', null, null),
  (1, 3, 'Apocalipse', 'Apocalipse', 'caps. 5 a 8', null),
  (1, 4, 'Cícero', 'Sonho de Cipião', null, null),
  (2, 1, 'Aleister Crowley', 'Liber Librae', null, null),
  (2, 2, 'Platão', 'Fedro', '274c–275b', null),
  (2, 3, 'Corpus Hermeticum', 'Poimandres (CH I)', null, null),
  (2, 4, 'Os Três Iniciados', 'O Caibalion', 'introdução e cap. 1', 'como exemplo de texto moderno que se diz antigo'),
  (3, 1, 'Platão', 'Banquete', 'discurso de Aristófanes', null),
  (3, 2, 'Platão', 'Banquete', '201d–212a (Diotima)', null),
  (3, 3, 'Aristóteles', 'Ética a Nicômaco', 'VIII e IX (trechos)', null),
  (3, 4, 'Eurípides', 'Hipólito', 'trechos', null),
  (4, 1, 'Pitagóricos', 'Versos Áureos', null, null),
  (4, 2, 'Platão', 'Apologia de Sócrates', null, null),
  (4, 3, 'Platão', 'República', '507b–518d', null),
  (4, 4, 'Aleister Crowley', 'Liber Resh', null, null),
  (5, 1, 'Bhagavad Gita', 'Bhagavad Gita', 'cap. 2', null),
  (5, 2, 'Platão', 'República', '375a–376c e 412b–417b', null),
  (5, 3, 'Epicteto', 'Manual', null, null),
  (5, 4, 'Bhagavad Gita', 'Bhagavad Gita', 'cap. 6', null),
  (6, 1, 'Hinos Órficos', 'Hino 15, a Zeus', null, null),
  (6, 2, 'Sêneca', 'Sobre os benefícios', 'livro I', null),
  (6, 3, 'Marcel Mauss', 'Ensaio sobre a dádiva', 'introdução e cap. 1', null),
  (6, 4, 'Marco Aurélio', 'Meditações', 'livro I', null),
  (7, 1, 'Bíblia', 'Eclesiastes 3 e Apocalipse 8:1', null, null),
  (7, 2, 'Jâmblico', 'Vida de Pitágoras', 'trechos', null),
  (7, 3, 'Platão', 'Fédon', '64a–69e', null),
  (7, 4, 'Agrippa', 'Da incerteza e vaidade das ciências', 'capítulos sobre a magia', null)
) as v(level, pos, author, title, excerpt, note);

-- Grau I: as camadas complementar e de aprofundamento (as dos outros graus ainda vêm do documento).
insert into readings (grade_level, subgrade_position, layer, author, title, excerpt, note) values
  (1, 1, 'complementar',   'Pastor de Hermas', 'Parábola IX.16', null, '"o selo é a água"'),
  (1, 1, 'aprofundamento', 'Walter Burkert', 'Antigos Cultos de Mistério', 'cap. "A experiência extraordinária"', null),
  (1, 2, 'complementar',   'Hinos Órficos', 'Hinos 2 (Prothyraia) e 36 (Ártemis)', null, null),
  (1, 2, 'aprofundamento', 'Papiros Mágicos Gregos', 'PGM IV 2785–2890', null, 'prece a Selene'),
  (1, 3, 'complementar',   'Sefer Yetzirah', 'Sefer Yetzirah', 'cap. 1', null),
  (1, 3, 'aprofundamento', 'Norton', 'The Sigil of Ameth', null, 'online'),
  (1, 4, 'complementar',   'Macróbio', 'Comentário ao Sonho de Cipião', 'I.12', null),
  (1, 4, 'aprofundamento', 'Dion Fortune', 'A Cabala Mística', 'capítulo sobre Yesod', null);

-- Oitava: síntese (sem subgraus).
insert into readings (grade_level, layer, author, title, excerpt, position) values
  (8, 'central', 'Dante', 'Paraíso', 'cantos XXII e XXXIII', 1),
  (8, 'central', 'Apuleio', 'O Asno de Ouro', 'XI.21–25', 2),
  (8, 'central', 'Corpus Hermeticum', 'Asclépio', null, 3),
  (8, 'central', 'Attar', 'A Conferência dos Pássaros', null, 4),
  (8, 'central', 'Rosa-Cruz', 'Os manifestos rosa-cruzes', null, 5),
  (8, 'central', 'C. G. Jung', 'A Psicologia da Transferência', null, 6),
  (8, 'central', 'Fernando Pessoa', '"Iniciação" e "Eros e Psique"', null, 7),
  (8, 'central', 'Aleister Crowley', 'One Star in Sight', null, 8),
  (8, 'central', 'Wouter Hanegraaff', 'Esotericism and the Academy', null, 9);
