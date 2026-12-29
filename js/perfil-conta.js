// Perfil, vista "Conta": o que os outros veem, dados pessoais, assinatura (e a pausa), segurança,
// histórico e "Meus dados" (exportar e excluir a conta, LGPD).
import { assinarHref, authMessage, avatar, el, formatDate, gradeLabel, icon, praticaLiberada, sb, toast, todayBR } from "./sb.js";
import { filhos, GRAUS, MOCK, selo } from "./ui.js";
import { botaoInstalar } from "./instalar.js";
import { desligarPush, ligarPush, precisaTelaInicio, pushBloqueado, pushDisponivel, sincronizarPush } from "./push.js";
import { pessoaHref } from "./social.js";
import { analyses, fact, feedback, fullGrade, invites, journal, me, monos, refresh, reqs, section, session, uid } from "./perfil-comum.js";

const SUB_STATUS = { ativo: "Ativa", pendente: "Aguardando pagamento", cancelado: "Cancelada", inadimplente: "Suspensa (pagamento atrasado)", pausado: "Em pausa" };

/**
 * Conta → O que os outros veem: perfil aberto, avisos sociais e quem você bloqueou.
 * (Antes ficava no meio de "Companheiros e conquistas", na vista Você.)
 */
export function renderVisibilidade() {
  const bloqueadosArea = el("div", { class: "companheiros-area" });
  const linhaPessoa = (p, ...extra) => el("li", { class: "pessoa-linha" },
    el("a", { href: pessoaHref(p.id), class: "pessoa-linha-nome" }, avatar(p, "s"),
      el("span", {}, el("strong", {}, p.nome), el("span", { class: "ajuda" }, ` · ${gradeLabel(p.grau)}`))), ...extra);

  async function carregar() {
    const { data, error } = await sb.rpc("companheiros_lista");
    if (error) return bloqueadosArea.replaceChildren(el("p", { class: "erro" }, authMessage(error)));
    const bloqueados = data?.bloqueados ?? [];
    bloqueadosArea.replaceChildren(...filhos(
      bloqueados.length > 0 && el("details", {}, el("summary", { class: "link" }, `Pessoas bloqueadas (${bloqueados.length})`),
        el("ul", { class: "pessoas-lista" }, bloqueados.map((p) => linhaPessoa(p, el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
          const { error: e2 } = await sb.rpc("bloquear", { p_outro: p.id, p_bloquear: false });
          if (e2) return toast(authMessage(e2), "erro");
          carregar();
        } }, "Desbloquear")))))));
  }
  carregar();

  const escolha = (campo, rotulo, ajuda, msgs) => el("label", { class: "check" },
    el("input", { type: "checkbox", checked: Boolean(me[campo]), onchange: async (e) => {
      const alvo = e.currentTarget;
      const { error } = await sb.from("profiles").update({ [campo]: alvo.checked }).eq("id", uid);
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me[campo] = alvo.checked;
      toast(alvo.checked ? msgs[0] : msgs[1]);
    } }),
    el("span", {}, rotulo, el("span", { class: "ajuda bloco-ajuda" }, ajuda)));

  return section("visibilidade", "O que os outros veem",
    escolha("perfil_aberto", "Abrir meu perfil aos membros",
      " Foto, bio e cidade aparecem para quem abrir o seu perfil. Fechado, só companheiros veem a foto.",
      ["Perfil aberto aos membros.", "Perfil reservado."]),
    escolha("avisos_sociais", "Avisar no celular sobre curtidas, comentários, pedidos e mensagens",
      " Vale para os aparelhos com notificação ligada (em Meus dados, logo abaixo). A lista de atividade, na Conversa, aparece sempre.",
      ["Os avisos vão chegar no celular.", "Os avisos ficam só na lista de atividade."]),
    bloqueadosArea,
    el("p", {}, el("a", { class: "link", href: pessoaHref(uid) }, "Ver meu perfil como os outros veem", icon("seta", "16"))));
}

// ---------- Dados pessoais ----------

