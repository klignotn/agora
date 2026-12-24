# Banco de dados

Postgres do Supabase (projeto `okjqibsdatyozuqwqpxg`). O esquema é a soma das migrações em
`supabase/migrations/`, aplicadas em ordem e registradas em `supabase_migrations.schema_migrations` (como aplicar: `operacao.md`). Os testes de privilégios e de RLS ficam em `supabase/testes/`. As datas da Ágora usam o fuso de Brasília
(`today_br()`, `week_start_br()`).

## Modelo de acesso (RLS)

| Quem | O que alcança |
|---|---|
| `anon` (sem login) | Quase nada: o calendário público (`meetings`), a leitura de hoje (`leitura_publica()`) e as RPCs públicas da fila e dos cupons. Desde a doutrina por grau, nem `grades` |
| `authenticated` (membro) | As próprias linhas (`profile_id = auth.uid()`), o conteúdo até o próprio grau e o que as RPCs entregam |
| Equipe | `is_staff()` / `has_role('<papel>')`, conferido dentro das funções `staff_*` e nas políticas. A equipe tem acesso de assinante e vê todos os graus |
| `service_role` | As Edge Functions. Ignora a RLS |

Regras que valem para o projeto todo:

- **Toda tabela nova precisa de `grant`** para `authenticated` (este projeto não libera tabelas novas
  sozinho). Esquecer o grant dá "permission denied" mesmo com a política certa.
- **Dados íntimos são só do dono.** `journal_entries`, `reading_notes` e `journal_analyses` não têm
  política para a equipe: nem o fundador lê.
- **O que é calculado vem por RPC `SECURITY DEFINER`**, com `search_path` fixo e a checagem de quem chama
  logo no início (`require_role`, `auth.uid()`). O cliente nunca escreve direto em tabelas de regra
  (insígnias, promoções, presenças do ofício, duplas).
- **Histórico da equipe:** `audit_trigger()` grava em `audit_log` as mudanças feitas por quem é da equipe.

## Tabelas por domínio

### Assinatura e pagamento

| Tabela | Para quê |
|---|---|
| `members` | Uma linha por assinatura: nome, e-mail, WhatsApp, CPF, plano (`mensal` R$ 29,90 / `anual` R$ 299 / `apoiador`, mensal / `anual_livro` R$ 449 / `circulo` R$ 79,90 / `circulo_anual` R$ 799 / `vip` R$ 899,90, preço em `PLANS`), forma de pagamento, `status` (`pendente`, `ativo`, `pausado`, `inadimplente`, `cancelado`), `paid_until`, ids do Asaas, `profile_id` (a conta ligada), `whatsapp_optin_at`, convite usado |
| `coupons` | Cupons (percentual, limite de usos, validade). Reserva em `redeem_coupon`, devolução em `release_coupon` |
| `bolsas_padrinho` | As bolsas solidárias: padrinho, ordem e o cupom de 100% criado para ela. Sem política: só pelas funções |
| `removal_queue` | "Remover do grupo": quem foi pausado ou cancelou e ainda está no WhatsApp |
| `pausas` | Histórico das pausas da assinatura (início, fim, 1 ou 2 meses, quando voltou). A pausa em curso fica em `members.pausa_inicio` e `members.pausa_ate`. Sem política: só pelas funções |
| `pedidos_livro` | Pedidos do livro do grau impresso (plano `anual_livro`): grau, PDF no bucket `livros`, situação (`recebido`, `em_impressao`, `enviado`, `cancelado`) e rastreio. O endereço de entrega fica em `members.endereco` |
| `webhook_events` | Os eventos do Asaas já processados (idempotência) |
| `settings` | Chave e valor: `email_from`, `group_link`, `founder_claim_code`, `fontes_grau1_url` (PDF das fontes do Grau I) e outros ajustes |
| `presentes` | Assinaturas de presente: comprador, meses, valor, código (gerado quando paga), quem resgatou |
| `rituais` | Rituais coletivos pagos (`ritual.html`): preço, lotes, vagas (null = ilimitadas), prazo de inscrição e hora do ritual |
| `inscricoes_ritual` | Inscrições sem conta: nome que vai ao ritual, e-mail, WhatsApp, valor, status e ids do Asaas. Só a `service_role` lê. Funções: `iniciar_inscricao_ritual`, `confirmar_inscricao_ritual`, `estornar_inscricao_ritual`, `vagas_ritual` |
| `clientes_asaas` | Cliente do Asaas de quem compra avulso sem assinatura (o CPF fica só no Asaas) |
| `recompensas_indicacao` | Um mês para o padrinho quando o afilhado paga a primeira vez; a equipe aplica no Asaas |

### Níveis, cursos e captação

Todas com RLS e sem policies: o acesso é só pelas funções (`nivel_assinatura`, `meu_nivel`, `curso_publico`, `staff_*`...).

