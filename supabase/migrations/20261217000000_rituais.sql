-- Rituais coletivos pagos (inscrição avulsa, sem conta): o primeiro é o de Clauneck na virada de 2027.
-- Só as Edge Functions (service_role) leem e escrevem; o navegador vê as vagas pelo GET do checkout.

create table if not exists rituais (
  slug text primary key,
  titulo text not null,
  preco numeric(10,2) not null check (preco > 0),
  -- Lotes com virada real: [{"preco": 35, "ate": "2026-12-20T23:59:59-03:00"}, ...]. Vazio = vale `preco`.
  lotes jsonb not null default '[]',
  vagas int check (vagas is null or vagas > 0),          -- null = sem limite
  inscricoes_ate timestamptz not null,
  ritual_em timestamptz not null,
  created_at timestamptz not null default now()
);

create table if not exists inscricoes_ritual (
  id uuid primary key default gen_random_uuid(),
  ritual text not null references rituais(slug),
  nome_ritual text not null check (length(nome_ritual) between 3 and 120),
  email text not null,
  whatsapp text,
  valor numeric(10,2) not null,
  status text not null default 'pendente' check (status in ('pendente', 'paga', 'cancelada', 'estornada')),
  asaas_customer_id text,
  asaas_payment_id text,
  criada_em timestamptz not null default now(),
  paga_em timestamptz
);
create index if not exists inscricoes_ritual_ritual_status on inscricoes_ritual (ritual, status);

alter table rituais enable row level security;
alter table inscricoes_ritual enable row level security;
revoke all on rituais, inscricoes_ritual from public, anon, authenticated;
grant select, insert, update on rituais, inscricoes_ritual to service_role;

-- CONFIRME preço, vagas e horários antes de aplicar.
insert into rituais (slug, titulo, preco, vagas, inscricoes_ate, ritual_em)
values ('clauneck-2027', 'Ritual de Ano-Novo com Clauneck', 35, null,
        '2026-12-31 18:00:00-03', '2026-12-31 23:00:00-03')
on conflict (slug) do nothing;

-- Uma inscrição pendente segura a vaga por 30 minutos (o tempo de pagar); depois, deixa de contar.
create or replace function vagas_ocupadas(p_slug text) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from inscricoes_ritual
  where ritual = p_slug
    and (status = 'paga' or (status = 'pendente' and criada_em > now() - interval '30 minutes'));
$$;

create or replace function preco_ritual(r rituais) returns numeric
language sql stable set search_path = public as $$
  select coalesce(
    (select (l->>'preco')::numeric from jsonb_array_elements(r.lotes) l
      where (l->>'ate')::timestamptz > now() order by (l->>'ate')::timestamptz limit 1),
    r.preco);
$$;

create or replace function iniciar_inscricao_ritual(p_ritual text, p_nome text, p_email text, p_whatsapp text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r rituais;
  v numeric;
  novo uuid;
begin
  select * into r from rituais where slug = p_ritual for update;
  if r.slug is null then raise exception 'Ritual não encontrado.'; end if;
  if now() >= r.inscricoes_ate then raise exception 'As inscrições se encerraram.'; end if;
  if r.vagas is not null and vagas_ocupadas(r.slug) >= r.vagas then raise exception 'As vagas se esgotaram.'; end if;
  v := preco_ritual(r);
  insert into inscricoes_ritual (ritual, nome_ritual, email, whatsapp, valor)
  values (r.slug, p_nome, lower(p_email), p_whatsapp, v) returning id into novo;
  return jsonb_build_object('id', novo, 'valor', v, 'titulo', r.titulo);
end $$;

create or replace function confirmar_inscricao_ritual(p_id uuid, p_payment text) returns void
language sql security definer set search_path = public as $$
  update inscricoes_ritual set status = 'paga', paga_em = now(), asaas_payment_id = coalesce(asaas_payment_id, p_payment)
  where id = p_id and status <> 'paga';
$$;

create or replace function estornar_inscricao_ritual(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update inscricoes_ritual set status = 'estornada' where id = p_id;
$$;

create or replace function vagas_ritual(p_slug text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', r.vagas,
    'vendidas', (select count(*) from inscricoes_ritual i where i.ritual = r.slug and i.status = 'paga'),
    'abertas', now() < r.inscricoes_ate)
  from rituais r where r.slug = p_slug;
$$;

revoke execute on function vagas_ocupadas(text), preco_ritual(rituais), iniciar_inscricao_ritual(text, text, text, text),
  confirmar_inscricao_ritual(uuid, text), estornar_inscricao_ritual(uuid), vagas_ritual(text) from public, anon, authenticated;
grant execute on function vagas_ocupadas(text), preco_ritual(rituais), iniciar_inscricao_ritual(text, text, text, text),
  confirmar_inscricao_ritual(uuid, text), estornar_inscricao_ritual(uuid), vagas_ritual(text) to service_role;
