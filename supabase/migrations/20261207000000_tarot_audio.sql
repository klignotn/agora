-- Tarô: áudio das aulas e a prévia gratuita.
--  * tarot_aulas.audio_path: a aula gravada, no bucket privado "magia" (pasta tarot/).
--  * tarot_aulas.gratuita: a aula que abre para todos com conta, como prévia (o Louco).
--    O texto e o áudio dela saem de tarot_aula() para quem não assina; marcadores e conquistas,
--    não (tarot_marcar continua só para quem assina).

alter table tarot_aulas
  add column if not exists audio_path text,
  add column if not exists gratuita boolean not null default false;

update tarot_aulas set gratuita = true where numero = 0;

create or replace function tarot_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object(
    'assinante', has_active_subscription(),
    'aulas', coalesce((
      select jsonb_agg(jsonb_build_object(
               'numero', a.numero, 'nome', a.nome, 'palavras_chave', a.palavras_chave, 'resumo', a.resumo,
               'novo', coalesce(a.novo_ate > now(), false),
               'gratuita', a.gratuita, 'tem_audio', a.audio_path is not null,
               'aberta', e.aberta_em is not null, 'estudada', e.estudada_em is not null,
               'guardada', coalesce(e.guardada, false), 'tem_nota', coalesce(length(e.nota), 0) > 0,
               'companheiros', (select count(*) from tarot_estudo t
                                 where t.numero = a.numero and t.estudada_em is not null
                                   and t.profile_id in (select companheiros_ids(eu))))
             order by a.numero)
        from tarot_aulas a left join tarot_estudo e on e.profile_id = eu and e.numero = a.numero
       where a.published), '[]'::jsonb));
end;
$$;

/** Abre uma aula (para quem assina, ou a aula gratuita para todos) e marca que foi aberta. */
create or replace function tarot_aula(p_numero int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  eu uuid := auth.uid();
  a tarot_aulas;
  e tarot_estudo;
begin
  if eu is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into a from tarot_aulas where numero = p_numero and published;
  if a.numero is null then raise exception 'Aula não encontrada.' using errcode = '22023'; end if;
  if not a.gratuita and not has_active_subscription() then
    raise exception 'As aulas do tarô são para assinantes.' using errcode = '42501';
  end if;
  insert into tarot_estudo (profile_id, numero, aberta_em) values (eu, p_numero, now())
  on conflict (profile_id, numero) do update set aberta_em = coalesce(tarot_estudo.aberta_em, now())
  returning * into e;
  return jsonb_build_object(
    'numero', a.numero, 'nome', a.nome, 'palavras_chave', a.palavras_chave, 'corpo', a.corpo, 'creditos', a.creditos,
    'audio_path', a.audio_path, 'gratuita', a.gratuita,
    'estudada', e.estudada_em is not null, 'estudada_em', e.estudada_em, 'guardada', e.guardada, 'nota', e.nota,
    'companheiros', coalesce((
      select jsonb_agg(pessoa_resumo(p) order by t.estudada_em desc)
        from tarot_estudo t join profiles p on p.id = t.profile_id
       where t.numero = p_numero and t.estudada_em is not null and t.profile_id in (select companheiros_ids(eu))), '[]'::jsonb));
end;
$$;

revoke execute on function tarot_lista(), tarot_aula(int) from public, anon;
grant execute on function tarot_lista(), tarot_aula(int) to authenticated;

-- O áudio da aula gratuita também pode ser lido por quem não assina (os outros seguem a regra
-- "assinantes leem magia").
create or replace function tarot_audio_gratuito(p_name text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from tarot_aulas where gratuita and published and audio_path = p_name);
$$;
revoke execute on function tarot_audio_gratuito(text) from public, anon;
grant execute on function tarot_audio_gratuito(text) to authenticated;

drop policy if exists "prévia gratuita do tarô" on storage.objects;
create policy "prévia gratuita do tarô" on storage.objects for select to authenticated
  using (bucket_id = 'magia' and public.tarot_audio_gratuito(name));
