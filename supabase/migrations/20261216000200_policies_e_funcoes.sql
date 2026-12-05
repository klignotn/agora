-- Faxina de desempenho e de segurança, sem mudar o que cada pessoa pode ver ou fazer.
--
-- 1. Policies: 30 policies chamavam auth.uid() direto, e o Postgres reavaliava a função a cada
--    linha. Com (select auth.uid()) ela roda uma vez por consulta (lint auth_rls_initplan do
--    Supabase). As condições continuam as mesmas.
--
-- 2. Funções: 14 funções auxiliares podiam ser chamadas pela API por quem está logado (e algumas
--    pelo anon, via PUBLIC), mas o site não chama nenhuma delas, e elas não aparecem em policy,
--    default, check, view nem índice. Continuam funcionando por dentro, porque as funções que as
--    usam rodam como dono (security definer). Só deixam de ser chamáveis por anon e authenticated.
--    nivel_pratica continua para quem está logado (grant da 20261202000300), mas sai do anon, que a
--    herdava do PUBLIC sem precisar.
--
-- supabase/testes/privilegios.sql confere a lista de funções chamáveis: função nova exposta sem
-- entrar lá faz o teste falhar.

begin;

-- 1. Policies ------------------------------------------------------------------------------

alter policy "minhas insígnias" on badges
  using (profile_id = (select auth.uid()) or is_staff());
alter policy "meus ofícios" on daily_offices
  using (profile_id = (select auth.uid()) or is_staff());
alter policy "meu florilégio" on florilegio
  using (profile_id = (select auth.uid()));
alter policy "ler o próprio histórico" on grade_history
  using (profile_id = (select auth.uid()));
alter policy "meus convites" on invites
  using (sponsor_id = (select auth.uid()));
alter policy "apagar minhas análises" on journal_analyses
  using (profile_id = (select auth.uid()));
alter policy "minhas análises" on journal_analyses
  using (profile_id = (select auth.uid()));
alter policy "meu diário" on journal_entries
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
alter policy "minhas presenças em encontros" on meeting_presence
  using (profile_id = (select auth.uid()) or is_staff());
alter policy "apagar rascunho" on member_monographs
  using (profile_id = (select auth.uid()) and status = 'rascunho');
alter policy "criar monografia" on member_monographs
  with check (profile_id = (select auth.uid()));
alter policy "editar monografia" on member_monographs
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
alter policy "minhas monografias" on member_monographs
  using (profile_id = (select auth.uid()));
alter policy "minhas avaliações" on monograph_reviews
  using (reviewer_id = (select auth.uid()));
alter policy "meus pedidos de livro" on pedidos_livro
  using (profile_id = (select auth.uid()));
alter policy "minhas sessões" on practice_sessions
  using (profile_id = (select auth.uid()));
alter policy "desmarcar prática" on praticas_agendadas
  using (profile_id = (select auth.uid()));
alter policy "minhas práticas marcadas" on praticas_agendadas
  using (profile_id = (select auth.uid()));
alter policy "minhas presenças" on presencas
  using (profile_id = (select auth.uid()) or is_staff());
alter policy "editar o próprio perfil" on profiles
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));
alter policy "ler o próprio id" on profiles
  using (id = (select auth.uid()));
alter policy "minhas anotações" on reading_notes
  using (profile_id = (select auth.uid()))
  with check (profile_id = (select auth.uid()));
alter policy "desmarcar leitura" on reading_progress
  using (profile_id = (select auth.uid()));
alter policy "marcar leitura" on reading_progress
  with check (profile_id = (select auth.uid()) and reading_allowed(reading_id));
alter policy "minhas leituras" on reading_progress
  using (profile_id = (select auth.uid()));
alter policy "minhas relações" on relationships
  using ((select auth.uid()) = member_a or (select auth.uid()) = member_b);
alter policy "minhas sortes" on sortes
  using (profile_id = (select auth.uid()));
alter policy "ver os próprios papéis" on staff_roles
  using (profile_id = (select auth.uid()));
alter policy "meus pedidos de troca" on swap_requests
  using (profile_id = (select auth.uid()));
alter policy "minhas aberturas" on text_opens
  using (profile_id = (select auth.uid()));

-- 2. Funções que o navegador não usa -------------------------------------------------------

revoke execute on function
  assinante_anual(uuid), award_badges(), bloqueio_entre(uuid, uuid), mansao_nome(integer),
  montar_anexo(jsonb), next_seal_date(), planeta_do_dia(date), posso_ver_post(uuid),
  relacao_com(uuid), sala_par(uuid, uuid), sao_companheiros(uuid, uuid), sou_da_dupla(uuid),
  vigil_open(), week_start_br()
from public, anon, authenticated;

revoke execute on function nivel_pratica(integer) from public, anon;

commit;
