// Configuração pública do site (nada aqui é segredo).
window.AGORA_CONFIG = {
  // Endereço das Edge Functions do Supabase.
  functionsUrl: "https://okjqibsdatyozuqwqpxg.supabase.co/functions/v1",
  // Login e portal do membro. A chave "anon"/"publishable" é pública por design:
  // o que cada pessoa pode ler é decidido pelas regras do banco (RLS).
  supabaseUrl: "https://okjqibsdatyozuqwqpxg.supabase.co",
  supabaseAnonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9ranFpYnNkYXR5b3p1cXdxcHhnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4NzQ3ODgsImV4cCI6MjExMTQ1MDc4OH0.kpxRZfb_NSUO6dbXzdROgeX_-ZtfoNd9ZaKgeXxAggg",
  // Microsoft Clarity: o código do projeto (Settings → Overview). Grava cliques e rolagem nas páginas abertas,
  // só de quem permite (js/medir.js). Vazio: nada é pedido nem gravado.
  clarityId: "zzerx1rzdy",
  // false: Pix comum (o Asaas manda um link de Pix a cada mês).
  // true: Pix Automático. Só ligue depois que o Asaas liberar o recurso na conta
  // e com PIX_AUTOMATIC_ENABLED=true no Supabase.
  pixAutomatic: false,
  // true: mostra "Continuar com o Google" em entrar.html. Só ligue depois de configurar o provedor
  // Google no Supabase (Authentication → Providers) e o endereço de volta (portal.html).
  googleLogin: true,
  // Chave pública VAPID das notificações no celular (gere com scripts/gerar-chaves-push.ps1).
  // Vazia: o perfil não oferece a notificação, e o lembrete do ofício segue por e-mail.
  vapidPublicKey: "BHxscA5UkLzpC_pK_3oYr6lH6Veg2DzKjK-MGZH7vOF2TR4AhHuNAenmGkZq691q1O-UQ1p_4b0MSBLos2dhWUk",
  // true: mostra o plano apoiador em assinar.html. Só ligue depois de aplicar a migração
  // 20261203000600 e publicar de novo as funções checkout e asaas-webhook.
  planoApoiador: false,
  // true: mostra o plano anual com o livro do grau impresso (R$ 449) em assinar.html. Só ligue depois
  // de aplicar as migrações 20261204000000 e 20261204000100, publicar de novo checkout e
  // asaas-webhook, e combinar a gráfica e o frete.
  planoLivro: false,
};
