-- Magia na Prática: a vitrine dos assinantes.
-- Quatro tipos de conteúdo: o ritual do mês, oficinas práticas, a biblioteca (PDFs) e o encontro ao vivo
-- de perguntas e respostas (com a gravação depois). Todo mundo que entra no portal vê o título, o
-- resumo e a prévia de cada item; o texto completo, os arquivos, o vídeo e o link da sala só vêm para
-- quem assina (ou é da equipe). Os membros nunca leem a tabela direto: só por magia_lista().
-- Os arquivos ficam no bucket privado "magia", que só assinantes e equipe leem.
-- A equipe (escada e ritos) publica pelo painel, aba Conteúdo, tipo "Magia na Prática".
begin;

create table magia (
  id            uuid primary key default gen_random_uuid(),
  kind          text not null check (kind in ('ritual', 'oficina', 'biblioteca', 'ao_vivo')),
  title         text not null check (length(title) between 1 and 200),
  summary       text check (length(summary) <= 600),      -- aparece para todos
  preview       text check (length(preview) <= 2000),     -- prévia (primeiro parágrafo), para todos
  body          text check (length(body) <= 100000),      -- texto completo (markdown), só assinantes
  pdf_path      text,
  audio_path    text,
  youtube_id    text check (youtube_id ~ '^[A-Za-z0-9_-]{11}$'),
  link          text check (link ~ '^https://'),          -- sala do encontro ao vivo
  starts_at     timestamptz,                              -- data do encontro ao vivo
  duration_min  int check (duration_min between 0 and 600),
  published     boolean not null default true,
  position      int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index magia_ordem on magia (kind, position, created_at desc);

alter table magia enable row level security;
create policy "equipe: magia" on magia for all to authenticated
  using (has_role(array['escada', 'ritos'])) with check (has_role(array['escada', 'ritos']));
grant select, insert, update, delete on magia to authenticated;

/**
 * A vitrine: todos os itens publicados, com título, resumo e prévia para todos.
 * Para assinantes (e equipe), também o texto completo, arquivos, vídeo e o link da sala.
 */
create or replace function magia_lista() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  assina boolean := has_active_subscription();
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  return jsonb_build_object(
    'assinante', assina,
    'itens', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', m.id, 'kind', m.kind, 'title', m.title, 'summary', m.summary, 'preview', m.preview,
               'starts_at', m.starts_at, 'duration_min', m.duration_min, 'created_at', m.created_at,
               'tem_pdf', m.pdf_path is not null, 'tem_audio', m.audio_path is not null,
               'tem_video', m.youtube_id is not null, 'tem_texto', m.body is not null,
               'locked', not assina)
             || case when assina then jsonb_build_object('body', m.body, 'pdf_path', m.pdf_path, 'audio_path', m.audio_path,
                                                         'youtube_id', m.youtube_id, 'link', m.link)
                     else '{}'::jsonb end
             order by m.kind, m.position, m.created_at desc)
        from magia m where m.published), '[]'::jsonb));
end;
$$;
revoke execute on function magia_lista() from public, anon;
grant execute on function magia_lista() to authenticated;

-- Arquivos: bucket privado; lê quem assina, publica a equipe.
insert into storage.buckets (id, name, public) values ('magia', 'magia', false) on conflict (id) do nothing;
create policy "assinantes leem magia" on storage.objects for select to authenticated
  using (bucket_id = 'magia' and public.has_active_subscription());
create policy "equipe envia magia" on storage.objects for insert to authenticated
  with check (bucket_id = 'magia' and public.has_role(array['escada', 'ritos']));
create policy "equipe troca magia" on storage.objects for update to authenticated
  using (bucket_id = 'magia' and public.has_role(array['escada', 'ritos']));
create policy "equipe apaga magia" on storage.objects for delete to authenticated
  using (bucket_id = 'magia' and public.has_role(array['escada', 'ritos']));

commit;
