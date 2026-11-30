# Documentação da Ágora

A Ágora é uma escola livre de filosofia, religiões e esoterismo. Este repositório tem o site público
(novaagora.org), o portal do membro (a plataforma de estudo), o painel da equipe e o sistema de
assinatura. Tudo roda em páginas estáticas e no Supabase. Não existe servidor próprio.

| Documento | O que tem |
|---|---|
| [arquitetura.md](arquitetura.md) | A stack, a hospedagem, a segurança (CSP e cabeçalhos), as pastas, os módulos JS, o modo de exemplo e o deploy |
| [banco-de-dados.md](banco-de-dados.md) | As tabelas por domínio, o modelo de RLS, as funções (RPC) por grupo, o pg_cron, o Storage e a lista de migrações |
| [funcionalidades.md](funcionalidades.md) | O que cada página faz e para quem: a escada dos graus, os subgraus, o ofício diário, o diário, as monografias, a dupla, o padrinho, Magia na Prática, as conversas, a assinatura e o painel |
| [funcoes-edge.md](funcoes-edge.md) | As Edge Functions (checkout, asaas-webhook, analisar-diario, criar-sala), os segredos e as integrações (Asaas, Resend, WhatsApp, Anthropic, Daily.co) |
| [operacao.md](operacao.md) | O dia a dia: publicar o site e as funções, aplicar migrações, cadastrar leituras, testes e CI, e problemas comuns |

O [README da raiz](../README.md) continua sendo o guia de configuração e de pendências de segurança.
Estes documentos explicam o sistema inteiro e apontam para lá quando o passo a passo já está escrito.

## Visão geral em uma página

```
 Navegador (HTML + CSS + ES modules, sem build)
   │  supabase-js (jsDelivr)          │  fetch
   ▼                                  ▼
 Supabase                         Edge Functions (Deno)
 ├─ Auth (e-mail e senha)          ├─ checkout ──────────► Asaas (Pix, cartão)
 ├─ Postgres + RLS + RPCs          ├─ asaas-webhook ◄───── Asaas (eventos)
 ├─ pg_cron (9 rotinas)            ├─ analisar-diario ───► API da Anthropic
 ├─ pg_net + Vault ───────────────────────────────────► Resend (e-mails)
 ├─ Storage (textos, avatars,      └─ criar-sala ────────► Daily.co (opcional)
 │   magia, monografias)
 └─ Realtime (conversas)
```

- **Público:** a landing page (`index.html`), a assinatura (`assinar.html`, `pagamento.html`), o login
  (`entrar.html`), os termos e a política de privacidade.
- **Membro (logado):** o portal, o perfil, o diário, a meditação, os Cadernos, o Florilégio, Magia na
  Prática, as conversas e a tela da conversa da dupla.
- **Equipe:** `admin.html` (o painel, com abas por papel) e `avaliar.html` (as provas).

## Palavras da casa

| Termo | Significado |
|---|---|
| Grau (0 a VIII) | O degrau da escada. Grau 0 é a "Ágora aberta"; I a VII são os sete planetas (Lua → Saturno); VIII é a Oitava (estrelas fixas) |
| Subgrau (1 a 4) | A etapa dentro do grau: sobe a cada encontro depois da entrada no grau |
| Selo | O encontro em que alguém sobe de grau. Também é o desenho do grau (`<agora-selo>`) |
| Porta de Prata | O encontro de entrada (é ele que tira do Grau 0) |
| Ofício diário | As três tarefas do dia: a leitura, a prática da etapa e uma linha no diário |
| Lunação | O ciclo de lua cheia a lua cheia; no Grau I, cada dia completo acende uma das 28 mansões da Lua |
| Dupla (irmão de selo) | Duas (ou três) pessoas do mesmo grau, com uma conversa por semana |
| Padrinho | Quem convidou. Acompanha o afilhado em três encontros no Grau 0 e no Grau I |
| Monografia | A prova escrita de cada grau, do I ao VII, lida por avaliadores anônimos |
| Cadernos | Os textos da Ágora (Caderno de Instrução, Caderno I.1…) |
| Florilégio | A coleção de fragmentos que o membro guarda das leituras do dia |
| Equipe (staff) | Quem tem papel em `staff_roles`: fundador, acolhimento, escada, ritos, membros |
