-- Do Grau 0 ao Grau I basta a noite da Porta de Prata: é o que o site e a documentação dizem. A coluna
-- requires_readings nasceu ligada para todos os graus, e o Grau 0 ficou exigindo as 4 leituras centrais
-- marcadas como lidas, sem que a tela mostrasse isso. Na lua cheia de 23/12/2026 promote_due() não subiu
-- quem devia subir. Do Grau I em diante, as leituras continuam sendo requisito.
update grades set requires_readings = false where level = 0;