| Tabela | Para quê |
|---|---|
| `tutorias` | Encontros da Tutoria VIP (4 por mês): aluno, tutor, início, link, situação, pedido de remarcar |
| `rodas_circulo` | Rodas mensais do Círculo (Círculo e VIP veem o link) |
| `devolutivas_equipe` | Devolutiva escrita da equipe na monografia de quem é Círculo ou VIP |
| `criadores`, `candidaturas_criador` | Quem cria cursos e as propostas que chegam pela vitrine |
| `cursos`, `curso_aulas` | Cursos e oficinas (rascunho, em revisão, publicado, arquivado) e as aulas (vídeo do YouTube; `aberta` = amostra) |
| `compras_curso` | Compras (vitrine, link do criador, crédito do trimestre, cortesia), com a parte de quem criou |
| `lancamentos_criador` | Livro-razão de cada criador: venda, estorno, repasse e ajuste. Quem tem banca no Mercado recebe por lá |
| `bancas`, `anuncios`, `pedidos`, `repasses`, `banca_lancamentos` e as outras do Mercado | Ver [mercado.md](mercado.md) |
| `leads` | E-mails de quem pediu as fontes do Grau I (consentimento, token de descadastro, etapa da sequência) |
| `eventos_funil` | Contagem diária de eventos do funil por origem, sem cookie nem dado pessoal |

### Escada, conteúdo e estudo

| Tabela | Para quê |
|---|---|
| `grades` | Os graus 0 a 8 e a doutrina de cada um: nome, planeta, metal, cor, palavra do selo, vício, ofício, quadrado mágico, fios de Dante e de Agrippa, prática, pergunta do diário, prova, tema e tamanho da monografia, requisitos (`min_moons`, `requires_monograph`, `min_checkins`) |
| `subgrades` | Os quatro subgraus de cada grau (passo, prática, prova) e, quando a lua tem uma só dela, a pergunta do diário (`journal_question`; sem ela vale a do grau) |
| `profiles` | A conta: nome, foto, nº de membro, `grade_level`, `grade_since`, `horario_fixo` (padrão 21:00), `ai_consent_at`, `show_badges`, `is_staff`, `origem` (o primeiro contato, limpo por `origem_limpa`), `emails_escola` (boas-vindas e resgate; padrão ligado) |
| `grade_history` | Cada mudança de grau (gatilho `track_grade_change`) |
| `selo_respostas` | A nota da noite do selo (0 a 10, ou nula quando a pessoa dispensou) e o porquê, uma por subida de grau. Sem política: só pelas funções; a equipe vê sem nomes |
| `meetings` | O calendário: luas cheias, Portas de Prata, selos e rodas. É o que move subgraus e lunações |
| `readings` | As leituras de cada grau (livros, capítulos; `url` e `pdf_path` só para assinantes) |
| `lessons` | Aulas em vídeo (`youtube_id`, `requires_subscription`) |
| `texts` | Os Cadernos: `kind` `instrucao` ou `monografia`, `body` em Markdown, PDF e áudio no bucket `textos` |
| `debates` | Os temas de debate dos encontros |
| `reading_progress` | "Marcar como lida" |
| `reading_notes` | As anotações do membro em cada leitura (só do dono) |
| `text_opens` | Registro de abertura dos Cadernos (`log_text_open`) |

### Ofício diário

| Tabela | Para quê |
|---|---|
| `daily_readings` | O calendário editorial, chave `(date, kind)`. `kind`: `dia` (a leitura do dia), `rito`, `selo` ou `raro` (o fragmento raro de uma lunação, na data da lua cheia). `planet` é o planeta do dia da semana |
| `practice_stages` | As etapas da prática de cada grau (o Grau I tem 8), com os passos `{titulo, segundos, texto, sigilo}` |
| `practice_sessions` | Cada prática feita |
| `daily_offices` | Um dia por membro: leitura, prática e linha do diário; completo quando as três estão feitas |
| `badges` | As insígnias ganhas: `semana_planetaria`, `coroa_lua` (com `ref` = a lua cheia da lunação), `tres_luas`, `etapa_1`…`etapa_8` |
| `florilegio` | Os fragmentos guardados pelo membro |

### Diário, presença e assiduidade

| Tabela | Para quê |
|---|---|
| `journal_entries` | O diário: `kind` `grau`, `sonho` ou `meditacao` (só do dono) |
| `journal_analyses` | As leituras da IA (registro, síntese do mês, anotações do grau), com o modelo usado |
| `presencas` | A vela: presença por dia, no horário fixo ou fora dele |
| `meeting_presence` | "Estive no encontro" |
| `acessos` | Um registro por pessoa por dia em que abriu o portal: primeira e última vez, quantas vezes e os nomes das páginas (sem conteúdo). Escrita só por `registrar_acesso()`; lida pela equipe na aba Atividade (`staff_atividade()`) |
| `assiduidade_hist` | O índice de assiduidade (0 a 100) recalculado todo dia |
| `staff_contacts` | Os contatos de acolhimento registrados pela equipe |

### Vínculos e avaliação

