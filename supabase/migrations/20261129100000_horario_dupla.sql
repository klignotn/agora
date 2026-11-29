-- Horário da conversa da dupla: só terça ou sábado, às 21h (Brasília). A dupla escolhe o dia.
-- Horários antigos fora dessas opções são apagados; a dupla escolhe de novo no portal.

update relationships set weekday = null, time_local = null
 where kind = 'irmao_selo' and weekday is not null
   and not (weekday in (2, 6) and time_local = time '21:00');

alter table relationships add constraint relationships_horario_dupla
  check (weekday is null or (weekday in (2, 6) and time_local = time '21:00'));

/** Dia da conversa semanal: terça (2) ou sábado (6), sempre às 21h. A hora enviada é ignorada. */
create or replace function set_seal_schedule(p_group uuid, p_weekday int, p_time time) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not in_my_seal_group(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  if p_weekday is not null and p_weekday not in (2, 6) then
    raise exception 'A conversa da dupla é na terça ou no sábado, às 21h.' using errcode = '22023';
  end if;
  update relationships
     set weekday = p_weekday, time_local = case when p_weekday is null then null else time '21:00' end,
         schedule_by = auth.uid(), schedule_at = now()
   where group_id = p_group and ended_at is null;
end;
$$;
