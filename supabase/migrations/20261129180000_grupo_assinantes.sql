-- Grupo de WhatsApp exclusivo dos assinantes.
-- O link fica só no banco (settings.group_link, editável no painel em Assinaturas → Link do grupo)
-- e sai apenas para quem tem assinatura ativa (ou é da equipe): no portal e na página de pagamento.
-- O link nunca vai para o repositório nem para o código do site, que são públicos:
-- cadastre-o pelo painel (aplicado em 29/11/2026 com o link já salvo no banco).
begin;

/** Link do grupo dos assinantes, ou null para quem não assina. */
create function grupo_assinantes() returns text
language sql stable security definer set search_path = public as $$
  select case when has_active_subscription() then (select value from settings where key = 'group_link') end
$$;
revoke execute on function grupo_assinantes() from public, anon;
grant execute on function grupo_assinantes() to authenticated;

commit;