| Tabela | Para quê |
|---|---|
| `relationships` | Duplas e trios (`kind` `irmao_selo`, com `weekday`, `time_local`, `call_url`) e padrinhos (`kind` `padrinho`) |
| `seal_checkins` | As conversas da dupla (uma por semana ISO) e os três encontros do padrinho (`step` 1 a 3) |
| `swap_requests` | Pedidos de troca de dupla |
| `invites` | Convites `AGORA-XXXXXX` (Grau III+, até 3 abertos, 30 dias) |
| `member_monographs` | A monografia de cada membro em cada grau: `rascunho` → `enviada` → `em_leitura` → `passa` / `ainda_nao` |
| `monograph_reviews` | As avaliações (quatro critérios de sim ou não; empate chama um terceiro) |

### Conversas, mural, companhia e Magia na Prática

| Tabela | Para quê |
|---|---|
| `mensagens` | Mensagens da sala do grau e da sala da dupla e das conversas particulares (`para`), com anexo opcional (`{tipo, ref}` montado pelo banco) |
| `video_tentativas` | Uma linha por tentativa de ligação de vídeo da dupla: `resultado` (`conectou`/`falhou`), `rota` (`host`, `srflx`, `prflx`, `relay`), `segundos`, `navegador`. Sem conteúdo. Escrita só por `registrar_video()`, sem leitura pelo app |
| `mensagens_lidas` | Até onde cada pessoa leu cada sala |
| `magia` | Os itens de Magia na Prática: ritual do mês, oficinas, biblioteca, encontro ao vivo. Membros leem só por `magia_lista()` |
| `sortes` | A sorte do dia de cada pessoa (um parágrafo de uma leitura passada), uma por dia |
| `praticas_agendadas` | Práticas marcadas para a hora de um planeta: início e fim da hora, planeta, tipo, nota, cidade e quando o aviso saiu. A pessoa lê e apaga as próprias; cria por `agendar_pratica()` |
| `circulos`, `circulo_membros` | Círculos de leitura por grau (leitura, próximo encontro, link da sala, vagas, aberto) e quem está em cada um. Membros leem só por `circulos_lista()`; a equipe (escada) edita direto |
| `companheiros` | Pedidos e vínculos de companhia (`de`, `para`, `aceito_em`); um par por dupla de pessoas |
| `bloqueios` | Quem bloqueou quem. Um bloqueio esconde perfil, mural e conversa nos dois sentidos |
| `avisos` | Atividade de cada pessoa (curtida, comentário, pedido, aceito, mensagem); vira push pela `push_outbox` se `profiles.avisos_sociais` |
| `mural_posts`, `mural_curtidas`, `mural_comentarios`, `mural_denuncias` | O mural: publicação (texto até 2.200, foto, anexo, para todos ou só companheiros, apagar suave), curtidas, comentários e denúncias para a equipe. Tudo por RPC |
| `tarot_aulas` | As 22 aulas dos Arcanos Maiores (texto em markdown; a carga fica fora do repositório). Membros leem só por `tarot_lista()` e `tarot_aula()`. `audio_path` aponta a aula gravada no bucket `magia` (pasta `tarot/`); a aula com `gratuita` (o Louco) abre para todos com conta, como prévia, e o áudio dela é lido pela regra "prévia gratuita do tarô" |
| `tarot_estudo` | Marcadores de cada pessoa por lâmina: aberta, estudada, guardada e a nota privada |

### Equipe, filas e e-mail

| Tabela | Para quê |
|---|---|
| `staff_roles` | Os papéis de cada pessoa da equipe |
| `audit_log` | O histórico do painel |
| `email_outbox` | A fila de e-mails do sistema (enviados por `send_pending_emails()`). `kind` evita repetição: `jornada:<etapa>`, `resgate:<data>`, `cobranca:<membro>:<vencimento>:<tipo>` |
| `push_subscriptions` | Os aparelhos com notificação: endereço do serviço de push, chaves e um nome simples ("Chrome no Android"). No máximo 5 por pessoa. Sem política: só pelas funções |
| `push_outbox` | A fila das notificações, esvaziada pela Edge Function `enviar-push` |
| `fila_cadastro` | A fila de cadastro quando os limites de e-mail estão perto do teto |
| `primeiro_acesso_fila` | Os membros importados do Primeiro Selo que ainda vão receber o link de acesso |

## Funções (RPC) por grupo

As funções abaixo são chamadas pelo site com `sb.rpc(...)` ou pelo cron. As que começam com `staff_`
exigem papel da equipe.

