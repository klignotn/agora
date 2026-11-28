-- Objetivo de cada grau, mostrado em "Você está aqui" no portal (grades.description).
-- Aplicado pelo SQL Editor em 29/11/2026. Edite à vontade no Table Editor.
update grades g set description = v.objetivo
from (values
  (1, 'Entrar no estudo pelo mito e pela narrativa: ler os mistérios antigos como literatura e entender o que é uma iniciação.'),
  (2, 'Aprender a ler fontes com crítica: separar o texto antigo do que só se diz antigo e comentar um trecho linha a linha.'),
  (3, 'Estudar o amor e a amizade como caminhos de conhecimento, do Banquete de Platão à philia de Aristóteles.'),
  (4, 'Voltar-se para o conhecimento de si: o exame de cada dia, a figura de Sócrates e a alegoria da caverna.'),
  (5, 'Transformar o estudo em disciplina: a ética de Epicteto e da Bhagavad Gita, e um hábito mantido por três luas.'),
  (6, 'Pensar a dádiva e a vida em comum: o que se dá, o que se recebe e o que sustenta uma comunidade.'),
  (7, 'Chegar ao silêncio e à crítica: aprender a morrer com o Fédon e reler a magia com o Agrippa que duvidou dela.')
) as v(level, objetivo)
where g.level = v.level;
