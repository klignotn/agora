-- Texto das leituras que ainda não tinham link: edições livres na internet, conferidas em 23/12/2026
-- (a página abre e traz o trecho pedido). Português sempre que existe edição livre; nas outras a nota diz a língua.
-- Só preenche o que está vazio: link posto pela equipe no painel não é trocado. Só assinantes e equipe veem os links.
--
-- Ficam sem link, por não haver edição livre (obra protegida) ou por não ter sido encontrada: Burkert, Fowden,
-- Hanegraaff (as duas), Scholem, Jung, Norton, Dion Fortune, Proclo, Ficino e Giordano Bruno (só em latim).
update readings r set url = v.link, note = nullif(concat_ws(' · ', r.note, v.nota), '')
from (values
  -- Grau I
  (1, 1, 'Pastor de Hermas', 'Parábola IX.16', 'https://www.newadvent.org/fathers/02013.htm', 'em inglês: Similitude 9, cap. 16'),
  (1, 2, 'Hinos Órficos', 'Hinos 2 (Prothyraia) e 36 (Ártemis)', 'https://www.teses.usp.br/teses/disponiveis/8/8143/tde-31082018-103727/publico/2018_PedroBarbieriAntunes_VCorr.pdf#page=98', 'páginas 98 e 167 do PDF'),
  (1, 2, 'Papiros Mágicos Gregos', 'PGM IV 2785–2890', 'https://www.teses.usp.br/teses/disponiveis/8/8143/tde-02012024-135319/publico/2023_PatriciaSchlithlerDaFonsecaCardoso_VOrig.pdf#page=70', 'estudo em português com trechos da prece'),
  (1, 3, 'Sefer Yetzirah', 'Sefer Yetzirah', 'https://sacred-texts.com/book/sepher-yetzirah-or-the-book-of-creation/sepher-yetzirah', 'em inglês'),
  (1, 4, 'Macróbio', 'Comentário ao Sonho de Cipião', 'https://remacle.org/bloodwolf/erudits/macrobe/scipion1.htm', 'em francês: livro I, cap. 12'),
  -- Grau II
  (2, 1, 'Hino Homérico', 'Hino a Hermes', 'https://www.theoi.com/Text/HomericHymns2.html', 'em inglês'),
  (2, 1, 'Atos dos Apóstolos', 'Atos 19', 'https://www.bibliaon.com/atos_dos_apostolos_19/', null),
  (2, 2, 'Hermes Trismegisto', 'Tábua de Esmeralda', 'https://pt.wikisource.org/wiki/T%C3%A1bua_de_esmeralda', null),
  (2, 3, 'Corpus Hermeticum', 'Tratado X', 'http://gnosis.org/library/hermes10.html', 'em inglês'),
  -- Grau III
  (3, 1, 'Safo', 'Fragmento 1', 'https://greciantiga.org/pdf/safofr1.antunes.2009.pdf#page=6', 'página 6 do PDF'),
  (3, 2, 'Plotino', 'Enéadas I.6', 'https://www.ppgfil.propesp.ufpa.br/ARQUIVOS/Eventos/PLOTINO,%20Eneadas%20I%206.pdf', null),
  (3, 3, 'Aristóteles', 'Ética a Nicômaco', 'https://classics.mit.edu/Aristotle/nicomachaen.8.viii.html', 'em inglês'),
  (3, 3, 'Epicuro', 'Máximas Principais', 'https://www.ifch.unicamp.br/publicacoes/pf-publicacoes/cf-13_pronto.pdf#page=35', 'página 35 do PDF'),
  (3, 4, 'Eurípides', 'Hipólito', 'https://classics.mit.edu/Euripides/hippolytus.html', 'em inglês'),
  -- Grau IV
  (4, 1, 'Pitagóricos', 'Versos Áureos', 'https://sacred-texts.com/book/the-golden-verses-of-pythagoras/the-golden-verses-of-pythagoras', 'em inglês'),
  (4, 2, 'Platão', 'Apologia de Sócrates', 'https://www.dominiopublico.gov.br/download/texto/cv000065.pdf', null),
  (4, 2, 'Plutarco', 'Sobre o E de Delfos', 'https://www.perseus.tufts.edu/hopper/text?doc=Perseus%3Atext%3A2008.01.0243%3Asection%3D1', 'em inglês, em 21 seções'),
  (4, 3, 'Platão', 'República', 'https://classics.mit.edu/Plato/republic.7.vi.html', 'em inglês: fim do livro VI e começo do VII'),
  (4, 4, 'Aleister Crowley', 'Liber Resh', 'https://www.hadnu.org/publicacoes/liber-resh-vel-helios/', null),
  (4, 4, 'Aleister Crowley', 'Liber AL vel Legis', 'https://www.hadnu.org/publicacoes/liber-al-vel-legis/', null),
  -- Grau V
  (5, 1, 'Bhagavad Gita', 'Bhagavad Gita', 'https://vedabase.io/pt-br/library/bg/2/', null),
  (5, 1, 'Golden Dawn (ed. Israel Regardie)', 'Ritual do Neófito (0=0)', 'https://www.hadnu.org/publicacoes/o-templo-do-rei-salomao/ritual-do-grau-0-0-de-neofito/', null),
  (5, 2, 'Platão', 'República', 'https://classics.mit.edu/Plato/republic.3.ii.html', 'em inglês: livro II e fim do III'),
  (5, 2, 'Jâmblico', 'Sobre os Mistérios', 'https://www.esotericarchives.com/oracle/iambl_th.htm', 'em inglês'),
  (5, 3, 'Epicteto', 'Manual', 'https://www.redalyc.org/pdf/5861/586161971015.pdf#page=3', null),
  (5, 3, 'Aleister Crowley', 'Liber E vel Exercitiorum', 'https://www.hadnu.org/publicacoes/liber-e-vel-exercitiorum/', null),
  (5, 4, 'Bhagavad Gita', 'Bhagavad Gita', 'https://vedabase.io/pt-br/library/bg/6/', null),
  (5, 4, 'Aleister Crowley', 'Livro 4, parte II', 'https://www.hadnu.org/publicacoes/liber-aba-magick-o-livro-quatro/magick-teoria-basica/a-espada/', null),
  -- Grau VI
  (6, 1, 'Hinos Órficos', 'Hino 15, a Zeus', 'https://www.teses.usp.br/teses/disponiveis/8/8143/tde-31082018-103727/publico/2018_PedroBarbieriAntunes_VCorr.pdf#page=125', 'página 125 do PDF'),
  (6, 1, 'Cornelius Agrippa', 'Filosofia Oculta II.22', 'https://www.esotericarchives.com/agrippa/agripp2b.htm', 'em inglês: livro II, cap. 22'),
  (6, 2, 'Sêneca', 'Sobre os benefícios', 'https://www.gutenberg.org/ebooks/3794', 'em inglês'),
  (6, 2, 'Aristóteles', 'Ética a Nicômaco IV', 'https://classics.mit.edu/Aristotle/nicomachaen.4.iv.html', 'em inglês'),
  (6, 3, 'Marcel Mauss', 'Ensaio sobre a dádiva', 'https://classiques.uqam.ca/classiques/mauss_marcel/socio_et_anthropo/2_essai_sur_le_don/essai_sur_le_don.html', 'em francês'),
  (6, 3, 'Plotino', 'Enéadas IV.4', 'https://classics.mit.edu/Plotinus/enneads.4.fourth.html', 'em inglês'),
  (6, 4, 'Marco Aurélio', 'Meditações', 'https://upload.wikimedia.org/wikipedia/commons/8/8f/Retrato_do_Imperador_Marco_Aur%C3%A9lio_%28livro_1_das_Reflex%C3%B5es%29.pdf#page=22', 'tradução antiga, página 22 do PDF'),
  (6, 4, 'Pico della Mirandola', 'Discurso sobre a dignidade do homem', 'https://projetos.uel.br/bibliotecacomum/bc-texto/obras/2019-pack-187.pdf#page=52', 'começa na página 52 do PDF'),
  -- Grau VII
  (7, 1, 'Bíblia', 'Eclesiastes 3 e Apocalipse 8:1', 'https://www.bibliaon.com/eclesiastes_3/', 'o link abre Eclesiastes 3'),
  (7, 1, 'Sêneca', 'Cartas a Lucílio', 'https://oquenosfazpensar.fil.puc-rio.br/oqnfp/article/download/718/663/1197#page=25', 'página 25 do PDF'),
  (7, 2, 'Jâmblico', 'Vida de Pitágoras', 'https://www.gutenberg.org/ebooks/63300', 'em inglês'),
  (7, 2, 'Corpus Hermeticum', 'Tratado XIII', 'http://gnosis.org/library/hermes13.html', 'em inglês'),
  (7, 3, 'Platão', 'Fédon', 'https://www.dominiopublico.gov.br/download/texto/cv000031.pdf', null),
  (7, 4, 'Agrippa', 'Da incerteza e vaidade das ciências', 'https://quod.lib.umich.edu/e/eebo/A26566.0001.001/?view=toc', 'em inglês: caps. 41 a 48'),
  (7, 4, 'Aleister Crowley', 'Liber 418', 'https://www.hadnu.org/publicacoes/a-visao-e-a-voz/', null),
  -- Oitava
  (8, null::int, 'Dante', 'Paraíso', 'https://pt.wikisource.org/wiki/A_Divina_Com%C3%A9dia_(Xavier_Pinheiro)/grafia_atualizada/Para%C3%ADso', null),
  (8, null, 'Apuleio', 'O Asno de Ouro', 'https://www.gutenberg.org/cache/epub/1666/pg1666-images.html#link2H_4_0060', 'em inglês'),
  (8, null, 'Corpus Hermeticum', 'Asclépio', 'http://gnosis.org/library/grs-mead/TGH-v2/th237.html', 'em inglês'),
  (8, null, 'Attar', 'A Conferência dos Pássaros', 'https://sacred-texts.com/book/bird-parliament/bird-parliament', 'em inglês, versão resumida em verso'),
  (8, null, 'Rosa-Cruz', 'Os manifestos rosa-cruzes', 'https://alchemywebsite.com/fama.html', 'em inglês: a Fama Fraternitatis'),
  (8, null, 'Fernando Pessoa', '"Iniciação" e "Eros e Psique"', 'https://pt.wikisource.org/wiki/Eros_e_psique', 'o link abre "Eros e Psique"'),
  (8, null, 'Aleister Crowley', 'One Star in Sight', 'https://www.hadnu.org/publicacoes/uma-estrela-a-vista/', null)
) as v(grau, sub, autor, titulo, link, nota)
where r.url is null and r.pdf_path is null
  and r.grade_level = v.grau and r.subgrade_position is not distinct from v.sub
  and r.author = v.autor and r.title = v.titulo;