| Grupo | Funções |
|---|---|
| Conta e perfil | `my_profile`, `meu_grau`, `my_requirements`, `requirements_for`, `subgrade_for`, `graus_visiveis`, `grade_content`, `delete_my_account('EXCLUIR')`, `handle_new_user` (gatilho; grava a origem do cadastro), `link_member_on_confirm` (gatilho), `registrar_origem`, `origem_limpa`, `confirmar_idade` (contas criadas pelo Google) |
| Assinatura | `has_active_subscription`, `is_active_in_grade`, `check_coupon`, `redeem_coupon`, `release_coupon`, `grupo_assinantes`, `daily_check_members` |
| Bolsa solidária | `afilhados_assinantes` e `abrir_bolsas_padrinhos` (só o cron), `minha_bolsa_padrinho`, `staff_bolsas_padrinhos` |
| Conteúdo | `caderno`, `reading_allowed`, `can_read_text_file`, `can_see_avatar`, `can_review_file`, `log_text_open`, `magia_lista`, `leitura_publica` (sem login: só a leitura de hoje) |
| Assinantes | `assinante_anual`, `registrar_pausa` e `registrar_retomada` (só a Edge Function `pausar`), `meu_livro_impresso`, `meus_dados_assinatura` (endereço e pausas, para "Baixar meus dados"), `pedir_livro`, `staff_pedidos_livro`, `staff_pedido_livro`, `leituras_arquivo`, `leitura_arquivo`, `tirar_sorte`, `salvar_nascimento`, `agendar_pratica`, `avisar_praticas` (o cron), `circulos_lista`, `entrar_circulo`, `sair_circulo`, `staff_circulos`, `lembrar_circulos` (o cron) |
| Busca | `buscar_portal(p_termo)`, `sem_acento`, `trecho_busca` |
| Subida de grau | `promote_due`, `next_seal_date`, `moons_since`, `track_grade_change`, `pergunta_selo`, `responder_selo`, `minhas_respostas_selo`, `staff_satisfacao` |
| Ofício diário | `today_office`, `complete_task`, `recover_day`, `current_stage` / `etapa_atual`, `my_sky`, `my_florilegio`, `award_badges` / `conceder_insignias` / `dar_insignia`, `insignias_de`, `mansao_do_dia`, `mansao_nome`, `planeta_do_dia`, `lua_cheia_ate`, `vigil_open`, `no_horario_fixo`, `enviar_lembretes_oficio`, `staff_oficio_pendencias` |
| Presença e assiduidade | `registrar_presenca`, `marcar_presenca_encontro`, `assiduidade`, `my_assiduidade`, `nivel_assiduidade`, `nivel_pratica`, `recalcular_assiduidade`, `staff_assiduidade`, `staff_assiduidade_listas`, `staff_registrar_contato` |
| Diário e IA | `ai_gate`, `my_ai_status`, `set_ai_consent` |
| Dupla e padrinho | `my_relationships`, `draw_seal_siblings`, `sortear_duplas_pendentes`, `in_my_seal_group`, `sou_da_dupla`, `seal_checkin`, `set_seal_day`, `set_seal_room`, `set_seal_schedule`, `valid_call_url`, `request_seal_swap`, `set_sponsor_step`, `pair_reminders`, `trocar_duplas_inativas`, `apto_para_dupla`, `ausente_da_dupla` |
| Convites | `can_invite`, `create_invite`, `new_invite_code`, `give_invite_code`, `my_invites`, `redeem_invite`, `set_pending_invite`, `link_invite`, `on_member_active_invite` (gatilho) |
| Monografias | `monograph_words`, `guard_member_monograph` (gatilho), `on_monograph_submitted` (gatilho), `assign_reviewers`, `on_review_assigned`, `my_reviews`, `submit_review`, `evaluate_monograph`, `criteria_missing`, `set_monograph_status` |
| Conversas | `conversa`, `enviar_mensagem`, `apagar_mensagem`, `mensagens_novas`, `pode_ler_sala`, `montar_anexo`, `conversa_particular`, `enviar_particular`, `particulares`, `sala_par` |
| Companhia e perfis | `companheiro_pedir`, `companheiro_responder`, `companheiro_desfazer`, `bloquear`, `relacao_com`, `companheiros_lista`, `companheiros_ids`, `sao_companheiros`, `bloqueio_entre`, `pessoas_buscar`, `perfil_de`, `pessoa_resumo`, `nome_de`, `meus_dados_sociais` |
| Atividade | `avisar` (interna), `meus_avisos`, `avisos_lidos` |
| Mural | `mural_feed`, `mural_post`, `mural_publicar`, `mural_apagar`, `mural_curtir`, `mural_comentarios_de`, `mural_comentar`, `mural_apagar_comentario`, `mural_denunciar`, `mural_denuncias_abertas`, `mural_denuncia_resolver`, `posso_ver_post`, `post_json`, `pode_ver_foto_mural` |
| Tarô | `tarot_lista`, `tarot_aula`, `tarot_marcar`, `conceder_tarot` (insígnias `tarot_primeira`, `tarot_sete`, `tarot_jornada`, `tarot_notas`) |
| Filas e e-mail | `entrar_na_fila`, `fila_cadastro_status`, `fila_posicao_de`, `posicao_na_fila`, `fila_aguardando`, `fila_prioriza_assinante`, `enviar_fila_cadastro`, `enviar_primeiro_acesso`, `emails_disponiveis`, `queue_email`, `send_pending_emails`, `send_reminders`, `enviar_jornada` |
| Notificações | `push_inscrever`, `push_cancelar`, `push_meus_aparelhos`, `push_reservar` (a Edge Function), `disparar_push` (o cron) |
| Equipe | `is_staff`, `has_role`, `require_role`, `claim_founder`, `sync_staff_flag`, `audit_trigger`, `staff_me`, `staff_team`, `staff_set_role`, `staff_members`, `staff_member`, `staff_set_grade`, `staff_set_notes`, `staff_set_sponsor`, `staff_cohorts`, `staff_draw_pairs`, `staff_relations_queue`, `staff_resolve_swap`, `staff_reviews_queue`, `staff_add_reviewer`, `staff_replace_reviewer`, `staff_finance`, `staff_metrics`, `staff_funil`, `staff_audit` |
| Datas | `today_br`, `week_start_br` |
| Mercado | `mercado_*`, `pedido_*`, `meus_pedidos`, `minha_banca`, `banca_*`, `anuncio_*`, `staff_mercado*`, `staff_banca_decidir`, `staff_anuncio_decidir`, `staff_pedido*`, `staff_repasse*` ([mercado.md](mercado.md)) |

