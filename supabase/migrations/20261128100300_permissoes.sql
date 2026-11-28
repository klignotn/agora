-- Permissões explícitas da API para o navegador. Este projeto não concede acesso automático às
-- tabelas novas (anon/authenticated), então cada acesso do portal é liberado aqui. O RLS continua
-- decidindo quais linhas cada pessoa vê.

grant usage on schema public to anon, authenticated;

-- Públicas (a escada e as datas)
grant select on subgrades to anon, authenticated;
grant select on meetings  to anon, authenticated;

-- Do membro logado
grant select on grade_history to authenticated;
grant select, insert, delete on reading_progress to authenticated;
grant select, delete on member_monographs to authenticated;
grant select, insert, update, delete on journal_entries to authenticated;