export function renderPersonal() {
  const field = (id, label, attrs = {}, cls = "") => el("div", { class: cls },
    el("label", { for: id }, label), el("input", { id, name: id, ...attrs }));
  const bio = el("textarea", { id: "bio", name: "bio", maxlength: "1000" });
  bio.value = me.bio ?? "";
  const msg = el("p", { hidden: true });

  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const v = (k) => (f.get(k) ?? "").toString().trim() || null;
    const name = (v("name") ?? "").replace(/\s+/g, " ");
    const whatsapp = (v("whatsapp") ?? "").replace(/\D/g, "") || null;
    const birth = v("birth_date");
    if (name.length < 2) return feedback(msg, "Informe seu nome.");
    if (whatsapp && (whatsapp.length < 10 || whatsapp.length > 13)) return feedback(msg, "WhatsApp com DDD, por exemplo (11) 98765-4321.");
    if (birth && (birth < "1900-01-01" || birth > new Date().toISOString().slice(0, 10))) return feedback(msg, "Data de nascimento inválida.");
    const row = {
      name, nickname: v("nickname"), whatsapp, birth_date: birth, city: v("city"), state: v("state"),
      country: v("country") ?? "Brasil", instagram: v("instagram")?.replace(/^@/, "") ?? null,
      discord: v("discord"), bio: v("bio"), nucleus: v("nucleus"),
      reviewer_volunteer: f.get("reviewer_volunteer") === "on",
      horario_fixo: v("horario_fixo") ?? "21:00",
    };
    const { error } = await sb.from("profiles").update(row).eq("id", uid);
    if (error) return feedback(msg, authMessage(error));
    Object.assign(me, row);
    feedback(msg, "Dados salvos.", true);
  } },
  field("name", "Nome completo", { type: "text", autocomplete: "name", maxlength: "120", value: me.name ?? "" }),
  field("nickname", "Como prefere ser chamado(a)", { type: "text", maxlength: "60", value: me.nickname ?? "" }),
  praticaLiberada(me) && el("div", {}, el("label", { for: "horario_fixo" }, "Horário fixo diário (Brasília)"),
    el("input", { id: "horario_fixo", name: "horario_fixo", type: "time", step: "300", value: (me.horario_fixo ?? "21:00").slice(0, 5) }),
    el("p", { class: "ajuda" }, "A sua hora de voltar todo dia. Perto dela, o portal mostra “Acender a vela”.")),
  field("email", "E-mail da conta", { type: "email", value: me.email ?? "", disabled: true }),
  field("whatsapp", "WhatsApp com DDD", { type: "tel", inputmode: "tel", autocomplete: "tel-national", value: me.whatsapp ?? "" }),
  field("birth_date", "Data de nascimento", { type: "date", value: me.birth_date ?? "" }),
  field("city", "Cidade", { type: "text", autocomplete: "address-level2", maxlength: "80", value: me.city ?? "" }),
  field("state", "Estado", { type: "text", autocomplete: "address-level1", maxlength: "40", value: me.state ?? "" }),
  field("country", "País", { type: "text", autocomplete: "country-name", maxlength: "60", value: me.country ?? "Brasil" }),
  field("instagram", "Instagram", { type: "text", maxlength: "60", placeholder: "@", value: me.instagram ?? "" }),
  field("discord", "Discord", { type: "text", maxlength: "60", value: me.discord ?? "" }),
  field("nucleus", "Núcleo local (cidade ou grupo presencial)", { type: "text", maxlength: "80", value: me.nucleus ?? "" }),
  el("div", { class: "toda" }, el("label", { for: "bio" }, "Sobre você (interesses, caminho, o que busca na Ágora)"), bio),
  me.grade_level >= 2 && el("label", { class: "check toda" },
    el("input", { type: "checkbox", name: "reviewer_volunteer", checked: me.reviewer_volunteer }),
    "Aceito ser sorteado(a) para ler provas de graus abaixo do meu (a leitura é anônima)."),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn", type: "submit" }, "Salvar dados")));

  return section("dados", "Dados pessoais",
    el("p", { class: "ajuda" }, "Usados só pela Ágora para organizar os encontros e falar com você. O e-mail da conta não muda por aqui; para trocar, fale com o staff."),
    form);
}

// ---------- Assinatura ----------

