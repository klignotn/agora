-- Ajustes das funções de assinantes.
-- 1. Funil do painel: "Plano anual" passa a contar também o anual com livro.
-- 2. "Baixar meus dados": o endereço de entrega e as pausas, que não têm política de leitura direta.

-- 1. staff_funil: troca só o filtro do pct_anual, sem reescrever o resto da função.
do $$
declare
  def text := pg_get_functiondef('public.staff_funil(integer)'::regprocedure);
begin
  if position('plan = ''anual'')' in def) = 0 then
    raise exception 'staff_funil mudou: o filtro do pct_anual não foi encontrado.';
  end if;
  execute replace(def, 'plan = ''anual'')', 'plan in (''anual'', ''anual_livro''))');
end;
$$;

-- 2. Os dados de assinatura que a pessoa não consegue ler direto pelas tabelas.
create or replace function meus_dados_assinatura() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  m members;
begin
  if auth.uid() is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select * into m from members where profile_id = auth.uid();
  if m.id is null then return null; end if;
  return jsonb_build_object(
    'endereco_de_entrega', m.endereco,
    'pausas', coalesce((select jsonb_agg(jsonb_build_object('inicio', p.inicio, 'ate', p.ate, 'meses', p.meses,
                                                           'pedida_em', p.pedida_em, 'retomada_em', p.retomada_em) order by p.pedida_em)
                          from pausas p where p.member_id = m.id), '[]'::jsonb));
end;
$$;
revoke execute on function meus_dados_assinatura() from public, anon;
grant execute on function meus_dados_assinatura() to authenticated;
