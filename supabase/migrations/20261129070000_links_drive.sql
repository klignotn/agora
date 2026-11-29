-- Links das leituras centrais para os arquivos da pasta "Nova Ágora Guia de Estudos" no Google Drive
-- (atualizada em 29/11/2026). Só assinantes e equipe veem os links.
update readings r set url = 'https://drive.google.com/open?id=' || v.arquivo
from (values
  (0, null::int, 'Dion Fortune',       '1svUcIxJT72bI3T8JetA38gY3TBOTveuV'),
  (0, null,      'Mircea Eliade',      '1HF99kgRy7MZ_baGrXGUE4WFQvD0DaSGu'),
  (0, null,      'Antoine Faivre',     '1xYxRjS5pRCt7_Ed2-aLb85dLMdFPGTRh'),
  (0, null,      'Hinos Homéricos',    '1642uAoQTkn9clN2jIs4H8q_HnELhVZ17'),
  (1, 1,         'Apuleio',            '1GNRud731vwoCBiumQ7XHMocVQCOvaNL0tZEc91QcEtc'),
  (1, 2,         'Calímaco',           '13jg7nRh4PHENUvmXqP_iSY3fGZMI8SquWS4WWGku1B8'),
  (1, 3,         'Apocalipse',         '1OFDq3cLt1lCV7QnLu2jGe5gjjKJM4VEzSrDOiDBzpVY'),
  (1, 4,         'Cícero',             '1CYyCP_uXDaE6BK7yWm8yrbRRtZ5XAoyQKqiaqPgh6PI'),
  (2, 1,         'Aleister Crowley',   '1xGeWMsiISqRvZnd48MkyZPB78M-KF0onSTAZ6m77Cwo'),
  (2, 2,         'Platão',             '1S__FhO5T3uZTK2Z0_-VKbRaI4pHfDhiiCCgrge80j2I'),
  (2, 3,         'Corpus Hermeticum',  '1W5s4zqccem-bpPfN4wZkCECb7zWTrsi_d_gs8JcouOc'),
  (2, 4,         'Os Três Iniciados',  '1JO4Mlb5hxb7z7-RjUsj0j-gK0jyBcMwGmBoYJgG19MY'),
  (3, 1,         'Platão',             '1odOq3iYO5Qd0NazqWaprz7faF-tvYW_vgcYxF50IYCo'),
  (3, 2,         'Platão',             '1odOq3iYO5Qd0NazqWaprz7faF-tvYW_vgcYxF50IYCo')
) as v(grau, sub, autor, arquivo)
where r.layer = 'central' and r.grade_level = v.grau and r.author = v.autor
  and r.subgrade_position is not distinct from v.sub;

-- A apostila "Introdução ao Esoterismo Ocidental" saiu da pasta: o link antigo é retirado.
update readings set url = null where grade_level = 0 and title = 'Introdução ao Esoterismo Ocidental';
