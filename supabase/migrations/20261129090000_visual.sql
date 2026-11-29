-- Identidade visual: dois dados que as telas novas precisam.
-- * check_coupon: mostra o desconto no resumo da assinatura sem gastar o cupom.
-- * my_profile.subscription.welcome_sent_at: acende o passo "Mensagem no WhatsApp" na página de pagamento.

/** Desconto do cupom (50 ou 100), ou null se inválido ou esgotado. Não reserva o uso. */
create function check_coupon(p_code text) returns int
language sql stable security definer set search_path = public as $$
  select percent_off from coupons
   where code = upper(trim(p_code)) and active and (max_uses is null or uses < max_uses);
$$;
revoke execute on function check_coupon(text) from public, anon;
grant execute on function check_coupon(text) to authenticated;

create or replace function my_profile() returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(p) - 'staff_notes' - 'pending_invite' || jsonb_build_object(
    'email', u.email,
    'subgrade', subgrade_for(p.grade_level, p.grade_since),
    'moons_in_grade', moons_since(p.grade_since),
    'subscribed', has_active_subscription(),
    'subscription', (
      select jsonb_build_object('status', m.status, 'plan', m.plan, 'paid_until', m.paid_until,
                                'joined_at', m.joined_at, 'payment_method', m.payment_method,
                                'price', m.price, 'updated_at', m.updated_at,
                                'last_charge_at', m.last_charge_at, 'welcome_sent_at', m.welcome_sent_at)
        from members m where m.profile_id = p.id),
    'history', coalesce((
      select jsonb_agg(jsonb_build_object('from', h.from_level, 'to', h.to_level, 'at', h.created_at) order by h.created_at)
        from grade_history h where h.profile_id = p.id), '[]'::jsonb)
  )
  from profiles p
  join auth.users u on u.id = p.id
  where p.id = auth.uid();
$$;
