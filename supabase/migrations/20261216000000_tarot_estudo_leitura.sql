-- A aba Leituras do diário (js/diario.js) lê as notas das lâminas direto de tarot_estudo.
-- A tabela tinha RLS e a policy "meu estudo do tarô" (cada um lê só as suas linhas), mas
-- faltava o grant de leitura: a consulta voltava "permission denied" e a aba escondia o erro,
-- então as notas do tarô nunca apareciam ali. A escrita continua só por tarot_marcar.

grant select on public.tarot_estudo to authenticated;
