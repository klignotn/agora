-- Redefinir a senha de alguém pelo painel (ficha do membro), para quem não consegue usar o
-- "esqueci a senha" (email que não chega, endereço antigo...).
--
-- * Só os papéis 'membros' e 'fundador'. A senha de quem é da equipe só o fundador redefine,
--   para ninguém tomar uma conta com mais poder que a sua.
-- * A senha nova vale na hora; as sessões abertas da pessoa são encerradas e o email passa a
--   contar como confirmado (quem redefiniu conferiu a identidade). Ao entrar, o portal pede que a
--   pessoa troque a senha provisória por uma sua (user_metadata.trocar_senha).
-- * Fica no audit_log quem redefiniu e quando, nunca a senha.

begin;

create or replace function staff_set_password(p_id uuid, p_senha text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform require_role(array['membros']);
  if length(coalesce(p_senha, '')) < 8 then
    raise exception 'A senha precisa ter pelo menos 8 caracteres.' using errcode = '22023';
  end if;
  if exists (select 1 from staff_roles where profile_id = p_id)
     and not exists (select 1 from staff_roles where profile_id = auth.uid() and role = 'fundador') then
    raise exception 'A senha de quem é da equipe só o fundador redefine.' using errcode = '42501';
  end if;

  update auth.users
     set encrypted_password = extensions.crypt(p_senha, extensions.gen_salt('bf')),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"trocar_senha": true}'::jsonb,
         updated_at = now()
   where id = p_id;
  if not found then raise exception 'Conta não encontrada.' using errcode = 'P0002'; end if;

  delete from auth.sessions where user_id = p_id;

  insert into audit_log (actor, table_name, op, row_id, new_data)
  values (auth.uid(), 'auth.users', 'redefinir_senha', p_id::text, '{}'::jsonb);
end;
$$;

revoke execute on function staff_set_password(uuid, text) from public, anon;
grant execute on function staff_set_password(uuid, text) to authenticated;

commit;
