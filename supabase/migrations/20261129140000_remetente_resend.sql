-- Remetente dos e-mails do sistema (fila email_outbox → Resend).
-- O domínio de envio verificado na Resend é mail.novaagora.org.
begin;
insert into settings (key, value) values ('email_from', 'Ágora <nao-responda@mail.novaagora.org>')
on conflict (key) do update set value = excluded.value;
commit;
