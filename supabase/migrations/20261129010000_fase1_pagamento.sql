-- Fase 1: pagamento funcionando e conta única.
--
-- 1) Causa da falha do checkout (log de 28/11, 18:43): "permission denied for table members".
--    Este projeto não concede privilégios automáticos nem ao service_role, que as Edge Functions
--    usam. Concede agora em todas as tabelas, sequências e funções, e para as que vierem depois.
-- 2) A assinatura passa a apontar para a conta (members.profile_id), não mais para o e-mail.

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
alter default privileges in schema public grant all on sequences to service_role;
alter default privileges in schema public grant execute on functions to service_role;

-- ---------- Assinatura ligada à conta ----------

alter table members add column profile_id uuid unique references profiles (id) on delete set null;

-- Liga os membros que já existem às contas com o mesmo e-mail confirmado.
update members m set profile_id = u.id
  from auth.users u
 where lower(u.email) = lower(m.email)
   and u.email_confirmed_at is not null
   and m.profile_id is null;

-- Quem assinou antes de ter conta fica ligado quando confirmar o e-mail da conta.
create function link_member_on_confirm() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.email_confirmed_at is not null and exists (select 1 from profiles where id = new.id) then
    update members set profile_id = new.id
     where lower(email) = lower(new.email) and profile_id is null
       and not exists (select 1 from members where profile_id = new.id);
  end if;
  return new;
end;
$$;

create trigger on_auth_user_confirmed
  after insert or update of email_confirmed_at on auth.users
  for each row execute function link_member_on_confirm();

-- O perfil é criado por outro gatilho na inserção; o vínculo roda depois dele (ordem alfabética:
-- on_auth_user_confirmed < on_auth_user_created), então repete a ligação ao criar o perfil.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, name, age_confirmed_at)
  values (
    new.id,
    left(trim(coalesce(new.raw_user_meta_data ->> 'name', '')), 120),
    case when new.raw_user_meta_data ? 'age_confirmed_at' then now() end
  );
  if new.email_confirmed_at is not null then
    update members set profile_id = new.id
     where lower(email) = lower(new.email) and profile_id is null;
  end if;
  return new;
end;
$$;

-- O acesso de assinante passa a depender do vínculo com a conta.
create or replace function has_active_subscription() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from members where profile_id = auth.uid() and status = 'ativo');
$$;

create or replace function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
    'subscription', (
      select jsonb_build_object('status', m.status, 'plan', m.plan, 'paid_until', m.paid_until,
                                'joined_at', m.joined_at, 'payment_method', m.payment_method,
                                'price', m.price, 'updated_at', m.updated_at)
        from members m where m.profile_id = p.id),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at) order by h.created_at)
        from grade_history h where h.profile_id = p.id), '[]'::jsonb)
  )
  from profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid();
$$;

revoke execute on function link_member_on_confirm() from public, anon, authenticated;
