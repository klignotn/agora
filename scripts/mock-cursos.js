// Modo de exemplo (?mock=1) dos níveis, cursos, criadores, presentes e captação.
//   &vip=1      a conta assina a Tutoria VIP (tutorias, roda, devolutiva, curso do trimestre)
//   &circulo2=1 a conta assina o Círculo
//   &criador=1  a conta é criadora (espaço de criação com um curso publicado e um rascunho)
//   &vitrine=0  a vitrine vazia ("em construção")
export function instalarCursos({ RPC, state, q }) {
  const p = state.profile;
  const agora = Date.now();
  const iso = (dias, hora = 21) => { const d = new Date(agora + dias * 864e5); d.setUTCHours(hora + 3, 0, 0, 0); return d.toISOString(); };
  const nivel = q.has("vip") ? "vip" : q.has("circulo2") ? "circulo" : p.subscribed ? "assinante" : "aberto";
  if (q.has("vip")) Object.assign(p.subscription ?? {}, { plan: "vip", price: 899.9 });
  if (q.has("circulo2")) Object.assign(p.subscription ?? {}, { plan: "circulo", price: 79.9 });
  const desconto = { vip: 25, circulo: 25, assinante: 10, aberto: 0 }[nivel];
  const cursos = q.get("vitrine") === "0" ? [] : [
    { id: "c1", slug: "introducao-ao-corpus-hermeticum", titulo: "Introdução ao Corpus Hermeticum", resumo: "Exemplo de curso: a leitura do Poimandres, tratado por tratado.", descricao: "Curso de exemplo do modo de demonstração.\n\nO texto real vem de quem cria o curso.", formato: "curso", preco: 120, criador: "Marcos Albuquerque", bio: "Exemplo de biografia.", status: "publicado",
      aulas: [{ id: "a1", posicao: 1, titulo: "Aula aberta de exemplo", descricao: "", youtube_id: "uWoyawOVRWA", duracao_min: 9, aberta: true }, { id: "a2", posicao: 2, titulo: "Aula fechada de exemplo", descricao: "", youtube_id: "uWoyawOVRWA", duracao_min: 40, aberta: false }] },
  ];
  const comprados = new Set();
  let creditoUsado = false;
  const tutorias = q.has("vip") ? [0, 7, 14, 21].map((d, i) => ({ id: `t${i}`, inicio: iso(d + 2, 19), duracao_min: 60, link: "https://meet.google.com/abc-defg-hij", tutor: "Ana", pedido_remarcar: null })) : [];
  const presentes = [];
  const meuCurso = q.has("criador") ? { ...cursos[0], id: "c1", vendas: 3, nota_equipe: null } : null;
  const rascunho = { id: "c2", slug: "oficina-de-exemplo", titulo: "Oficina de exemplo", resumo: "", descricao: "", formato: "oficina", preco: 45, status: "rascunho", vendas: 0, nota_equipe: null, aulas: [] };

  Object.assign(RPC, {
    registrar_evento: () => null,
    vitrine_cursos: () => cursos.map((c) => ({ slug: c.slug, titulo: c.titulo, resumo: c.resumo, formato: c.formato, preco: c.preco, criador: c.criador, aulas: c.aulas.length, minutos: 49 })),
    curso_publico: ({ p_slug }) => {
      const c = cursos.find((x) => x.slug === p_slug) ?? (q.has("criador") && p_slug === rascunho.slug ? { ...rascunho, criador: "Helena" } : null);
      if (!c) return null;
      const acesso = comprados.has(c.id) || q.has("criador");
      return { slug: c.slug, titulo: c.titulo, resumo: c.resumo, descricao: c.descricao, formato: c.formato, status: c.status, preco: c.preco, tem_criador: true,
        criador: { nome: c.criador, bio: c.bio ?? "" }, logado: true, acesso, eh_dono: q.has("criador"), desconto_pct: desconto,
        preco_para_mim: Math.round(c.preco * (100 - desconto)) / 100, pode_credito: ["vip", "circulo"].includes(nivel) && !creditoUsado && !acesso,
        aulas: (c.aulas ?? []).map((a) => ({ ...a, youtube_id: acesso || a.aberta ? a.youtube_id : null })) };
    },
    candidatar_criador: ({ p_proposta }) => { if ((p_proposta ?? "").trim().length < 40) throw new Error("Conte a proposta em pelo menos algumas linhas (40 caracteres)."); return { ok: true }; },
    pedir_fontes: ({ p_consentimento }) => { if (!p_consentimento) throw new Error("Marque a caixa de consentimento."); return { ok: true }; },
    descadastrar_lead: () => true,
    meu_nivel: () => ({ nivel, plano: p.subscription?.plan ?? null, mecenas: false, presente: false, paid_until: p.subscription?.paid_until ?? null,
      cancelamento_pedido_em: null, pode_cancelar: p.subscribed, desconto_cursos: desconto, credito_curso: ["vip", "circulo"].includes(nivel) && !creditoUsado, criador: q.has("criador") }),
    resgatar_curso_com_credito: ({ p_slug }) => { const c = cursos.find((x) => x.slug === p_slug); comprados.add(c.id); creditoUsado = true; return { ok: true }; },
    meus_cursos: () => cursos.filter((c) => comprados.has(c.id)).map((c) => ({ slug: c.slug, titulo: c.titulo, formato: c.formato, desde: new Date().toISOString() })),
    minhas_tutorias: () => ({ vip: nivel === "vip", proximas: tutorias, realizadas_mes: q.has("vip") ? 1 : 0 }),
    pedir_remarcar_tutoria: ({ p_id, p_texto }) => { tutorias.find((t) => t.id === p_id).pedido_remarcar = p_texto; },
    rodas_do_circulo: () => ["vip", "circulo"].includes(nivel) ? [{ id: "r1", inicio: iso(10), tema: "Roda de exemplo: o Banquete", link: "https://meet.google.com/abc-defg-hij" }] : [],
    minhas_devolutivas: () => q.has("vip") ? [{ grau: 1, titulo: "O que deixei na porta", texto: "Devolutiva de exemplo do modo de demonstração.\n\nO texto real é escrito pela equipe.", em: new Date().toISOString() }] : [],
    meus_presentes: () => presentes,
    resgatar_presente: ({ p_codigo }) => { if (!/^PRESENTE-/i.test(p_codigo ?? "")) throw new Error("Código inválido ou já usado."); return { ok: true, ate: new Date(agora + 90 * 864e5).toISOString().slice(0, 10) }; },
    meu_painel_criador: () => q.has("criador") ? { nome_publico: "Helena", bio: "", ativo: true, cursos: [meuCurso, rascunho], saldo: 252,
      extrato: [{ tipo: "venda", valor: 84, nota: "70% de 120", em: iso(-3), curso: meuCurso.titulo }, { tipo: "venda", valor: 168, nota: "", em: iso(-9), curso: meuCurso.titulo }] } : null,
    criador_salvar_curso: ({ p_titulo }) => { rascunho.titulo = p_titulo; return "c2"; },
    criador_salvar_aula: ({ p_titulo }) => { rascunho.aulas.push({ id: `a${rascunho.aulas.length + 9}`, posicao: rascunho.aulas.length + 1, titulo: p_titulo, youtube_id: null, duracao_min: null, aberta: false }); return "a"; },
    criador_apagar_aula: ({ p_id }) => { rascunho.aulas = rascunho.aulas.filter((a) => a.id !== p_id); },
    criador_enviar_revisao: () => { if (!rascunho.aulas.length) throw new Error("Cadastre ao menos uma aula antes de enviar."); rascunho.status = "em_revisao"; },
    staff_cursos: () => ({
      candidaturas: [{ id: "k1", nome: "Joaquim Teles", email: "joaquim@exemplo.org", formato: "oficina", area: "Astrologia medieval", proposta: "Proposta de exemplo do modo de demonstração, com mais de quarenta caracteres.", links: "", status: "nova", nota_equipe: null, created_at: iso(-2) }],
      cursos: [{ id: "c1", slug: cursos[0]?.slug ?? "x", titulo: "Introdução ao Corpus Hermeticum", status: "publicado", preco: 120, formato: "curso", percentual_criador: null, nota_equipe: null, criador: "Marcos Albuquerque", aulas: 2, vendas: 3, receita: 306 }],
      criadores: [{ profile_id: "p-1", nome: "Marcos Albuquerque", membro_comunidade: true, ativo: true, saldo: 183.6 }],
      vendas: [{ curso: "Introdução ao Corpus Hermeticum", canal: "vitrine", valor: 108, valor_criador: 64.8, status: "paga", em: iso(-1) }],
    }),
    staff_candidatura: () => ({ ok: true }), staff_curso: () => null, staff_novo_curso: () => "c9", staff_salvar_aula: () => "a9",
    staff_lancamento_criador: () => null, staff_conceder_curso: () => null,
    staff_niveis: () => ({
      vips: [{ profile_id: "v1", nome: "Joaquim Teles", email: "joaquim@exemplo.org", desde: iso(-20), paid_until: iso(10).slice(0, 10), marcadas_mes: 2, proxima: iso(3) }],
      tutorias: [{ id: "t1", aluno: "Joaquim Teles", aluno_id: "v1", tutor: "Ana", tutor_id: "s1", inicio: iso(3), link: null, status: "marcada", pedido_remarcar: "Prefiro quinta à noite", nota_equipe: null }],
      equipe: [{ id: "s1", nome: "Ana" }, { id: "s2", nome: "Marcos" }],
      rodas: [{ id: "r1", inicio: iso(10), tema: "O Banquete", link: null }], circulo: 4,
      devolutivas: [{ monografia_id: "m-9", nome: "Joaquim Teles", grau: 1, titulo: "A porta", status: "enviada", enviada: iso(-5), feita: false }],
    }),
    staff_marcar_tutorias: () => 4, staff_tutoria: () => null, staff_salvar_roda: () => "r2", staff_apagar_roda: () => null,
    staff_devolutiva: () => ({ titulo: "A porta", corpo: "Texto de exemplo da monografia.", grau: 1, arquivo: null, texto: null }),
    staff_salvar_devolutiva: () => null,
    staff_captacao: () => ({
      indicacoes: [{ id: "i1", padrinho: "Marcos Albuquerque", padrinho_email: "marcos@exemplo.org", afilhado: "Helena", status: "a_aplicar", nota: null, em: iso(-1) }],
      presentes: [{ comprador: "Helena", meses: 3, plano: "mensal", valor: 89.7, status: "pago", codigo: "PRESENTE-AB12CD34", em: iso(-4) }],
      leads: { total: 37, descadastrados: 2, ultimos_30: 30, por_origem: { site: 20, instagram: 17 }, pdf_configurado: false },
      funil: [{ evento: "cta_hero", origem: "instagram", total: 120 }, { evento: "conta_criada", origem: "instagram", total: 31 }, { evento: "checkout_inicio", origem: "direto", total: 9 }],
    }),
    staff_indicacao: () => null,
  });
}