## Rotinas (pg_cron)

O pg_cron roda em UTC. Brasília é UTC−3.

| Rotina | Agenda (UTC) | Em Brasília | Função | O que faz |
|---|---|---|---|---|
| `agora-fontes` | `40 * * * *` | de hora em hora | `enviar_sequencia_leads()` | Sequência de 3 e-mails das fontes do Grau I (só com `settings.fontes_grau1_url`) |
| `agora-mercado` | `*/5 * * * *` | a cada 5 min | `mercado_rotina()` | Vence reservas, conclui pedidos e manda os lembretes do Mercado |
| `agora-mercado-esperas` | `*/10 * * * *` | a cada 10 min | `mercado_avisar_esperas()` | Um e-mail a quem pediu aviso de quando uma categoria do Mercado abrisse |
| `agora-mercado-diario` | `10 10 * * *` | 7h10 | `mercado_diario()` | Números das bancas, ordem dos anúncios, limpeza de dados pessoais e, na sexta, os repasses |
| `agora-ritual` | `*/2 * * * *` | a cada 2 min | `enviar_emails_ritual()` | Confirmação da inscrição paga num ritual coletivo e, no dia (a partir das 9h), o link de `rituais.transmissao_url` |
| `agora-renovacao` | `0 13 * * *` | 10h | `avisar_renovacao_anual()` | Aviso 7 dias antes de renovar um plano anual |
| `agora-promocao` | `30 0 * * *` | 21h30 | `promote_due()` | Sobe de grau quem cumpriu `requirements_for()` na data do selo (Grau 0: qualquer Porta de Prata) |
| `agora-daily-check` | `0 12 * * *` | 9h | `daily_check_members()` | Suspende quem passou 7 dias do período pago (`inadimplente`), começa as pausas marcadas (`pausado`) e recalcula a assiduidade |
| `agora-praticas` | `*/5 * * * *` | a cada 5 min | `avisar_praticas()` | Aviso (notificação ou e-mail) uns 6 minutos antes de cada prática marcada |
| `agora-circulos` | `0 * * * *` | de hora em hora | `lembrar_circulos()` | Lembrete do encontro do círculo, um dia antes, para cada participante |
| `agora-lembretes` | `0 12 * * *` | 9h | `send_reminders()` | Lembretes por e-mail (encontros, prazos) |
| `agora-bolsas` | `15 9 * * *` | 6h15 | `abrir_bolsas_padrinhos()` | Abre as bolsas solidárias que faltam (uma a cada três afilhados que assinam) |
| `agora-sortear-duplas` | `0 13 * * *` | 10h | `sortear_duplas_pendentes()` | Desfaz as duplas com alguém há 14 dias sem entrar (`trocar_duplas_inativas()`) e forma duplas para quem está sem uma (Grau I a VII) entre quem entrou nos últimos 7 dias, juntando ritmos parecidos |
| `agora-jornada` | `*/30 * * * *` | a cada 30 min | `enviar_jornada()` | E-mails da escola: boas-vindas, resgate e avisos de pagamento |
| `agora-push` | `*/5 * * * *` | a cada 5 min | `disparar_push()` | Chama a Edge Function `enviar-push` quando há notificação na fila (com o segredo do Vault `push_cron_secret`; sem ele, não chama) |
| `agora-emails` | `* * * * *` | a cada minuto | `send_pending_emails()` | Envia a `email_outbox` pela Resend (era a cada 10 min até `20261211000000_emails.sql`) |
| `agora-saude` | `20 12 * * *` | 9h20 | `verificar_saude()` | Confere as rotinas (cron, fila de e-mails, convites, notificações, pg_net) e manda e-mail ao fundador só se achar problema |
| `agora-dupla` | `*/10 * * * *` | a cada 10 min | `pair_reminders()` | E-mail 1 h antes da conversa e convite para trocar depois de 2 semanas sem conversa |
| `agora-lembrete-oficio` | `*/15 * * * *` | a cada 15 min | `enviar_lembretes_oficio()` | Lembrete do ofício perto do horário fixo: notificação para quem tem aparelho inscrito, e-mail para os demais |
| `agora-fila-cadastro` | `* * * * *` | a cada minuto | `enviar_fila_cadastro()` | Manda o link de acesso a quem chegou a vez (lotes de 2) |
| `agora-primeiro-acesso` | `* * * * *` | a cada minuto | `enviar_primeiro_acesso()` | Manda o link aos importados do Primeiro Selo (lotes de 3). Temporária: se desagenda sozinha quando `primeiro_acesso_fila` esvazia |

