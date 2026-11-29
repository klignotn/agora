-- WhatsApp opcional na assinatura (LGPD: o consentimento não pode ser condição para contratar).
-- Quem não aceita fica com whatsapp_optin_at nulo: não recebe boas-vindas nem aviso de saída
-- pelo WhatsApp e vê o link do grupo dos assinantes dentro do portal.
alter table members alter column whatsapp_optin_at drop not null;
