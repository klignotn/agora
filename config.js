// Endereço público das Edge Functions do Supabase (não é segredo).
window.AGORA_CONFIG = {
  functionsUrl: "https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1",
  // false: Pix comum (o Asaas manda um link de Pix a cada mês).
  // true: Pix Automático. Só ligue depois que o Asaas liberar o recurso na conta
  // e com PIX_AUTOMATIC_ENABLED=true no Supabase.
  pixAutomatic: false,
};
