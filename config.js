// Configuração pública do site (nada aqui é segredo).
window.AGORA_CONFIG = {
  // Endereço das Edge Functions do Supabase.
  functionsUrl: "https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1",
  // Login e portal do membro. A chave "anon"/"publishable" é pública por design:
  // o que cada pessoa pode ler é decidido pelas regras do banco (RLS).
  supabaseUrl: "https://okjqibsdatyozuqwqpxg.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ranFpYnNkYXR5b3p1cXdxcHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzQ3ODgsImV4cCI6MjExMTQ1MDc4OH0.kpxRZfb_NSUO6dbXzdROgeX_-ZtfoNd9ZaKgeXxAggg",
  // false: Pix comum (o Asaas manda um link de Pix a cada mês).
  // true: Pix Automático. Só ligue depois que o Asaas liberar o recurso na conta
  // e com PIX_AUTOMATIC_ENABLED=true no Supabase.
  pixAutomatic: false,
  // true: mostra "Criar sala automaticamente" na dupla (Edge Function criar-sala, com
  // DAILY_API_KEY no Supabase). false: a dupla cria a sala no Google Meet e cola o link.
  dailyRooms: false,
};
