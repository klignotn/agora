// Modo de exemplo (?mock=1): tarô, companheiros, conversa particular, mural e atividade.
// Os textos das aulas aqui são de exemplo: o conteúdo real das aulas fica só no banco (é dos assinantes).
// ?mock=1&assina=0 mostra o tarô trancado.

const NOMES = ["O Louco", "O Mago", "A Sacerdotisa", "A Imperatriz", "O Imperador", "O Hierofante", "Os Enamorados", "O Carro",
  "A Força", "O Eremita", "A Roda da Fortuna", "A Justiça", "O Pendurado", "A Morte", "A Temperança", "O Diabo", "A Torre",
  "A Estrela", "A Lua", "O Sol", "O Julgamento", "O Mundo"];

export function instalarSocial({ RPC, TABLES, state }) {
  const p = state.profile;
  const agora = () => new Date().toISOString();
  const antes = (h) => new Date(Date.now() - h * 3600e3).toISOString();
  const badges = TABLES.badges ? TABLES.badges() : [];

  // ---------- Pessoas ----------
  const PESSOAS = [
    { id: "d-1", nome: "Ana", avatar_path: null, grau: 1, relacao: "companheiro", bio: "Leio Plotino devagar.", cidade: "Recife, PE" },
    { id: "p-1", nome: "Marcos", avatar_path: null, grau: 3, relacao: "companheiro", bio: null, cidade: null },
    { id: "u-3", nome: "Rafael", avatar_path: null, grau: 1, relacao: "nenhuma", bio: "Astrologia e música.", cidade: "Curitiba, PR" },
    { id: "u-4", nome: "Júlia Prado", avatar_path: null, grau: 2, relacao: "recebido", bio: null, cidade: null },
    { id: "u-5", nome: "Teo", avatar_path: null, grau: 1, relacao: "enviado", bio: null, cidade: null },
  ];
  const pessoa = (id) => PESSOAS.find((x) => x.id === id);
  const resumo = ({ id, nome, avatar_path, grau }) => ({ id, nome, avatar_path, grau });

  // Mensagens das salas passam a dizer quem escreveu.
  for (const lista of Object.values(state.mensagens)) {
    for (const m of lista) if (!m.minha) m.autor = m.nome === "Rafael" ? "u-3" : m.nome === "Ana" ? "d-1" : "u-3";
  }

  // ---------- Tarô ----------
  const estudo = new Map([[0, { aberta: true, estudada: true, guardada: false, nota: "O salto antes de saber." }], [1, { aberta: true, estudada: false, guardada: true, nota: "" }]]);
  const lista = () => NOMES.map((nome, numero) => {
    const e = estudo.get(numero) ?? {};
    return { numero, nome, palavras_chave: ["exemplo", "palavra", "chave"], resumo: `${nome}: resumo de exemplo da aula, para ver a grade sem o conteúdo real.`,
      novo: true, gratuita: numero === 0, tem_audio: numero < 3, aberta: Boolean(e.aberta), estudada: Boolean(e.estudada), guardada: Boolean(e.guardada), tem_nota: Boolean(e.nota), companheiros: numero < 3 ? 1 : 0 };
  });
  RPC.tarot_lista = () => ({ assinante: Boolean(p.subscribed), aulas: lista() });
  RPC.tarot_aula = ({ p_numero }) => {
    if (!p.subscribed && p_numero !== 0) throw new Error("As aulas do tarô são para assinantes.");
    const e = estudo.get(p_numero) ?? {};
    estudo.set(p_numero, { ...e, aberta: true });
    return { numero: p_numero, nome: NOMES[p_numero], palavras_chave: ["exemplo", "palavra", "chave"],
      corpo: `${NOMES[p_numero]} é o Arcano ${p_numero}. Este é um texto de exemplo para conferir a página.\n\n## A imagem\n\n- **Um símbolo.** A descrição de um detalhe da carta.\n- **Outro símbolo.** Mais um detalhe, com o que ele significa.\n\n## Significado\n\nUm parágrafo de exemplo sobre o sentido da lâmina na posição normal e invertida.\n\n## Em diálogo com outras cartas\n\nComo esta lâmina conversa com a anterior e a seguinte.`,
      creditos: "Com contribuições de membros do grupo (exemplo)", audio_path: p_numero < 3 ? `tarot/exemplo-${p_numero}.mp3` : null, gratuita: p_numero === 0, estudada: Boolean(e.estudada), guardada: Boolean(e.guardada), nota: e.nota ?? "",
      companheiros: p_numero < 3 ? [resumo(PESSOAS[0])] : [] };
  };
  RPC.tarot_marcar = ({ p_numero, p_estudada, p_guardada, p_nota }) => {
    const e = estudo.get(p_numero) ?? { aberta: true };
    if (p_estudada != null) e.estudada = p_estudada;
    if (p_guardada != null) e.guardada = p_guardada;
    if (p_nota != null) e.nota = p_nota;
    estudo.set(p_numero, e);
    const n = [...estudo.values()].filter((x) => x.estudada).length;
    const notas = [...estudo.values()].filter((x) => x.nota?.trim()).length;
    const novas = [];
    for (const [code, ok] of [["tarot_primeira", n >= 1], ["tarot_sete", n >= 7], ["tarot_notas", notas >= 5], ["tarot_jornada", n >= 22]]) {
      if (ok && !badges.some((b) => b.code === code)) { badges.push({ profile_id: p.id, code, grade_level: p.grade_level, ref: null, earned_at: agora() }); novas.push(code); }
    }
    return { novas };
  };
  if (!badges.some((b) => b.code === "tarot_primeira")) badges.push({ profile_id: p.id, code: "tarot_primeira", grade_level: 1, ref: null, earned_at: antes(30) });

  // ---------- Companheiros ----------
  RPC.companheiros_lista = () => ({
    companheiros: PESSOAS.filter((x) => x.relacao === "companheiro").map(resumo),
    recebidos: PESSOAS.filter((x) => x.relacao === "recebido").map((x) => ({ ...resumo(x), desde: antes(5) })),
    enviados: PESSOAS.filter((x) => x.relacao === "enviado").map((x) => ({ ...resumo(x), desde: antes(20) })),
    bloqueados: PESSOAS.filter((x) => x.relacao === "bloqueado").map(resumo),
  });
  RPC.pessoas_buscar = ({ p_q }) => PESSOAS.filter((x) => x.relacao !== "bloqueado" && x.nome.toLowerCase().includes(String(p_q).toLowerCase()))
    .map((x) => ({ ...resumo(x), relacao: x.relacao }));
  RPC.companheiro_pedir = ({ p_para }) => { const x = pessoa(p_para); x.relacao = x.relacao === "recebido" ? "companheiro" : "enviado"; return x.relacao; };
  RPC.companheiro_responder = ({ p_de, p_aceitar }) => { const x = pessoa(p_de); x.relacao = p_aceitar ? "companheiro" : "nenhuma"; return null; };
  RPC.companheiro_desfazer = ({ p_outro }) => { pessoa(p_outro).relacao = "nenhuma"; return null; };
  RPC.bloquear = ({ p_outro, p_bloquear }) => { pessoa(p_outro).relacao = p_bloquear ? "bloqueado" : "nenhuma"; return null; };
  RPC.perfil_de = ({ p_id }) => {
    if (p_id === p.id) {
      return { id: p.id, nome: p.nickname || p.name, avatar_path: p.avatar_path, grau: p.grade_level, relacao: "eu", aberto: Boolean(p.perfil_aberto),
        desde: p.created_at, fundador: false, equipe: false, bio: p.bio, cidade: `${p.city}, ${p.state}`, instagram: null,
        insignias: badges.map(({ code, grade_level, ref, earned_at }) => ({ code, grade_level, ref, earned_at })),
        tarot_estudadas: [...estudo.values()].filter((x) => x.estudada).length, companheiros: 2, em_comum: 0, publicacoes: posts.filter((x) => x.autor.id === p.id).length };
    }
    const x = pessoa(p_id);
    if (!x) throw new Error("Perfil não encontrado.");
    const aberto = x.id !== "u-5";
    return { ...resumo(x), relacao: x.relacao, aberto, desde: antes(24 * 120), fundador: false, equipe: x.id === "p-1",
      bio: aberto ? x.bio : null, cidade: aberto ? x.cidade : null, instagram: x.relacao === "companheiro" && aberto ? "exemplo" : null,
      insignias: [{ code: "semana_planetaria", grade_level: 1, ref: null, earned_at: antes(200) }, { code: "tarot_sete", grade_level: 1, ref: null, earned_at: antes(48) }],
      tarot_estudadas: 7, companheiros: 4, em_comum: 1, publicacoes: posts.filter((y) => y.autor.id === x.id).length };
  };

  // ---------- Particular ----------
  const particulares = { "d-1": [{ id: 501, autor: "d-1", corpo: "Viu a aula da Estrela? Lembrei da nossa conversa sobre o diário.", criada_em: antes(3), nova: true }] };
  RPC.particulares = () => PESSOAS.filter((x) => x.relacao === "companheiro" || particulares[x.id]).map((x) => {
    const ms = particulares[x.id] ?? [];
    const u = ms.at(-1);
    return { ...resumo(x), ultima: u?.corpo ?? u?.anexo?.titulo ?? null, ultima_em: u?.criada_em ?? null, novas: ms.filter((m) => m.nova).length, companheiro: x.relacao === "companheiro" };
  });
  RPC.conversa_particular = ({ p_com }) => {
    const x = pessoa(p_com);
    if (!x) throw new Error("Pessoa não encontrada.");
    const ms = (particulares[p_com] ??= []);
    const r = { sala: `par:${p_com}`, com: resumo(x), pode_escrever: x.relacao === "companheiro",
      mensagens: ms.map((m) => ({ ...m, minha: m.autor === p.id, nome: m.autor === p.id ? p.nickname : x.nome, avatar_path: null, apagada: false, pode_apagar: m.autor === p.id })) };
    for (const m of ms) m.nova = false;
    return r;
  };
  RPC.enviar_particular = ({ p_com, p_corpo, p_anexo }) => {
    const id = Date.now();
    (particulares[p_com] ??= []).push({ id, autor: p.id, corpo: p_corpo || null, anexo: p_anexo ? { tipo: p_anexo.tipo, ref: p_anexo.ref, titulo: `Compartilhado (${p_anexo.tipo})`, detalhe: "exemplo" } : null, criada_em: agora(), nova: false });
    return id;
  };
  const novasAntes = RPC.mensagens_novas;
  RPC.mensagens_novas = () => ({ ...novasAntes(),
    particular: Object.values(particulares).flat().filter((m) => m.nova).length,
    pedidos: PESSOAS.filter((x) => x.relacao === "recebido").length,
    avisos: avisos.filter((a) => !a.lido && a.tipo !== "pedido" && a.tipo !== "mensagem").length });

  // ---------- Mural ----------
  const eu = { id: p.id, nome: p.nickname || p.name, avatar_path: p.avatar_path, grau: p.grade_level };
  const posts = [
    { id: "post-a", autor: resumo(PESSOAS[0]), corpo: "Primeira lua cheia anotando a fase todas as noites. A Lua da Sacerdotisa ficou comigo a semana toda.", imagem_path: "exemplo.jpg", anexo: null, publico: "todos", criado_em: antes(2), curtidas: 4, curti: false,
      comentarios: 3, ultimos: [{ id: 1, corpo: "Que imagem!", autor: resumo(PESSOAS[2]) }, { id: 2, corpo: "Também anotei.", autor: resumo(PESSOAS[1]) }], compartilhamentos: 1, minha: false, pode_apagar: false },
    { id: "post-b", autor: resumo(PESSOAS[2]), corpo: "Alguém quer estudar O Eremita junto nesta semana?", imagem_path: null, anexo: { tipo: "tarot", ref: 9, titulo: "O Eremita", detalhe: "Tarô · Arcano IX", href: "magia.html#taro-9" }, publico: "todos", criado_em: antes(26), curtidas: 2, curti: true, comentarios: 0, ultimos: [], compartilhamentos: 0, minha: false, pode_apagar: false },
    { id: "post-c", autor: resumo(PESSOAS[1]), corpo: "Só para os companheiros: a roda de sábado mudou para as 20h.", imagem_path: null, anexo: null, publico: "companheiros", criado_em: antes(50), curtidas: 1, curti: false, comentarios: 0, ultimos: [], compartilhamentos: 0, minha: false, pode_apagar: false },
  ];
  const comentarios = { "post-a": [{ id: 1, corpo: "Que imagem!", criado_em: antes(1.5), autor: resumo(PESSOAS[2]), pode_apagar: false }, { id: 2, corpo: "Também anotei.", criado_em: antes(1.2), autor: resumo(PESSOAS[1]), pode_apagar: false }, { id: 3, corpo: "Bonito demais.", criado_em: antes(1), autor: resumo(PESSOAS[3]), pode_apagar: false }] };
  const companheiro = (id) => id === p.id || pessoa(id)?.relacao === "companheiro";
  RPC.mural_feed = ({ p_filtro, p_antes, p_autor }) => posts
    .filter((x) => (x.publico === "todos" || companheiro(x.autor.id)) && (!p_autor || x.autor.id === p_autor)
      && (p_filtro !== "companheiros" || companheiro(x.autor.id)) && (!p_antes || x.criado_em < p_antes))
    .sort((a, b) => (a.criado_em < b.criado_em ? 1 : -1)).slice(0, 20);
  RPC.mural_post = ({ p_post }) => posts.find((x) => x.id === p_post) ?? null;
  RPC.mural_publicar = ({ p_corpo, p_imagem_path, p_anexo, p_publico }) => {
    const id = `post-${Date.now()}`;
    posts.unshift({ id, autor: eu, corpo: p_corpo || null, imagem_path: p_imagem_path ? "exemplo.jpg" : null,
      anexo: p_anexo ? { tipo: p_anexo.tipo, ref: p_anexo.ref, titulo: p_anexo.tipo === "tarot" ? `Lâmina ${p_anexo.ref}` : "Compartilhado", detalhe: "exemplo", href: p_anexo.tipo === "tarot" ? `magia.html#taro-${p_anexo.ref}` : null } : null,
      publico: p_publico, criado_em: agora(), curtidas: 0, curti: false, comentarios: 0, ultimos: [], compartilhamentos: 0, minha: true, pode_apagar: true });
    return id;
  };
  RPC.mural_apagar = ({ p_post }) => { posts.splice(posts.findIndex((x) => x.id === p_post), 1); return null; };
  RPC.mural_curtir = ({ p_post, p_curtir }) => {
    const x = posts.find((y) => y.id === p_post);
    if (x.curti !== p_curtir) { x.curti = p_curtir; x.curtidas += p_curtir ? 1 : -1; }
    return { curti: x.curti, curtidas: x.curtidas };
  };
  RPC.mural_comentarios_de = ({ p_post }) => comentarios[p_post] ?? [];
  RPC.mural_comentar = ({ p_post, p_corpo }) => {
    const id = Date.now();
    (comentarios[p_post] ??= []).push({ id, corpo: p_corpo, criado_em: agora(), autor: eu, pode_apagar: true });
    const x = posts.find((y) => y.id === p_post); x.comentarios += 1;
    return id;
  };
  RPC.mural_apagar_comentario = ({ p_id }) => {
    for (const [k, l] of Object.entries(comentarios)) {
      const i = l.findIndex((c) => c.id === p_id);
      if (i >= 0) { l.splice(i, 1); posts.find((y) => y.id === k).comentarios -= 1; }
    }
    return null;
  };
  RPC.mural_denunciar = () => null;
  const denuncias = [{ id: 1, criado_em: antes(5), motivo: "Propaganda de outro curso.", quem: "Rafael", post: "post-c", comentario: null, post_de: "post-c",
    texto: "Só para os companheiros: a roda de sábado mudou para as 20h.", imagem_path: null, autor: "Marcos", apagado: false }];
  RPC.mural_denuncias_abertas = () => denuncias;
  RPC.mural_denuncia_resolver = ({ p_id }) => { const i = denuncias.findIndex((d) => d.id === p_id); if (i >= 0) denuncias.splice(i, 1); return null; };

  // ---------- Atividade ----------
  const avisos = [
    { id: 1, tipo: "curtida", texto: "Ana curtiu a sua publicação.", url: "/conversa.html#post-post-a", criado_em: antes(1), lido: false, de: resumo(PESSOAS[0]), pendente: false },
    { id: 2, tipo: "pedido", texto: "Júlia Prado quer ser sua companhia de caminho.", url: "/conversa.html#particular", criado_em: antes(5), lido: false, de: resumo(PESSOAS[3]), pendente: true },
    { id: 3, tipo: "comentario", texto: "Rafael comentou: que imagem!", url: "/conversa.html#post-post-a", criado_em: antes(1.5), lido: true, de: resumo(PESSOAS[2]), pendente: false },
  ];
  RPC.meus_avisos = () => avisos.map((a) => ({ ...a, pendente: a.tipo === "pedido" && pessoa(a.de.id)?.relacao === "recebido" }));
  RPC.avisos_lidos = () => { for (const a of avisos) a.lido = true; return null; };
  RPC.meus_dados_sociais = () => ({ estudo_do_taro: [...estudo.entries()].map(([n, e]) => ({ lamina: NOMES[n], ...e })), companheiros: RPC.companheiros_lista().companheiros, publicacoes_no_mural: posts.filter((x) => x.minha) });
}
