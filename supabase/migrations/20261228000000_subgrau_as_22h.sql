-- Na noite de encontro, o subgrau vira às 22h de Brasília, depois do rito, e não mais à meia-noite que
-- abre o dia. É a mesma hora da cena da passagem no Início (js/passagem.js). A entrada no Grau I e os
-- selos continuam às 21h30 (promote_due), e as luas dos requisitos (moons_since) seguem contadas por dia.

create or replace function subgrade_for(p_level int, p_since timestamptz) returns int
language sql stable security definer set search_path = public as $$
  select case
    when not exists (select 1 from subgrades where grade_level = p_level) then 1
    else least(4, 1 + (
      select count(distinct date)::int from meetings
       where date > (p_since at time zone 'America/Sao_Paulo')::date
         and (date + time '22:00') at time zone 'America/Sao_Paulo' <= now()
    ))
  end;
$$;
