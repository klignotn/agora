-- A aba Assinaturas do painel (planos, preços, forma de pagamento, cupons, bolsas, fila de remoção do
-- grupo e o link do grupo) passa a ser só do fundador. Antes era do papel "membros".
-- has_role(array[]::text[]) só é verdadeiro para o fundador. Livros impressos continua com "membros".

drop policy if exists "membros lê" on members;
drop policy if exists "membros atualiza" on members;
drop policy if exists "membros: remoção" on removal_queue;
drop policy if exists "membros: cupons" on coupons;
drop policy if exists "membros: ajustes" on settings;

create policy "fundador lê assinaturas" on members for select to authenticated
  using (has_role(array[]::text[]));
create policy "fundador atualiza assinaturas" on members for update to authenticated
  using (has_role(array[]::text[])) with check (has_role(array[]::text[]));
create policy "fundador: remoção do grupo" on removal_queue for all to authenticated
  using (has_role(array[]::text[])) with check (has_role(array[]::text[]));
create policy "fundador: cupons" on coupons for all to authenticated
  using (has_role(array[]::text[])) with check (has_role(array[]::text[]));
create policy "fundador: ajustes" on settings for all to authenticated
  using (has_role(array[]::text[]) and key <> 'founder_claim_code')
  with check (has_role(array[]::text[]) and key <> 'founder_claim_code');

-- Bolsas dos padrinhos (aparecem na aba Assinaturas): também só o fundador.
create or replace function staff_bolsas_padrinhos() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform require_role(array[]::text[]);
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'padrinho', p.name,
             'grau', p.grade_level,
             'afilhados', a.afilhados,
             'assinantes', a.assinantes,
             'bolsas', coalesce((
               select jsonb_agg(jsonb_build_object('cupom', b.cupom, 'usada', c.uses >= coalesce(c.max_uses, 1), 'ativa', c.active, 'desde', b.created_at) order by b.ordem)
                 from bolsas_padrinho b join coupons c on c.code = b.cupom
                where b.padrinho_id = a.padrinho_id), '[]'::jsonb))
           order by a.assinantes desc, p.name)
      from afilhados_assinantes() a join profiles p on p.id = a.padrinho_id), '[]'::jsonb);
end;
$$;

-- Conferência: nenhuma regra dessas tabelas deve continuar liberando o papel "membros".
select tablename, policyname from pg_policies
 where schemaname = 'public' and tablename in ('members', 'removal_queue', 'coupons', 'settings')
 order by 1, 2;
