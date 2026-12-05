-- Liga a jornada de boas-vindas (job agora-jornada, a cada 30 min).
--
-- Pedido da equipe em dezembro de 2026 (estava em supabase/rascunhos/).
--
-- O que muda:
-- * enviar_jornada() manda a cada pessoa só a etapa do dia; quem passou de uma etapa há mais de
--   um dia não recebe a atrasada. Depois da etapa 0, só sai email entre 9h e 20h (Brasília).
-- * Cada rodada manda no máximo 80 e deixa 100 da cota diária livres (emails_disponiveis()),
--   para os emails de acesso, pagamento e senha nunca ficarem sem vaga.
-- * Na primeira manhã depois de ligar sai um lote maior, de quem já está no meio da jornada.
--
-- Para desligar de novo: a mesma chamada com active := false.

select cron.alter_job(
  job_id := (select jobid from cron.job where jobname = 'agora-jornada'),
  active := true
);