Em produção, em 05/12/2026, havia 13 rotinas agendadas:

- `agora-primeiro-acesso` já tinha se desagendado, porque a fila acabou;
- `agora-jornada` está ligado desde dezembro de 2026 (`20261216000400_ligar_jornada.sql`; o comentário dele diz o que muda e como desligar).

As duas filas começaram a cada 5 minutos e passaram a rodar a cada minuto com lotes pequenos em
`20261202000200_envio_espacado.sql`, para ficar abaixo de 10 e-mails por segundo (SMTP da Resend) e de
30 por hora por IP (Auth). Os tetos diários são calculados em `emails_disponiveis()`.

Para conferir: `select jobname, schedule, active from cron.job order by jobname;` e
`select * from cron.job_run_details order by start_time desc limit 20;`.

## Storage

| Bucket | Acesso | Conteúdo |
|---|---|---|
| `textos` | Privado; link assinado de 1 hora (`can_read_text_file`) | PDFs e áudios dos Cadernos e das leituras |
| `avatars` | Próprio dono e quem pode ver o perfil (`can_see_avatar`) | Fotos dos membros |
| `monografias` | Autor e avaliadores designados (`can_review_file`) | Arquivos das monografias |
| `magia` | Só assinantes e equipe | Arquivos de Magia na Prática |
| `praticas` | Leitura: assinantes e equipe. Escrita: escada e ritos | Áudios guiados das etapas da prática (até 60 MB) |
| `livros` | Dono (pasta `{uid}/`) e equipe (membros) | PDFs do livro do grau enviados para impressão (até 40 MB) |
| `mural` | Dono (pasta `{uid}/`) e quem pode ver a publicação (`pode_ver_foto_mural`) | Fotos do mural, reduzidas no navegador (até 5 MB; jpeg, png, webp) |
| `mercado` | Público; só a banca grava, na própria pasta | Fotos de bancas e anúncios (até 3 MB) |
| `mercado-arquivos` | Privado: a banca, a equipe com o papel `mercado` e quem comprou (pela Edge Function) | Arquivos à venda e anexos dos pedidos (até 50 MB) |

## Realtime

A tabela `mensagens` é publicada no Supabase Realtime: `conversa.js` assina a sala (ou, na conversa particular, o filtro `para=eq.{uid}`) e recebe as
mensagens novas na hora. A RLS vale também para o Realtime (`pode_ler_sala`).

## Migrações

