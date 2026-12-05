# CLAUDE.md — Ágora

## Leitura obrigatória antes de qualquer tarefa

Leia, nesta ordem, antes de planejar ou editar:

1. [`docs/ai-context/ARCHITECTURE.md`](docs/ai-context/ARCHITECTURE.md): como o sistema é montado, os fluxos, a autenticação e a autorização.
2. [`docs/ai-context/CODEBASE_MAP.md`](docs/ai-context/CODEBASE_MAP.md): onde está cada coisa, as convenções, as armadilhas e onde mexer.
3. [`docs/ai-context/PROJECT_CONTEXT.md`](docs/ai-context/PROJECT_CONTEXT.md): produto, domínio, entidades, configuração e como rodar e testar.

Para detalhes, use a documentação humana em [`docs/`](docs/README.md). Se um destes arquivos contradisser o código, vale o código; corrija o arquivo no mesmo commit.

## Regras do projeto

- **Idioma:** pt-BR na interface, nos textos, nos comentários, nos commits e nas respostas. O tom do site é iniciático, mas sutil.
- **Repositório público** (e `docs/` é servido em novaagora.org/docs). Nunca entram no repo:
  - `conteudo/` (conteúdo pago);
  - `*.local.txt`, `supabase/.env`, `supabase/.dist/`;
  - dados de membros, senhas de contas de teste, chaves;
  - planos internos e detalhes de vulnerabilidades.

  O CI barra parte disso, não tudo.
- **Commit e push só quando a pessoa pedir.**
- **Leituras e textos doutrinários:** nunca inventar. Use só os textos fornecidos pela equipe.
- **Banco:**
  - Toda mudança vira uma migration nova em `supabase/migrations/`, com o próximo número da sequência.
  - O histórico de produção (`supabase_migrations.schema_migrations`) tem todas as migrations do repositório. Aplique pelo workflow **Migrations** (Actions; sem marcar "aplicar", só mostra o que faria). Enquanto os segredos do GitHub não existirem, cole no SQL Editor e registre a versão no histórico; senão o próximo `db push` tenta aplicá-la de novo.
  - `supabase/rascunhos/` guarda SQL que ainda não deve ir para produção (por exemplo, ligar a jornada). Só sai de lá com pedido da equipe.
  - Tabela nova: RLS, policies com `(select auth.uid())` e grants explícitos. O projeto não dá grant automático.
  - Função nova:
    - `security definer set search_path = public`;
    - checar `auth.uid()` e `has_role`;
    - `revoke execute ... from public, anon`;
    - `grant ... to authenticated` só se o navegador chama; nesse caso o nome entra em `supabase/testes/privilegios.sql` (o teste falha quando aparece função exposta fora da lista).
  - Regra de acesso nova ou mudada: um bloco em `supabase/testes/rls.sql` que prove a regra.
- **Sem staging.** Sem `?mock=1`, o site local usa o banco de produção. Só consultas de leitura sem pedido explícito.
- **Front:**
  - Sem build e sem framework: ES modules em `js/`, DOM com `el()`.
  - Nunca `innerHTML` com dado de usuário.
  - A CSP `<meta>` precisa continuar idêntica nas 27 páginas; nada de script nem `on*` inline.
  - Mudou a forma de uma RPC? Atualize `scripts/mock*.js`.
  - Páginas grandes ficam divididas por seção (`portal-*.js`, `perfil-*.js`, `painel-*.js`). O que a página carregou mora em `portal-estado.js` e `perfil-comum.js`: só eles escrevem, os outros módulos importam (a importação é viva).
  - Rode `deno lint --config js/deno.json js/` e `deno check --config js/deno.json js/*.js`. O check só confere arquivos com `// @ts-check` na primeira linha; arquivo novo já nasce com ela.
- **Edge Functions:**
  - Edite em `supabase/functions/`.
  - Rode `deno lint supabase/functions`, `deno check supabase/functions/*/index.ts` e `deno test --allow-read supabase/functions`.
  - Publicação: o workflow **Publicar funções** publica sozinho quando `supabase/functions/` muda na `main`, se o segredo `SUPABASE_ACCESS_TOKEN` existir. Sem ele, o push só deixa um aviso: rode `bash scripts/empacotar-funcao.sh <nome>` e cole o arquivo no painel.
  - O preço só vale em `_shared/util.ts → PLANS`. `assinar.html` pede os preços ao `checkout` (GET) e usa os `data-preco` da página só se ele não responder; `_shared/precos_test.ts` falha se os dois divergirem.
- **Ao terminar:** atualize `docs/ai-context/` e `docs/` se mudou arquitetura, fluxo, tabela, job, flag ou variável.
