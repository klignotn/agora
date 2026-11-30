-- =====================================================================
-- Login com Google: a conta nasce sem a confirmação de 18 anos e dos termos.
-- O portal pede a confirmação (ou usa a caixa marcada no cadastro) e chama confirmar_idade().
-- Quem assinou já confirmou no checkout: a data vem de members.
-- =====================================================================

update profiles p set age_confirmed_at = m.age_confirmed_at
  from members m
 where m.profile_id = p.id and p.age_confirmed_at is null;

create function confirmar_idade() returns timestamptz
language sql security definer set search_path = public as $$
  update profiles set age_confirmed_at = coalesce(age_confirmed_at, now())
   where id = auth.uid()
  returning age_confirmed_at;
$$;

revoke execute on function confirmar_idade() from public, anon;
grant execute on function confirmar_idade() to authenticated;