| Migração | O que traz |
|---|---|
| `20261128000000_assinaturas` | Membros, cupons, encontros, settings, fila de remoção, eventos do webhook |
| `20261128100000_lms` | Graus (com a doutrina), subgraus, perfis, histórico de grau, leituras, aulas, textos, debates e RLS |
| `20261128100100_conteudo` | As monografias da Ágora e as leituras de cada grau |
| `20261128100200_perfil` | Leituras feitas, monografias do membro, diário, fotos e requisitos |
| `20261128100300_permissoes`, `…100400_correcoes_rls` | Grants e ajustes de RLS |
| `20261129000000_objetivos_graus` | Objetivo de cada grau, mostrado em "Você está aqui" (`grades.description`) |
| `20261129010000_fase1_pagamento` | Pagamento funcionando e conta única (grants ao `service_role`, assinatura ligada à conta) |
| `20261129020000_fase2_relacoes` | Duplas, padrinhos, check-ins, trocas |
| `20261129030000_fase3_avaliacao` | Fila de e-mail e avaliação das monografias |
| `20261129040000_fase4_painel` | Papéis da equipe, histórico e funções do painel |
| `20261129050000_fase5_engajamento` | Abertura dos Cadernos (`text_opens`), `staff_metrics()` e lembretes por e-mail |
| `20261129060000_equipe_acesso` | Acesso de assinante e de todos os graus para a equipe; a verificação de inadimplência passa para dentro do banco |
| `20261129070000_links_drive` | Links das leituras centrais para a pasta do Google Drive (só assinantes e equipe) |
| `20261129080000_fase6_vinculos` | Convites, padrinho com três encontros, dupla com horário e sala, monografia por grau |
| `20261129090000_visual` | `check_coupon` (desconto sem gastar o cupom) e `welcome_sent_at` no perfil |
| `20261129100000_horario_dupla` | Conversa da dupla só às terças ou sábados, às 21h |
| `20261129110000_diario_presenca` | Anotações, análises, vela, presença nos encontros, assiduidade, contatos |
| `20261129120000_cadernos`, `…130000_caderno_i1` | Cadernos no portal (`caderno(id)`) e o Caderno I.1 |
| `20261129140000_remetente_resend` | Remetente dos e-mails |
| `20261129150000_primeiro_acesso` | Fila do primeiro acesso dos importados |
| `20261129160000_doutrina_por_grau` | Cada pessoa lê os graus só até o próprio |
| `20261129170000_fila_cadastro` | Fila de cadastro |
| `20261129180000_grupo_assinantes` | Link do grupo de WhatsApp só para assinantes |
| `20261130000000_oficio_diario` | Ofício diário, leituras, etapas, céu, insígnias, Florilégio |
| `20261201000000_leituras_lunacao_1` | Leituras da 1ª lunação |
| `20261201000100_praticas_grau1` | As 8 etapas da prática do Grau I (geradas por `scripts/oficio/gerar.ts`) |
| `20261202000000_primeiro_acesso_teto`, `…000100_tetos_resend_pro` | Um teto único para todos os e-mails, depois ajustado para a Resend Pro (250/h, 1.500/dia) |
| `20261202000200_envio_espacado` | Filas a cada minuto com lotes pequenos |
| `20261202000300_pratica_grau0` | Chave `pratica_grau0`: o ofício do Grau I liberado para o Grau 0 |
| `20261202000400_duplas_auto_chat` | Sorteio automático de duplas e conversas no portal |
| `20261202000500_magia_na_pratica` | Magia na Prática e o bucket `magia` |
| `20261202000600_conversa_anexos` | Anexos nas conversas |
| `20261202000700_whatsapp_opcional` | Consentimento do WhatsApp separado da assinatura (LGPD) |
| `20261202000800_leituras_pre_lunacao` | Leituras do dia de 29/11 a 22/12 |
| `20261203000000_funil_origem` | Origem do cadastro (`profiles.origem`) e o funil do fundador (`staff_funil`) |
| `20261203000100_jornada_emails` | E-mails da escola (boas-vindas, resgate, avisos de pagamento) e `profiles.emails_escola` |
| `20261203000200_idade_google` | Confirmação de idade para contas criadas pelo Google |
| `20261203000300_push` | Notificações no celular: aparelhos, fila, lembrete do ofício por push |
| `20261203000400_busca` | Busca no portal |
| `20261203000500_leitura_publica` | A leitura de hoje para a página pública |
| `20261203000600_fase3_bolsas_selo_apoiador` | Bolsa solidária, a pergunta da noite do selo e o plano apoiador |
| `20261204000000_pausa_estado` | O valor `pausado` em `member_status` (arquivo separado: o Postgres não usa um valor novo de enum na mesma transação) |
| `20261204000100_assinantes` | Pausa da assinatura, plano anual com livro e pedidos de impressão, arquivo das leituras, sorte do dia, céu do nascimento, práticas marcadas com aviso, áudio das etapas, "Pergunte ao texto" (`journal_analyses.kind` `pergunta`), círculos de leitura e Magia antecipada para o anual |
| `20261205000000_ajustes_assinantes` | Funil do painel conta o anual com livro; "Baixar meus dados" inclui endereço e pausas |
| `20261206000000_tarot_social` | Aulas de tarô com marcadores e conquistas, companhia e bloqueios, perfil de outras pessoas (`perfil_aberto`), conversas particulares, avisos de atividade com push (`avisos_sociais`) e o mural com curtidas, comentários, denúncias e o bucket `mural` |
| `20261222000000_email_lua_cheia` | Desenho próprio do convite da Lua cheia de 23/12/2026 (`email_lua_cheia_2026_12()`), usado por `email_html` nos e-mails de tipo `lua-cheia:2026-12`. Não envia nada |
| `20261222000100_email_convite_egregora` | Desenho do chamado às contas do antigo site (`email_convite_egregora_2026_12()`); os envios avulsos (`lua-cheia:`, `convite-egregora:`) deixam de contar no teto diário de `emails_disponiveis()`. Não envia nada |
| `20261223000000_mercado`, `…000100_mercado_funcoes`, `…000200_mercado_painel`, `…000300_cursos_mesma_regra` | O Mercado ([mercado.md](mercado.md)); cursos passam a 80% e ao mesmo repasse |
| `20261224000000_mercado_rituais` | A categoria Rituais no Mercado |
| `20261225000000_mercado_avisos` | Avise-me quando abrir, prazo em dias úteis, notificação de venda e nota da banca no cartão |
| `20261226000000_mercado_frete` | Envio pelo CEP no Mercado e a conta do Melhor Envio |
| `20261227000000_mercado_envio_where` | Acerto da anterior: `where` nos updates da conta do Melhor Envio. **Todo `update` e `delete` em função precisa de `where`**, porque o Supabase recusa sem ele |
| `20261228000000_subgrau_as_22h` | Na noite de encontro, o subgrau vira às 22h de Brasília, depois do rito, e não mais à meia-noite (`subgrade_for`). A subida de grau e as luas dos requisitos não mudam |
| `20261229000000_grau0_sem_leituras` | O Grau 0 deixa de exigir as leituras centrais marcadas como lidas (`grades.requires_readings`): para o Grau I basta a Porta de Prata. Conferido em `testes/subida.sql` |
| `20261230000000_pergunta_por_lua` | Os passos do Grau I com as frases do Grimório e uma pergunta de diário por lua (`subgrades.journal_question`). `pergunta_do_mes(grau, subgrau)` decide qual vale, e `grade_content` e `pair_reminders` passam a usá-la. Conferido em `testes/subida.sql` |
| `20261231000000_links_leituras` | Link do texto de 50 leituras que não tinham nenhum (edições livres; a nota diz a língua quando não é português). Só preenche o que está vazio |

