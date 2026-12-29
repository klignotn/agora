-- Quem pode chamar o quê. Falha com uma mensagem clara se:
-- * aparecer função chamável pelo anon ou por quem está logado que não está na lista abaixo, ou
--   se uma da lista deixar de ser chamável;
-- * o anon ganhar leitura de alguma tabela fora de meetings e subgrades, ou qualquer escrita;
-- * quem está logado ganhar escrita direta (insert, update ou delete) numa tabela fora da lista;
-- * alguma tabela de public ficar sem RLS, ou alguma função security definer sem search_path fixo;
-- * alguma função tiver update ou delete sem "where", que o Supabase recusa no que vem do site.
--
-- Criou uma RPC para o navegador, ou deu grant de escrita numa tabela? Acrescente o nome aqui no
-- mesmo commit. Função que não é para o navegador leva
-- `revoke execute ... from public, anon, authenticated`.
--
-- Só lê o catálogo e termina em rollback. Rodar: veja supabase/testes/README.md.

begin;

do $$
declare
  anon_funcoes text[] := array[
    'entrar_na_fila', 'fila_cadastro_status', 'leitura_publica', 'posicao_na_fila', 'today_br',
    -- Níveis, cursos e captação (20261216000300)
    'candidatar_criador', 'curso_publico', 'descadastrar_lead', 'pedir_fontes',
    'registrar_evento', 'vitrine_cursos',
    -- Mercado (20261223000100)
    'mercado_anuncio', 'mercado_banca', 'mercado_buscar', 'mercado_denunciar', 'mercado_esperar', 'mercado_horarios', 'mercado_inicio',
    'mercado_mapa', 'mercado_perguntar', 'mercado_registrar', 'mercado_vendedor', 'pedido_avaliar', 'pedido_confirmar',
    'pedido_escrever', 'pedido_problema', 'pedido_remarcar', 'pedido_responder_dados', 'pedido_ver', 'pedidos_reenviar'];
  -- Tudo o que o navegador chama (js/), mais as funções usadas dentro de policies (has_role,
  -- is_staff, can_*, pode_*...), que precisam ser executáveis por quem consulta.
  auth_funcoes text[] := array[
    'agendar_pratica', 'apagar_mensagem', 'avisos_lidos', 'bloquear', 'buscar_portal', 'caderno',
    'can_read_text_file', 'can_review_file', 'can_see_avatar', 'check_coupon', 'circulos_lista',
    'claim_founder', 'companheiro_desfazer', 'companheiro_pedir', 'companheiro_responder',
    'companheiros_lista', 'complete_task', 'confirmar_idade', 'conversa', 'conversa_particular',
    'create_invite', 'current_stage', 'delete_my_account', 'entrar_circulo', 'entrar_na_fila',
    'enviar_mensagem', 'enviar_particular', 'fila_cadastro_status', 'grade_content', 'graus_visiveis',
    'grupo_assinantes', 'has_active_subscription', 'has_role', 'in_my_seal_group', 'insignias_de',
    'is_staff', 'leitura_arquivo', 'leitura_publica', 'leituras_arquivo', 'log_text_open',
    'magia_lista', 'marcar_presenca_encontro', 'marcar_presenca_reuniao', 'mensagens_novas', 'meu_grau', 'meu_livro_impresso',
    'meus_avisos', 'meus_dados_assinatura', 'meus_dados_sociais', 'minha_bolsa_padrinho',
    'minhas_respostas_selo', 'mural_apagar', 'mural_apagar_comentario', 'mural_comentar',
    'mural_comentarios_de', 'mural_curtir', 'mural_denuncia_resolver', 'mural_denunciar',
    'mural_denuncias_abertas', 'mural_feed', 'mural_post', 'mural_publicar', 'my_ai_status',
    'my_assiduidade', 'my_florilegio', 'my_invites', 'my_profile', 'my_relationships',
    'my_requirements', 'my_reviews', 'my_sky', 'nivel_pratica', 'particulares', 'pedir_livro',
    'perfil_de', 'pergunta_selo', 'pessoas_buscar', 'pode_ler_sala',
    'pode_ver_foto_mural', 'posicao_na_fila', 'push_cancelar', 'push_inscrever',
    'push_meus_aparelhos', 'ranking_membros', 'reading_allowed', 'recover_day', 'redeem_invite', 'registrar_acesso',
    'registrar_origem', 'registrar_presenca',
    'responder_selo', 'reunioes_de_quinta', 'sair_circulo', 'salvar_nascimento', 'set_ai_consent',
    'set_pending_invite', 'set_sponsor_step',
    'staff_add_reviewer', 'staff_assiduidade', 'staff_assiduidade_listas', 'staff_atividade',
    'staff_audit', 'staff_bolsas_padrinhos', 'staff_circulos', 'staff_cohorts',
    'staff_emails', 'staff_finance', 'staff_funil', 'staff_me', 'staff_member', 'staff_members',
    'staff_metrics', 'staff_oficio_pendencias', 'staff_pedido_livro', 'staff_pedidos_livro',
    'staff_pedir_email_auth', 'staff_pratica_grau0', 'staff_presenca_reuniao', 'staff_reenviar_email',
    'staff_registrar_contato', 'staff_relations_queue', 'staff_replace_reviewer',
    'staff_resultado_pedido', 'staff_reunioes', 'staff_reviews_queue', 'staff_satisfacao',
    'staff_set_grade', 'staff_set_notes', 'staff_set_password', 'staff_set_pratica_grau0',
    'staff_set_role', 'staff_set_sponsor', 'staff_team', 'submit_review',
    'tarot_audio_gratuito', 'tarot_aula', 'tarot_lista', 'tarot_marcar', 'tirar_sorte', 'today_br',
    'today_office',
    -- Níveis, cursos e captação (20261216000300)
    'candidatar_criador', 'curso_publico', 'descadastrar_lead', 'pedir_fontes',
    'registrar_evento', 'vitrine_cursos',
    -- Mercado (20261223000100)
    'mercado_anuncio', 'mercado_banca', 'mercado_buscar', 'mercado_denunciar', 'mercado_esperar', 'mercado_horarios', 'mercado_inicio',
    'mercado_mapa', 'mercado_perguntar', 'mercado_registrar', 'mercado_vendedor', 'pedido_avaliar', 'pedido_confirmar',
    'pedido_escrever', 'pedido_problema', 'pedido_remarcar', 'pedido_responder_dados', 'pedido_ver',
    'anuncio_acao', 'anuncio_enviar', 'anuncio_salvar', 'banca_bloquear', 'banca_dados_salvar', 'banca_entregar',
    'banca_enviar', 'banca_escrever', 'banca_horarios_salvar', 'banca_pausar', 'banca_pedido', 'banca_responder',
    'banca_responder_avaliacao', 'banca_salvar', 'mercado_comprador', 'mercado_meus_salvos', 'mercado_salvar', 'meus_pedidos', 'minha_banca', 'pedidos_reenviar',
    'minha_pasta_mercado', 'staff_anuncio_decidir', 'staff_avaliacao_ocultar', 'staff_banca_decidir',
    'staff_denuncia_resolver', 'staff_mercado', 'staff_mercado_banca', 'staff_mercado_contas', 'staff_mercado_destacar', 'staff_mercado_envio', 'staff_mercado_esperas', 'staff_pedido', 'staff_pedido_escrever', 'staff_youdraw', 'staff_youdraw_anuncio', 'staff_youdraw_pedido',
    'staff_pedido_liberar', 'staff_repasse', 'staff_repasses_preparar',
    'criador_apagar_aula', 'criador_enviar_revisao', 'criador_salvar_aula', 'criador_salvar_curso',
    'meu_nivel', 'meu_painel_criador', 'meus_cursos', 'meus_presentes', 'minhas_devolutivas',
    'minhas_tutorias', 'pedir_remarcar_tutoria', 'resgatar_curso_com_credito', 'resgatar_presente',
    'rodas_do_circulo', 'staff_apagar_roda', 'staff_candidatura', 'staff_captacao', 'staff_conceder_curso',
    'staff_curso', 'staff_cursos', 'staff_devolutiva', 'staff_indicacao', 'staff_lancamento_criador',
    'staff_marcar_tutorias', 'staff_niveis', 'staff_novo_curso', 'staff_salvar_aula',
    'staff_salvar_devolutiva', 'staff_salvar_roda', 'staff_tutoria'];
  anon_leitura text[] := array['meetings', 'subgrades'];
  auth_escrita text[] := array[
    'circulo_membros', 'circulos', 'coupons', 'daily_readings', 'journal_analyses',
    'journal_entries', 'lessons', 'magia', 'meetings', 'member_monographs', 'members',
    'practice_stages', 'praticas_agendadas', 'reading_notes', 'reading_progress', 'readings',
    'removal_queue', 'reunioes', 'settings', 'staff_roles', 'swap_requests', 'texts'];
  atual   text[];
  novas   text[];
  sumiram text[];
  erros   text[] := '{}';