export function renderSubscription() {
  const s = me.subscription;
  if (!s && me.is_staff) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa" }, "Você faz parte da equipe: tem acesso de assinante e vê o conteúdo de todos os graus, sem precisar assinar."));
  }
  if (!s) {
    return section("assinatura", "Assinatura",
      el("p", { class: "secundario prosa intro-secao" }, "Você ainda não assina. A assinatura dá acesso ao percurso completo, às aulas e aos PDFs das leituras."),
      el("a", { class: "btn btn-pequeno", href: assinarHref(me) }, "Assinar"));
  }
  return section("assinatura", "Assinatura",
    el("dl", { class: "fatos intro-secao" },
      fact("Situação", SUB_STATUS[s.status] ?? s.status),
      fact("Plano", NOME_PLANO[s.plan] ?? s.plan),
      fact("Pagamento", { cartao: "Cartão", bolsa: "Bolsa", presente: "Presente", pix: "Pix" }[s.payment_method] ?? "Pix"),
      fact("Pago até", s.paid_until ? formatDate(s.paid_until) : "—")),
    s.status !== "ativo" && s.status !== "pausado" && el("a", { class: "btn btn-pequeno", href: assinarHref(me) }, "Voltar a assinar"),
    renderPausa(s),
    renderCancelar(s),
    el("p", { class: "ajuda nota-fim" }, "Para pedir bolsa, fale com a equipe. Cancelar não apaga o seu progresso na escada."));
}

const NOME_PLANO = {
  mensal: "Mensal", anual: "Anual", anual_livro: "Anual com o livro impresso", apoiador: "Mecenas",
  circulo: "Círculo", circulo_anual: "Círculo anual", vip: "Tutoria Individual VIP",
};

// ---------- Trocar de plano e cancelar ----------
// Trocar: assinar.html?trocar=1 (o plano novo começa no fim do período pago). Cancelar: a Edge
// Function pausar (ação "cancelar") tira a assinatura do Asaas; o acesso fica até o fim do período pago.
function renderCancelar(s) {
  const caixa = el("div", { class: "acoes-assinatura" });
  if (s.status !== "ativo" && s.status !== "pausado") return caixa;
  if (!["pix", "cartao"].includes(s.payment_method)) return caixa;
  const aviso = el("p", { class: "ajuda" });
  const trocar = el("a", { class: "btn btn-linha btn-pequeno", href: "assinar.html?trocar=1" }, "Trocar de plano");
  const cancelar = el("button", { type: "button", class: "btn btn-linha btn-pequeno" }, "Cancelar assinatura");
  cancelar.addEventListener("click", () => {
    const dlg = el("dialog", { class: "dialogo" },
      el("h2", {}, "Cancelar a assinatura?"),
      el("p", {}, s.status === "pausado"
        ? "A assinatura está em pausa: o cancelamento vale agora, e nada mais é cobrado."
        : `Nada mais será cobrado. O acesso de assinante continua até ${s.paid_until ? formatDate(s.paid_until) : "o fim do período pago"}. Sua conta, o diário e o progresso na escada ficam.`),
      el("p", { class: "ajuda" }, "Até 7 dias depois do pagamento, você pode pedir o reembolso integral à equipe."),
      el("div", { class: "acoes" },
        el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Voltar"),
        el("button", { type: "button", class: "btn", onclick: async (ev) => {
          ev.target.disabled = true;
          try {
            const r = await chamarPausa("cancelar");
            dlg.close();
            cancelar.remove();
            trocar.remove();
            aviso.textContent = r?.ate ? `Assinatura cancelada. O acesso continua até ${formatDate(r.ate)}.` : "Assinatura cancelada.";
            toast("Assinatura cancelada.");
          } catch (err) {
            ev.target.disabled = false;
            toast(err.message, "erro");
          }
        } }, "Cancelar a assinatura")));
    document.body.append(dlg);
    dlg.addEventListener("close", () => dlg.remove());
    dlg.showModal();
  });
  caixa.append(el("p", {}, el("a", { href: "beneficios.html" }, "Ver o que o seu plano inclui")), trocar, " ", cancelar, aviso);
  if (!MOCK) {
    sb.rpc("meu_nivel").then(({ data }) => {
      if (data?.cancelamento_pedido_em) {
        cancelar.remove();
        trocar.remove();
        aviso.textContent = `Cancelamento pedido. O acesso continua até ${data.paid_until ? formatDate(data.paid_until) : "o fim do período pago"}; para voltar, assine de novo depois dessa data.`;
      }
    }, () => {});
  }
  return caixa;
}