### Vídeo da dupla (sessao.html, js/video.js)

A chamada de vídeo da dupla vai direto entre os navegadores (WebRTC), sem servidor de vídeo. Os recados
para os aparelhos se acharem (oferta, resposta e candidatos de caminho) passam por um canal privado do
Realtime, `video:<group_id>`, com broadcast e presence. As políticas "vídeo da dupla: ouvir" e "vídeo da
dupla: falar" em `realtime.messages` só deixam entrar quem `pode_usar_canal_video(topic)`, isto é, quem é da
dupla (ou trio) atual. Só um lado faz a oferta (o de chave menor); o outro sempre responde. Ainda não há
servidor de retransmissão (TURN): para medir quantas ligações falham sem ele, cada tentativa vai para
`video_tentativas` por `registrar_video()`.

```sql
-- Taxa de falha nos últimos 30 dias, por navegador
select navegador, count(*) filter (where resultado = 'falhou') as falhas, count(*) as tentativas
  from video_tentativas where created_at > now() - interval '30 days'
 group by 1 order by 3 desc;
```

### Atividade e duplas entre quem é assíduo (aba Atividade, js/painel-atividade.js)

Cada página logada chama `registrar_acesso(pagina)` ao abrir (no máximo a cada 15 minutos por página),
que grava em `acessos` o dia e o nome da página. O "último sinal" de uma pessoa (`ultimo_sinal()`) é o
mais recente entre `acessos`, a vela (`presencas`) e o último login; um "dia ativo" é um dia com acesso,
vela ou ofício (`dias_ativos()`).

- **Sorteio**: `draw_seal_siblings()` e `sortear_duplas_pendentes()` só põem em dupla quem deu sinal nos
  últimos 7 dias (`apto_para_dupla()`), ordenando por dias ativos nos últimos 14 para juntar ritmos parecidos.
- **Troca por ausência**: antes do sorteio diário, `trocar_duplas_inativas()` encerra (`ended_reason =
  'troca por ausência'`) toda dupla com 14 dias ou mais em que alguém está há 14 dias sem sinal
  (`ausente_da_dupla()`, contado a partir de 01/12/2026, quando o registro começou). Quem está presente
  recebe um e-mail e entra no sorteio do mesmo dia; quem sumiu volta ao sorteio quando voltar a entrar.
- **Painel**: `staff_atividade(p_dias)` (papéis membros e acolhimento) devolve o resumo, as pessoas ativas
  por dia, o que fizeram (só contagens), as páginas mais abertas, cada pessoa com o último acesso e cada
  dupla com o último acesso dos dois. Não lê diário, anotações, conteúdo de mensagens nem pagamento.

### E-mails do sistema e aba E-mails (js/painel-emails.js)

`send_pending_emails()` roda a cada minuto. Primeiro confere a resposta da Resend aos pedidos anteriores
(`email_outbox.pedido_id` → `net._http_response`): 2xx grava `entregue_em`; 429, 5xx ou tempo esgotado
devolvem o e-mail à fila (até 5 tentativas, em `tentativas`); outra recusa num lote marca `sozinho` e o
e-mail é refeito um a um, para o erro ficar só no endereço com problema. Depois manda **um** pedido a
`/emails/batch` com até 50 e-mails (a Resend aceita 10 pedidos por segundo; antes, 50 pedidos simultâneos
perdiam o que passasse de 10). Cada e-mail vai com o texto puro e com `email_html(assunto, texto, tipo)`,
o mesmo desenho dos modelos do Auth em `supabase/templates`: parágrafo que é só um endereço vira botão.

A aba E-mails (papéis acolhimento e membros) usa `staff_emails(p_busca)`: resumo (contas novas e
confirmadas, tempo até confirmar, atraso dos avisos), contas sem confirmar, a fila de cadastro, os últimos
150 avisos com a situação, e a busca por e-mail ou nome. `staff_pedir_email_auth(conta, 'signup' |
'recover')` pede ao Auth a confirmação de novo ou o link de acesso (registrado em `audit_log`), e
`staff_resultado_pedido()` mostra a resposta; `staff_reenviar_email()` põe uma cópia de um aviso na fila.
