-- Vídeo da dupla dentro do site, direto entre os aparelhos (WebRTC), sem servidor de vídeo.
--  * Os recados para os aparelhos se acharem passam pelo Supabase Realtime, num canal privado
--    "video:<group_id>". Só quem é da dupla (ou trio) atual entra nele: as regras abaixo, em
--    realtime.messages, valem para broadcast e presence.
--  * Áudio e vídeo não passam por aqui: vão criptografados de um aparelho ao outro.
--  * video_tentativas guarda só se a ligação conectou ou falhou e por qual caminho (sem conteúdo),
--    para decidir com números se vale ter um servidor de retransmissão (TURN).

create table if not exists video_tentativas (
  id          bigint generated always as identity primary key,
  group_id    uuid not null,
  profile_id  uuid not null references profiles (id) on delete cascade,
  resultado   text not null check (resultado in ('conectou', 'falhou')),
  rota        text check (rota in ('host', 'srflx', 'prflx', 'relay')),
  segundos    int check (segundos between 0 and 600),
  navegador   text check (length(navegador) <= 60),
  created_at  timestamptz not null default now()
);
create index if not exists video_tentativas_quando_idx on video_tentativas (created_at);
create index if not exists video_tentativas_pessoa_idx on video_tentativas (profile_id);
-- Sem políticas: ninguém lê nem escreve direto; só pela função abaixo (e a equipe, pelo SQL).
alter table video_tentativas enable row level security;

/** Registra uma tentativa de ligação da dupla: conectou ou falhou, e por qual caminho. */
create or replace function registrar_video(p_group uuid, p_resultado text, p_rota text default null,
                                           p_segundos int default null, p_navegador text default null)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if not sou_da_dupla(p_group) then raise exception 'Você não faz parte desta dupla.' using errcode = '42501'; end if;
  if p_resultado not in ('conectou', 'falhou') then raise exception 'Resultado inválido.' using errcode = '22023'; end if;
  insert into video_tentativas (group_id, profile_id, resultado, rota, segundos, navegador)
  values (p_group, auth.uid(), p_resultado,
          case when p_rota in ('host', 'srflx', 'prflx', 'relay') then p_rota end,
          least(greatest(coalesce(p_segundos, 0), 0), 600),
          left(nullif(btrim(p_navegador), ''), 60));
end;
$$;

/** O canal do Realtime é o da dupla atual de quem pede? Tópico: video:<group_id>. */
create or replace function pode_usar_canal_video(p_topic text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if p_topic is null or p_topic !~ '^video:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return sou_da_dupla(substring(p_topic from 7)::uuid);
end;
$$;

revoke execute on function registrar_video(uuid, text, text, int, text), pode_usar_canal_video(text) from public, anon;
grant execute on function registrar_video(uuid, text, text, int, text), pode_usar_canal_video(text) to authenticated;

drop policy if exists "vídeo da dupla: ouvir" on realtime.messages;
create policy "vídeo da dupla: ouvir" on realtime.messages for select to authenticated
  using (realtime.messages.extension in ('broadcast', 'presence') and public.pode_usar_canal_video(realtime.topic()));

drop policy if exists "vídeo da dupla: falar" on realtime.messages;
create policy "vídeo da dupla: falar" on realtime.messages for insert to authenticated
  with check (realtime.messages.extension in ('broadcast', 'presence') and public.pode_usar_canal_video(realtime.topic()));
