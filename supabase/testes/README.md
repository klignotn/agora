# Testes do banco

Arquivos SQL que conferem as regras de acesso. Cada um roda dentro de uma transação que termina em
`rollback`, então não deixa nada gravado.

| Arquivo | O que confere |
|---|---|
| `privilegios.sql` | Quais funções o `anon` e quem está logado podem chamar, quem escreve direto em cada tabela, RLS em todas as tabelas e `search_path` fixo nas funções `security definer`. Falha quando aparece uma função exposta nova. |
| `rls.sql` | Cria três pessoas de teste e confere o diário, o estudo do tarô, os perfis, a trava da monografia, as mensagens e os papéis da equipe. |
| `subida.sql` | Na Porta de Prata, o Grau 0 entra no Grau I sem outro requisito; quem chegou no próprio dia espera a próxima; do Grau I em diante, os requisitos valem. |
| `reunioes.sql` | A reunião de quinta: a janela da presença, uma marca por reunião, link do livro só para assinantes, os pontos, o lembrete, e a conversa da antiga dupla só para ler. |
| `mercado.sql` | As regras do Mercado: anúncio, pedido, repasse e quem vê o quê. |
| `youdraw.sql` | Os produtos da YouDraw: cor e tamanho, envio, a fila do pedido, o rastreio, o cancelamento e o que só o fundador faz. |
| `casa.sql` | A banca da Ágora: aparece sem anúncio, é uma só, o fundador cuida dela no painel e ela só vende depois de completar os dados. |
| `destaques.sql` | Os destaques do início do Mercado: quem escolhe, a foto, e o que entra quando a escolha sai do ar ou esgota. |
| `estampas.sql` | A mesma estampa em vários modelos: um cartão nas listas, a escolha na página, e o que acontece quando um modelo esgota ou sai do ar. |

Não são testes pgTAP: `supabase test db` não roda estes arquivos. Use o `psql`.

## Rodar

No banco local, com a CLI do Supabase (é o que o CI faz no job `banco`):

```bash
supabase db start
for f in supabase/testes/*.sql; do
  psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f "$f"
done
```

Em produção: cole o arquivo inteiro no SQL Editor e rode. Como termina em `rollback`, as pessoas de
teste e tudo o que os testes escrevem somem no fim. Se uma regra quebrar, o editor mostra o erro
com a mensagem do teste. Rode em produção só depois de uma migration que mexa em policy, grant ou
função exposta.

## Quando mudar

- **RPC nova para o navegador:** acrescente o nome em `auth_funcoes` (ou `anon_funcoes`) de
  `privilegios.sql`, no mesmo commit da migration.
- **Função interna:** `revoke execute ... from public, anon, authenticated` na migration, e ela não
  entra na lista.
- **Regra de acesso nova ou mudada:** acrescente um bloco em `rls.sql` que prove a regra.
