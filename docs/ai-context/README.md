# Contexto para agentes de IA

Três arquivos densos para um agente (Claude Code, Cursor, Windsurf etc.) entender a Ágora antes de
mexer no código. A documentação para pessoas continua em [`docs/`](../README.md).

| Ordem | Arquivo | Responde |
|---|---|---|
| 1 | [ARCHITECTURE.md](ARCHITECTURE.md) | Como o sistema é montado: padrão arquitetural, diagramas (módulos, requisição, pagamento, filas de e-mail, IA, push, vídeo), decisões críticas, estado no cliente, autenticação e autorização |
| 2 | [CODEBASE_MAP.md](CODEBASE_MAP.md) | Onde está cada coisa: árvore, as 34 páginas, os 86 módulos JS, CSS, Edge Functions, migrations, scripts, convenções, armadilhas e o guia "onde mexer para alterar X" |
| 3 | [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) | O que é o produto: escada de graus, planos, funcionalidades, glossário, entidades e relações (64 tabelas), regras de negócio, configuração (flags, variáveis, segredos) e como rodar, testar e publicar |

## Origem e confiabilidade

- Escritos em 05/12/2026 a partir do código no commit `43001cd` e conferidos no banco de produção
  com consultas só de leitura (catálogo do Postgres, `cron.job`, advisors do Supabase).
- Em caso de conflito, vale nesta ordem: código e migrations → banco em produção → estes arquivos →
  `docs/` → `README.md` da raiz (que tem trechos antigos; lista em PROJECT_CONTEXT.md §10).

## Manutenção

Atualize o arquivo afetado no mesmo commit da mudança:

- página ou módulo novo, convenção nova → CODEBASE_MAP;
- integração, fluxo, regra de acesso ou privilégio → ARCHITECTURE;
- tabela, plano, flag, variável de ambiente, job do pg_cron → PROJECT_CONTEXT.

Contagens (linhas, funções, tabelas) podem ficar aproximadas; corrija quando mudarem de ordem de grandeza.

Esta pasta é publicada junto com o site (novaagora.org/docs, com `noindex`). Nada de segredos, dados
de membros, planos internos nem detalhes de vulnerabilidades.
