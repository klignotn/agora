-- Ágora: membros, cupons, encontros, configurações e lista "remover do grupo".
-- Todas as tabelas ficam com RLS ligado e sem políticas: só as Edge Functions
-- (que usam a service role) leem e escrevem. O navegador nunca acessa o banco direto.

create type member_status as enum ('pendente', 'ativo', 'cancelado', 'inadimplente');

create table members (
  id                          uuid primary key default gen_random_uuid(),
  name                        text not null,
  email                       text not null unique,          -- sempre em minúsculas
  whatsapp                    text not null,                 -- só dígitos, com 55 + DDD
  plan                        text not null check (plan in ('mensal', 'anual')),
  payment_method              text not null check (payment_method in ('pix', 'cartao', 'bolsa')),
  price                       numeric(10, 2) not null,       -- valor cobrado por ciclo, já com cupom
  coupon_code                 text,
  status                      member_status not null default 'pendente',
  joined_at                   timestamptz,                   -- data de entrada (primeira ativação)
  last_charge_at              timestamptz,                   -- data da última cobrança paga
  paid_until                  date,                          -- fim do período pago; base da regra dos 7 dias
  asaas_customer_id           text unique,
  asaas_subscription_id       text,
  asaas_pix_authorization_id  text,
  age_confirmed_at            timestamptz not null,          -- "Tenho 18 anos ou mais"
  whatsapp_optin_at           timestamptz not null,          -- "Aceito receber mensagens no WhatsApp"
  welcome_sent_at             timestamptz,
  last_message_error          text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

create index members_status_idx on members (status);

create table coupons (
  code         text primary key check (code = upper(code)),
  percent_off  int not null check (percent_off in (50, 100)),
  max_uses     int check (max_uses is null or max_uses > 0),
  uses         int not null default 0,
  active       boolean not null default true,
  created_at   timestamptz not null default now()
);

-- Reserva um uso do cupom de forma atômica. Devolve o desconto, ou null se inválido/esgotado.
create function redeem_coupon(p_code text) returns int
language sql security definer set search_path = public as $$
  update coupons
     set uses = uses + 1
   where code = upper(trim(p_code))
     and active
     and (max_uses is null or uses < max_uses)
  returning percent_off;
$$;

-- Devolve um uso reservado quando o checkout falha depois da reserva.
create function release_coupon(p_code text) returns void
language sql security definer set search_path = public as $$
  update coupons set uses = greatest(uses - 1, 0) where code = upper(trim(p_code));
$$;

revoke execute on function redeem_coupon(text), release_coupon(text) from public, anon, authenticated;
grant execute on function redeem_coupon(text), release_coupon(text) to service_role;

create table meetings (
  id          uuid primary key default gen_random_uuid(),
  date        date not null,
  name        text not null default 'Porta de Prata',   -- o encontro é sempre às 21h (Brasília)
  created_at  timestamptz not null default now(),
  unique (date, name)
);

create table settings (
  key    text primary key,
  value  text not null
);

create table removal_queue (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references members (id) on delete cascade,
  reason      text not null check (reason in ('cancelado', 'inadimplente')),
  created_at  timestamptz not null default now(),
  removed_at  timestamptz                               -- preenchido quando o admin marca "já removi"
);

create index removal_queue_pending_idx on removal_queue (created_at) where removed_at is null;

-- Eventos de webhook já processados (o Asaas entrega "pelo menos uma vez").
create table webhook_events (
  id           text primary key,
  event        text not null,
  received_at  timestamptz not null default now()
);

alter table members        enable row level security;
alter table coupons        enable row level security;
alter table meetings       enable row level security;
alter table settings       enable row level security;
alter table removal_queue  enable row level security;
alter table webhook_events enable row level security;

-- Datas já divulgadas na landing page.
insert into meetings (date, name) values
  ('2026-12-23', 'Porta de Prata'),
  ('2027-01-22', 'Porta de Prata'),
  ('2027-02-20', 'Porta de Prata'),
  ('2027-03-20', 'Segundo Selo');