begin
  -- Funções chamáveis (as de trigger ficam de fora: não dá para chamá-las direto).
  select coalesce(array_agg(distinct p.proname), '{}') into atual
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype
     and has_function_privilege('anon', p.oid, 'execute');
  novas   := array(select unnest(atual) except select unnest(anon_funcoes) order by 1);
  sumiram := array(select unnest(anon_funcoes) except select unnest(atual) order by 1);
  if cardinality(novas) + cardinality(sumiram) > 0 then
    erros := erros || format('funções do anon: novas %s, sumiram %s', novas, sumiram);
  end if;

  select coalesce(array_agg(distinct p.proname), '{}') into atual
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prorettype <> 'trigger'::regtype
     and has_function_privilege('authenticated', p.oid, 'execute');
  novas   := array(select unnest(atual) except select unnest(auth_funcoes) order by 1);
  sumiram := array(select unnest(auth_funcoes) except select unnest(atual) order by 1);
  if cardinality(novas) + cardinality(sumiram) > 0 then
    erros := erros || format('funções de authenticated: novas %s, sumiram %s', novas, sumiram);
  end if;

  -- Tabelas: leitura e escrita do anon.
  select coalesce(array_agg(c.relname order by c.relname), '{}') into atual
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm')
     and has_table_privilege('anon', c.oid, 'select');
  novas   := array(select unnest(atual) except select unnest(anon_leitura) order by 1);
  sumiram := array(select unnest(anon_leitura) except select unnest(atual) order by 1);
  if cardinality(novas) + cardinality(sumiram) > 0 then
    erros := erros || format('leitura do anon: novas %s, sumiram %s', novas, sumiram);
  end if;

  select coalesce(array_agg(c.relname order by c.relname), '{}') into atual
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and (has_table_privilege('anon', c.oid, 'insert') or has_table_privilege('anon', c.oid, 'update')
          or has_table_privilege('anon', c.oid, 'delete'));
  if cardinality(atual) > 0 then
    erros := erros || format('o anon pode escrever em %s', atual);
  end if;

  -- Escrita direta de quem está logado (grant por coluna, como em profiles, não entra aqui).
  select coalesce(array_agg(c.relname order by c.relname), '{}') into atual
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p')
     and (has_table_privilege('authenticated', c.oid, 'insert') or has_table_privilege('authenticated', c.oid, 'update')
          or has_table_privilege('authenticated', c.oid, 'delete'));
  novas   := array(select unnest(atual) except select unnest(auth_escrita) order by 1);
  sumiram := array(select unnest(auth_escrita) except select unnest(atual) order by 1);
  if cardinality(novas) + cardinality(sumiram) > 0 then
    erros := erros || format('escrita de authenticated: novas %s, sumiram %s', novas, sumiram);
  end if;

  -- RLS em todas as tabelas de public.
  select coalesce(array_agg(c.relname order by c.relname), '{}') into atual
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity;
  if cardinality(atual) > 0 then
    erros := erros || format('tabelas sem RLS: %s', atual);
  end if;

  -- Toda função security definer com search_path fixo.
  select coalesce(array_agg(p.proname order by p.proname), '{}') into atual
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosecdef
     and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%');
  if cardinality(atual) > 0 then
    erros := erros || format('security definer sem search_path: %s', atual);
  end if;

  if cardinality(erros) > 0 then
    raise exception E'Privilégios fora do esperado:\n- %', array_to_string(erros, E'\n- ');
  end if;
  raise notice 'privilegios.sql: ok';
end $$;

do $$
declare v_sem text;
begin
  select string_agg(distinct p.proname, ', ') into v_sem
    from pg_proc p, regexp_split_to_table(regexp_replace(p.prosrc, '--[^\n]*', '', 'g'), ';') s
   where p.pronamespace = 'public'::regnamespace and s ~* '\m(update\s+[\w.]+(\s+\w+)?\s+set|delete\s+from)\M' and s !~* '\mwhere\M';
  if v_sem is not null then raise exception 'update ou delete sem where (o Supabase recusa): %', v_sem; end if;
end $$;

rollback;
