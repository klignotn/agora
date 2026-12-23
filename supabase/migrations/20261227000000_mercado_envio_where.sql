-- O Supabase recusa, no que vem do site, todo update ou delete sem "where" (extensão safeupdate). A conta do Melhor
-- Envio é uma linha só, e estas duas funções não diziam qual: a autorização era aceita e a chave não ficava guardada.
-- supabase/testes/privilegios.sql agora confere isso em todas as funções.

create or replace function mercado_envio_guardar(p_acesso text, p_renovacao text, p_segundos int, p_nova boolean) returns void
language sql security definer set search_path = public as $$
  update mercado_envio_conta set acesso = p_acesso, renovacao = p_renovacao, vence_em = now() + make_interval(secs => p_segundos), renovada_em = now(), renovando_em = null,
    conectada_em = case when p_nova then now() else conectada_em end
  where so_uma;
$$;

create or replace function mercado_envio_chave(p_ja boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c mercado_envio_conta;
begin
  select * into c from mercado_envio_conta where so_uma for update;
  if c.acesso is null then return null; end if;
  if (c.vence_em < now() or c.renovada_em < now() - interval '7 days' or (p_ja and c.renovada_em < now() - interval '5 minutes')) and coalesce(c.renovando_em < now() - interval '2 minutes', true) then
    update mercado_envio_conta set renovando_em = now() where so_uma;
    return jsonb_build_object('acesso', c.acesso, 'vale', c.vence_em > now(), 'renovacao', c.renovacao);
  end if;
  return jsonb_build_object('acesso', c.acesso, 'vale', c.vence_em > now());
end;
$$;