// ---------- Pausa da assinatura ----------
// Em vez de cancelar, a pessoa pode pausar a assinatura mensal por um ou dois meses, uma vez a cada
// doze meses. A Edge Function "pausar" adia a cobrança no Asaas e grava a pausa; o tempo pausado não
// conta para o grau. As regras ficam no banco (registrar_pausa); aqui só se mostra e se pede.
async function chamarPausa(acao, meses) {
  if (MOCK) {
    await new Promise((r) => setTimeout(r, 400));
    const s = me.subscription;
    const soma = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10); };
    if (acao === "retomar") { Object.assign(s, { pausa_ate: null, pausa_inicio: null, status: "ativo" }); return { ok: true, volta: todayBR() }; }
    if (acao === "cancelar") return { ok: true, ate: s.paid_until };
    const inicio = s.paid_until && s.paid_until > todayBR() ? s.paid_until : todayBR();
    if (acao === "pausar") Object.assign(s, { pausa_inicio: inicio, pausa_ate: soma(inicio, meses), ultima_pausa: new Date().toISOString() });
    return { ok: true, inicio, ate: soma(inicio, meses) };
  }
  const { data: { session } } = await sb.auth.getSession();
  const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/pausar`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
    body: JSON.stringify({ acao, meses }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok && !(acao === "consultar" && "ok" in data)) throw new Error(data.error || "Não foi possível mudar a assinatura agora.");
  return data;
}

function renderPausa(s) {
  const area = el("div", { class: "pausa", "aria-live": "polite" });
  const recarregar = async () => { await refresh(); document.querySelector("#assinatura")?.scrollIntoView(); };
  const retomar = (rotulo) => el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
    e.currentTarget.disabled = true;
    try { await chamarPausa("retomar"); toast("Pausa encerrada. A assinatura volta a valer."); await recarregar(); }
    catch (err) { e.currentTarget.disabled = false; toast(err.message, "erro"); }
  } }, rotulo);

  if (s.status === "pausado" && s.pausa_ate) {
    area.append(el("p", { class: "secundario" }, `Assinatura em pausa até ${formatDate(s.pausa_ate)}. Nesse dia a cobrança volta e o acesso também.`),
      retomar("Voltar agora"));
    return area;
  }
  if (s.status === "ativo" && s.pausa_ate) {
    area.append(el("p", { class: "secundario" }, `Pausa marcada: de ${formatDate(s.pausa_inicio)} a ${formatDate(s.pausa_ate)}. Até lá, tudo segue aberto.`),
      retomar("Desmarcar a pausa"));
    return area;
  }
  const podeTentar = s.status === "ativo" && ["mensal", "apoiador"].includes(s.plan) && s.payment_method !== "bolsa" && !s.pix_automatico;
  if (!podeTentar) return null;
  const meses = el("select", { id: "pausa-meses" }, el("option", { value: "1" }, "1 mês"), el("option", { value: "2" }, "2 meses"));
  const previa = el("p", { class: "ajuda" });
  const confirmar = el("button", { type: "button", class: "btn btn-pequeno", hidden: true, onclick: async () => {
    confirmar.disabled = true;
    try {
      const r = await chamarPausa("pausar", Number(meses.value));
      toast(`Pausa marcada até ${formatDate(r.ate)}.`);
      await recarregar();
    } catch (err) { confirmar.disabled = false; toast(err.message, "erro"); }
  } }, "Confirmar a pausa");
  const ver = el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
    ver.disabled = true;
    try {
      const r = await chamarPausa("consultar", Number(meses.value));
      previa.textContent = r.ok
        ? `A pausa começaria em ${formatDate(r.inicio)}, quando acaba o que já está pago, e iria até ${formatDate(r.ate)}. Nesse período não há cobrança, o conteúdo de assinante fica fechado e o tempo não conta para o grau. O diário e o progresso ficam guardados.`
        : r.reason ?? "A pausa não está disponível para esta assinatura.";
      confirmar.hidden = !r.ok;
    } catch (err) { toast(err.message, "erro"); }
    ver.disabled = false;
  } }, "Ver como fica");
  meses.addEventListener("change", () => { confirmar.hidden = true; previa.textContent = ""; });
  area.append(el("details", { class: "pausa-detalhes" },
    el("summary", {}, "Precisa de um tempo? Pause em vez de cancelar"),
    el("p", { class: "secundario" }, "Uma vez a cada doze meses, a assinatura mensal pode parar por um ou dois meses, sem cobrança. Depois volta sozinha."),
    el("div", { class: "linha-campos" }, el("div", {}, el("label", { for: "pausa-meses" }, "Por quanto tempo"), meses)),
    el("div", { class: "item-acoes" }, ver, confirmar), previa));
  return area;
}

// ---------- Histórico ----------

/** Linha do tempo vertical, do mais recente ao mais antigo, com o selo de cada passo. */
export function renderHistory() {
  const items = [
    { at: me.created_at, nivel: 0, text: "Entrada na Ágora", det: "Grau 0 · Ágora aberta" },
    ...me.history.map((h) => ({ at: h.at, nivel: h.to, text: `${h.to > (h.from ?? -1) ? "Subiu para o" : "Passou para o"} ${fullGrade(h.to)}`, det: GRAUS[h.to]?.planeta })),
  ].sort((a, b) => new Date(b.at) - new Date(a.at));
  const proximo = reqs?.next;
  return section("historico", "Histórico",
    el("ol", { class: "linha-tempo" },
      proximo && el("li", { class: "linha-futuro" },
        selo(proximo.level, 44),
        el("div", {}, el("p", { class: "linha-texto" }, `Próximo: ${fullGrade(proximo.level)}`),
          el("p", { class: "ajuda" }, reqs.next_date ? `selo em ${formatDate(reqs.next_date)}` : "data do selo a definir"))),
      items.map((i) => el("li", {},
        selo(i.nivel, 44),
        el("div", {}, el("p", { class: "linha-texto" }, i.text), el("p", { class: "ajuda" },
          el("time", { datetime: i.at }, formatDate(i.at)), i.det ? ` · ${i.det}` : "",
          i.nivel >= 1 && i.nivel <= me.grade_level && [" · ", el("a", { class: "link link-ouro", href: `diploma.html?grau=${i.nivel}` }, "diploma")]))))));
}

// ---------- Meus dados (LGPD) ----------

export function renderMyData() {
  const baixar = async (e) => {
    const botao = e.currentTarget;
    botao.disabled = true;
    try {
      const [notas, pres, enc, assid, ofi, flo, ses, ins, apar, selo, sortes, praticas, livro, circ, assin, social, compras, salvos, banca] = await Promise.all([
        sb.from("reading_notes").select("reading_id, body, updated_at"),
        sb.from("presencas").select("date, at, no_horario").order("date"),
        sb.from("meeting_presence").select("event_date, kind, created_at").order("event_date"),
        sb.rpc("my_assiduidade"),
        sb.from("daily_offices").select("*").order("date"),
        sb.from("florilegio").select("*").order("reading_date"),
        sb.from("practice_sessions").select("*").order("date"),
        sb.from("badges").select("*").order("earned_at"),
        sb.rpc("push_meus_aparelhos"),
        sb.rpc("minhas_respostas_selo"),
        sb.from("sortes").select("*").order("created_at"),
        sb.from("praticas_agendadas").select("*").order("quando"),
        sb.rpc("meu_livro_impresso"),
        sb.rpc("circulos_lista"),
        sb.rpc("meus_dados_assinatura"),
        sb.rpc("meus_dados_sociais"),
        sb.rpc("meus_pedidos"),
        sb.rpc("mercado_meus_salvos"),
        sb.rpc("minha_banca"),
      ]);
      const dados = {
        exportado_em: new Date().toISOString(),
        perfil: Object.fromEntries(Object.entries(me).filter(([k]) => !["history", "subscription"].includes(k))),
        assinatura: me.subscription ?? null,
        historico_de_graus: me.history,
        monografias: monos.map(({ id, grade_level, title, body, status, feedback, submitted_at, created_at, updated_at }) =>
          ({ id, grade_level, title, body, status, feedback, submitted_at, created_at, updated_at })),
        diario: journal,
        analises_por_ia: analyses,
        anotacoes_nas_leituras: notas.data ?? [],
        presencas_diarias: pres.data ?? [],
        presencas_em_encontros: enc.data ?? [],
        assiduidade: assid.data ?? null,
        oficios_diarios: ofi.data ?? [],
        florilegio: flo.data ?? [],
        sessoes_de_pratica: ses.data ?? [],
        insignias: ins.data ?? [],
        convites: invites,
        aparelhos_com_notificacao: apar.data ?? [],
        notas_da_noite_do_selo: selo.data ?? [],
        sortes: sortes.data ?? [],
        praticas_marcadas: praticas.data ?? [],
        pedidos_do_livro_impresso: livro.data?.pedidos ?? [],
        circulos_de_leitura: (circ.data?.itens ?? []).filter((c) => c.dentro)
          .map(({ nome, leitura, proximo_em }) => ({ nome, leitura, proximo_em })),
        endereco_de_entrega: assin.data?.endereco_de_entrega ?? null,
        pausas_da_assinatura: assin.data?.pausas ?? [],
        ...(social.data ?? {}),
        // No Mercado, os pedidos recebidos pela banca têm dados de outras pessoas e ficam fora da cópia.
        mercado: {
          compras: compras.data ?? [],
          anuncios_salvos: (salvos.data ?? []).map(({ slug, titulo }) => ({ slug, titulo })),
          banca: banca.data ? { pagina: banca.data.banca, cadastro: banca.data.dados, anuncios: banca.data.anuncios, horarios: banca.data.horarios, extrato: banca.data.extrato, repasses: banca.data.repasses } : null,
        },
      };
      const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
      const a = el("a", { href: url, download: `meus-dados-agora-${new Date().toISOString().slice(0, 10)}.json`, hidden: true });
      document.body.append(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
      toast("Arquivo com os seus dados baixado.");
    } catch (err) {
      toast(authMessage(err), "erro");
    } finally {
      botao.disabled = false;
    }
  };

  const consent = el("label", { class: "check" },
    el("input", { type: "checkbox", checked: Boolean(me.ai_consent_at), onchange: async (e) => {
      const alvo = e.currentTarget;
      const { data, error } = await sb.rpc("set_ai_consent", { p_on: alvo.checked });
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me.ai_consent_at = data;
      toast(alvo.checked ? "Consentimento para a análise por IA registrado." : "Consentimento retirado. Nada mais é enviado para a IA.");
    } }),
    "Aceito que registros que eu escolher sejam lidos pela IA (só o texto, o grau e o subgrau; nunca nome ou contato).");

  const caixaLembrete = el("input", { type: "checkbox", checked: Boolean(me.lembrete_oficio), onchange: async (e) => {
    const alvo = e.currentTarget;
    const { error } = await sb.from("profiles").update({ lembrete_oficio: alvo.checked }).eq("id", uid);
    if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
    me.lembrete_oficio = alvo.checked;
    toast(alvo.checked ? "Lembrete ligado: no seu horário fixo, só nos dias em que o ofício não estiver feito." : "Lembrete desligado.");
  } });
  const lembrete = el("label", { class: "check" }, caixaLembrete,
    `Lembrete do ofício no meu horário fixo (${(me.horario_fixo ?? "21:00").slice(0, 5)}), só se o dia ainda não estiver completo.`);

  // Por onde o lembrete chega: notificação neste aparelho (quando o navegador permite) ou e-mail.
  const canal = el("div", { class: "lembrete-canal" });
  const desenharCanal = (inscrito) => {
    if (inscrito) {
      return canal.replaceChildren(
        el("p", { class: "ajuda" }, "Chega como notificação neste aparelho, e não por e-mail."),
        el("button", { type: "button", class: "link", onclick: async (e) => {
          e.currentTarget.disabled = true;
          try {
            await desligarPush();
            toast("Notificação desligada neste aparelho. O lembrete volta a chegar por e-mail.");
            desenharCanal(false);
          } catch (err) {
            toast(authMessage(err), "erro");
            desenharCanal(true);
          }
        } }, "Voltar para o e-mail"));
    }
    const semInicio = !pushDisponivel() && precisaTelaInicio();
    const nota = pushBloqueado()
      ? "Chega por e-mail. As notificações estão bloqueadas para a Ágora neste navegador; para usar, libere nas configurações do site."
      : semInicio
        ? "Chega por e-mail. No iPhone, a notificação só funciona com o app instalado: instale, abra a Ágora pelo ícone novo e volte aqui."
        : "Chega por e-mail.";
    canal.replaceChildren(...[el("p", { class: "ajuda" }, nota),
      semInicio && botaoInstalar(),
      pushDisponivel() && !pushBloqueado() && el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async (e) => {
        e.currentTarget.disabled = true;
        try {
          await ligarPush();
          if (!me.lembrete_oficio) {
            const { error } = await sb.from("profiles").update({ lembrete_oficio: true }).eq("id", uid);
            if (!error) { me.lembrete_oficio = true; caixaLembrete.checked = true; }
          }
          toast("Pronto: o lembrete chega como notificação neste aparelho, no seu horário fixo.");
          desenharCanal(true);
        } catch (err) {
          toast(authMessage(err), "erro");
          desenharCanal(false);
        }
      } }, "Receber como notificação neste aparelho")].filter(Boolean));
  };
  desenharCanal(false);
  sincronizarPush().then((insc) => { if (insc) desenharCanal(true); });

  const emailsEscola = el("label", { class: "check" },
    el("input", { type: "checkbox", checked: me.emails_escola !== false, onchange: async (e) => {
      const alvo = e.currentTarget;
      const { error } = await sb.from("profiles").update({ emails_escola: alvo.checked }).eq("id", uid);
      if (error) { alvo.checked = !alvo.checked; return toast(authMessage(error), "erro"); }
      me.emails_escola = alvo.checked;
      toast(alvo.checked ? "Você vai receber as boas-vindas e os convites para voltar ao ofício." : "Pronto: só chegam os e-mails da sua assinatura e os lembretes que você ligar.");
    } }),
    "Receber os e-mails de boas-vindas e um convite quando o ofício ficar parado (avisos de pagamento chegam sempre).");

  return section("meus-dados", "Meus dados",
    el("p", { class: "secundario prosa intro-secao" }, "Baixe uma cópia do que a Ágora guarda sobre você: perfil, assinatura, histórico de graus, monografias, diário, leituras da IA, anotações nas leituras, presenças, ofícios diários, Florilégio, sessões de prática, insígnias, os aparelhos com notificação ligada e a sua pontuação de assiduidade com a decomposição, num arquivo JSON."),
    el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: baixar }, icon("arquivo", "16"), "Baixar meus dados"),
    praticaLiberada(me) && el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "Lembrete do ofício diário"), lembrete, canal),
    el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "E-mails da escola"), emailsEscola),
    el("div", { class: "consentimento" }, el("p", { class: "rotulo" }, "Análise por IA"), consent,
      el("p", { class: "ajuda" }, me.ai_consent_at ? `Consentimento dado em ${formatDate(me.ai_consent_at)}.` : "Sem consentimento, a IA nunca lê nada seu.")),
    el("div", { class: "excluir-conta" },
      el("p", { class: "rotulo" }, "Excluir a conta"),
      el("p", { class: "secundario" }, "Apaga a conta e tudo o que está ligado a ela: perfil, diário, leituras da IA, anotações, monografias, presenças e vínculos. Não dá para desfazer."),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno apagar", onclick: excluirConta }, "Excluir minha conta")),
    el("p", { class: "ajuda" }, "Leia a ", el("a", { href: "privacidade.html" }, "política de privacidade"), " e os ", el("a", { href: "termos.html" }, "termos de uso"), "."));
}

function excluirConta() {
  const campo = el("input", { id: "confirma-excluir", type: "text", autocomplete: "off", autocapitalize: "characters" });
  const msg = el("p", { class: "erro", role: "alert", hidden: true });
  const dlg = el("dialog", { "aria-labelledby": "t-excluir" },
    el("form", { method: "dialog", class: "dialogo", onsubmit: async (e) => {
      e.preventDefault();
      msg.hidden = true;
      if (campo.value.trim().toUpperCase() !== "EXCLUIR") { msg.textContent = "Digite EXCLUIR para confirmar."; msg.hidden = false; return; }
      // Arquivos do Storage (foto e anexos das monografias) saem antes da conta.
      const arquivos = monos.map((m) => m.file_path).filter(Boolean);
      if (me.avatar_path) await sb.storage.from("avatars").remove([me.avatar_path]).catch(() => {});
      if (arquivos.length) await sb.storage.from("monografias").remove(arquivos).catch(() => {});
      try {
        const { data: fotos } = await sb.storage.from("mural").list(uid, { limit: 1000 });
        if (fotos?.length) await sb.storage.from("mural").remove(fotos.map((f) => `${uid}/${f.name}`));
      } catch { /* sem fotos no mural */ }
      const { error } = await sb.rpc("delete_my_account", { p_confirm: campo.value });
      if (error) { msg.textContent = authMessage(error); msg.hidden = false; return; }
      dlg.close();
      await sb.auth.signOut({ scope: "local" }).catch(() => {});
      location.replace("index.html");
    } },
    el("h2", { id: "t-excluir" }, "Excluir a conta"),
    el("p", {}, "Tudo será apagado de vez: perfil, diário, leituras da IA, anotações, monografias, presenças e vínculos. Se tiver assinatura paga ativa, peça antes o cancelamento à equipe."),
    el("p", { class: "secundario" }, "Se quiser guardar uma cópia, use “Baixar meus dados” antes."),
    el("label", { for: "confirma-excluir" }, "Digite EXCLUIR para confirmar"), campo, msg,
    el("div", { class: "dialogo-acoes" },
      el("button", { type: "button", class: "btn btn-linha", onclick: () => dlg.close() }, "Cancelar"),
      el("button", { type: "submit", class: "btn apagar-btn" }, "Excluir de vez"))));
  dlg.addEventListener("close", () => dlg.remove());
  document.body.append(dlg);
  dlg.showModal();
  campo.focus();
}

// ---------- Segurança ----------

export function renderSecurity() {
  const msg = el("p", { hidden: true });
  // Conta criada pela equipe com senha provisória: o aviso some quando a senha é trocada.
  const aviso = session.user.user_metadata?.trocar_senha
    ? el("p", { class: "boas-vindas aviso-senha", role: "status" }, "Você ainda está com a senha provisória que a equipe criou. Escolha uma senha só sua.")
    : null;
  const form = el("form", { class: "form-grade duas", novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const a = f.get("nova"), b = f.get("confirma");
    if (String(a).length < 8) return feedback(msg, "A senha precisa ter pelo menos 8 caracteres.");
    if (a !== b) return feedback(msg, "As duas senhas não são iguais.");
    const { error } = await sb.auth.updateUser({ password: String(a), data: { trocar_senha: false, primeiro_acesso: false, criar_senha: false } });
    if (error) return feedback(msg, authMessage(error));
    form.reset();
    aviso?.remove();
    feedback(msg, "Senha trocada.", true);
  } },
  el("div", {}, el("label", { for: "nova" }, "Senha nova"), el("input", { id: "nova", name: "nova", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", {}, el("label", { for: "confirma" }, "Repita a senha nova"), el("input", { id: "confirma", name: "confirma", type: "password", autocomplete: "new-password", minlength: "8" })),
  el("div", { class: "acoes-form toda" }, msg, el("button", { class: "btn btn-linha", type: "submit" }, "Trocar senha")));

  return section("seguranca", "Segurança",
    aviso, form,
    el("div", { class: "acoes-form acoes-inicio" },
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: () => sb.auth.signOut({ scope: "global" }) }, "Sair de todos os aparelhos")),
    el("p", { class: "ajuda nota-fim" }, "Seus dados e a exclusão da conta ficam em “Meus dados”, logo abaixo."));
}
