-- Cursos seguem a mesma regra do Mercado: 80% para quem criou, em qualquer canal. Vale para as vendas
-- daqui em diante; as anteriores guardam o percentual da época, e o percentual combinado num curso
-- (cursos.percentual_criador) continua valendo.
create or replace function confirmar_compra_curso(p_compra uuid, p_payment text) returns void
language plpgsql security definer set search_path = public as $$
declare
  k compras_curso;
  c cursos;
  pct numeric;
begin
  select * into k from compras_curso where id = p_compra for update;
  if k.id is null or k.status = 'paga' then return; end if;
  select * into c from cursos where id = k.curso_id;
  pct := case when c.percentual_criador is not null then c.percentual_criador when c.criador_id is null then 0 else 80 end;
  update compras_curso set status = 'paga', paga_em = now(), asaas_payment_id = coalesce(asaas_payment_id, p_payment),
                           percentual_criador = pct, valor_criador = round(k.valor * pct / 100.0, 2)
   where id = k.id;
  if c.criador_id is not null and pct > 0 then
    insert into lancamentos_criador (criador_id, compra_id, tipo, valor, nota)
    values (c.criador_id, k.id, 'venda', round(k.valor * pct / 100.0, 2), format('%s%% de %s', pct, k.valor));
  end if;
end;
$$;

/**
 * O repasse também é o mesmo: quem tem banca com a chave Pix conferida recebe os cursos junto, na sexta.
 * A venda entra 33 dias depois, passado o prazo de desistência e o crédito do cartão (a compra do curso
 * não guarda como a pessoa pagou). Um estorno depois disso desconta do repasse seguinte.
 */
create function mercado_juntar_cursos() returns void
language plpgsql security definer set search_path = public as $$
declare
  x record;
  v numeric;
begin
  for x in select b.id, b.dono from bancas b join criadores c on c.profile_id = b.dono join bancas_privado p on p.banca_id = b.id
            where p.pix_conferido_em is not null and b.status in ('no_ar', 'pausada') loop
    select coalesce(sum(l.valor), 0) into v from lancamentos_criador l
     where l.criador_id = x.dono and (l.tipo not in ('venda', 'estorno')
       or coalesce((select min(s.created_at) from lancamentos_criador s where s.compra_id = l.compra_id and s.tipo = 'venda'), l.created_at) < now() - interval '33 days');
    if v <> 0 then
      insert into lancamentos_criador (criador_id, tipo, valor, nota) values (x.dono, 'repasse', -v, 'Somado ao saldo da sua banca no Mercado');
      insert into banca_lancamentos (banca_id, tipo, valor, nota) values (x.id, 'ajuste', v, 'Vendas dos seus cursos');
    end if;
  end loop;
end;
$$;
revoke execute on function mercado_juntar_cursos() from public, anon, authenticated;
