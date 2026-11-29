// Modo de exemplo do Ofício diário (?mock=1): 20 dias de ofício com 3 faltas e 1 dia recuperado,
// etapa 3 aberta, Florilégio com 3 cartões selados e a insígnia Semana planetária.
// ?vigilia=1 abre a Vigília (para ver o botão "Recuperar"); ?praticou=1 deixa a prática de hoje feita. As leituras são as da 1ª lunação,
// redistribuídas pelos dias da lunação de exemplo conforme o planeta de cada dia.
import { ETAPAS, LEITURAS } from "./oficio/dados.js";

const ORDEM = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"];
const MANSOES = ["Alnath", "Allothaim", "Athoray", "Aldebaram", "Alchataya", "Alhanna", "Aldimiach", "Alnaza", "Archaam", "Algelioche",
  "Azobra", "Alzarpha", "Alhaire", "Achureth", "Agrapha", "Azubene", "Alchil", "Alchas", "Allatha", "Abnahaya", "Abeda", "Sadahacha",
  "Sadabath", "Sadalbalam", "Sadalabra", "Alpharg", "Alcharya", "Albotham"];
const somaDias = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const planetaDe = (iso) => ORDEM[new Date(`${iso}T12:00:00Z`).getUTCDay()];
const difDias = (a, b) => Math.round((new Date(`${a}T12:00:00Z`) - new Date(`${b}T12:00:00Z`)) / 86400000);

export function instalarOficio({ RPC, TABLES, state, hojeISO, q }) {
  const hoje = hojeISO();
  const lua = somaDias(hoje, -20);                 // hoje é a mansão 20
  const FALTAS = [4, 9, 12], RECUPERADO = 6;
  const porPlaneta = Object.fromEntries(ORDEM.map((p) => [p, LEITURAS.filter((l) => l.planet === p)]));

  // Leituras da lunação de exemplo (e o rito da lua cheia, vazio).
  const readings = [{ date: lua, kind: "rito", planet: planetaDe(lua), title: "Porta de Prata", context: null, body: null, source: null }];
  for (let n = 1; n <= 28; n++) {
    const d = somaDias(lua, n);
    const base = porPlaneta[planetaDe(d)][Math.floor((n - 1) / 7) % 4];
    readings.push({ ...base, date: d, planet: planetaDe(d) });
  }
  readings.push({ date: somaDias(lua, 29), kind: "rito", planet: planetaDe(somaDias(lua, 29)), title: "Porta de Prata", context: null, body: null, source: null });

  const stages = ETAPAS.map((e, i) => ({ id: `et-${i + 1}`, grade_level: 1, min_sessions: 7, ...e }));
  const offices = [], florilegio = [], sessions = [];
  for (let n = 1; n <= 19; n++) {
    const d = somaDias(lua, n);
    if (FALTAS.includes(n)) continue;
    const rec = n === RECUPERADO;
    offices.push({ profile_id: state.profile.id, date: d, reading_done: true, practice_done: !rec, journal_done: !rec,
      completed_at: `${rec ? somaDias(hoje, -2) : d}T${n % 5 === 3 ? "13:10" : "00:05"}:00.000Z`, on_time: !rec && n % 5 !== 3, recovered: rec });
    florilegio.push({ profile_id: state.profile.id, reading_date: d, kind: "dia", saved_at: `${d}T00:05:00.000Z`, recovered: rec });
    if (!rec) sessions.push({ id: `ps-${n}`, profile_id: state.profile.id, stage_id: stages[Math.min(2, Math.floor(sessions.length / 7))].id, date: d, minutes_done: 7 });
  }
  const badges = [
    { profile_id: state.profile.id, code: "etapa_1", grade_level: 1, ref: null, earned_at: `${somaDias(lua, 8)}T00:10:00.000Z` },
    { profile_id: state.profile.id, code: "etapa_2", grade_level: 1, ref: null, earned_at: `${somaDias(lua, 16)}T00:10:00.000Z` },
    { profile_id: state.profile.id, code: "semana_planetaria", grade_level: 1, ref: null, earned_at: `${somaDias(lua, 19)}T00:10:00.000Z` },
  ];
  // ?praticou=1: a prática de hoje já foi feita (para ver o dia se completar no portal).
  if (q.has("praticou")) {
    offices.push({ profile_id: state.profile.id, date: hoje, reading_done: false, practice_done: true, journal_done: false, completed_at: null, on_time: false, recovered: false });
    sessions.push({ id: "ps-hoje", profile_id: state.profile.id, stage_id: "et-3", date: hoje, minutes_done: 10 });
  }
  const vigilia = q.has("vigilia");
  const selo = vigilia ? somaDias(hoje, 5) : somaDias(hoje, 96);

  const etapa = () => {
    const total = new Set(sessions.map((s) => s.date)).size;
    const teto = (state.profile.subgrade ?? 1) * 2;
    let resto = total, atual = stages[0];
    for (const st of stages) {
      atual = st;
      if (st.position >= teto || resto < st.min_sessions || st === stages.at(-1)) break;
      resto -= st.min_sessions;
    }
    return { ...atual, sessions: resto, total, cap: teto, locked_next: atual.position >= teto && resto >= atual.min_sessions };
  };
  const mansao = (d) => { const n = difDias(d, lua); return n >= 1 && n <= 28 ? n : null; };
  const vigil = () => ({ aberta: vigilia, selo, inicio: somaDias(selo, -7) });
  const leituraDe = (d, kind = "dia") => readings.find((r) => r.date === d && r.kind === kind);
  const doHoje = () => offices.find((o) => o.date === hoje);
  const recuperouHoje = () => florilegio.some((f) => f.recovered && f.saved_at.slice(0, 10) === hoje && f.reading_date !== somaDias(lua, RECUPERADO));

  const hojeOficio = () => {
    const o = doHoje() ?? {};
    const r = leituraDe(hoje);
    const rito = leituraDe(hoje, "rito");
    const n = mansao(hoje);
    return {
      date: hoje, planet: planetaDe(hoje), mansion: n, mansion_name: n ? MANSOES[n - 1] : null,
      reading: r ? { title: r.title, context: r.context, body: r.body, source: r.source, planet: r.planet } : null,
      rite: rito ? { kind: "rito", title: rito.title, body: rito.body } : null,
      reading_done: Boolean(o.reading_done) || !r, practice_done: Boolean(o.practice_done), journal_done: Boolean(o.journal_done),
      completed_at: o.completed_at ?? null, on_time: Boolean(o.on_time), stage: etapa(),
      horario_fixo: (state.profile.horario_fixo ?? "21:00").slice(0, 5), vigil: vigil(),
    };
  };

  Object.assign(RPC, {
    today_office: () => (state.profile.grade_level >= 1 ? hojeOficio() : null),
    current_stage: () => (state.profile.grade_level >= 1 ? etapa() : null),
    vigil_open: vigil,
    complete_task: ({ p_kind, p_minutes, p_note }) => {
      let o = doHoje();
      if (!o) { o = { profile_id: state.profile.id, date: hoje, reading_done: false, practice_done: false, journal_done: false, completed_at: null, on_time: false, recovered: false }; offices.push(o); }
      if (p_kind === "leitura") {
        if (leituraDe(hoje) && !florilegio.some((f) => f.reading_date === hoje)) florilegio.push({ profile_id: state.profile.id, reading_date: hoje, kind: "dia", saved_at: new Date().toISOString(), recovered: false });
        o.reading_done = true;
      } else if (p_kind === "pratica") {
        if (!o.practice_done) sessions.push({ id: `ps-${Date.now()}`, profile_id: state.profile.id, stage_id: etapa().id, date: hoje, minutes_done: p_minutes ?? etapa().duration_min });
        o.practice_done = true;
      } else if (p_kind === "diario") {
        if (!(p_note ?? "").trim()) throw new Error("Escreva uma linha em resposta à pergunta do dia.");
        state.journal.unshift({ id: `j-${Date.now()}`, kind: "grau", date: hoje, grade_level: 1, title: etapa().question, body: p_note.trim(), tags: [], created_at: new Date().toISOString() });
        o.journal_done = true;
      }
      let novas = [], fechou = false;
      if (!o.completed_at && (o.reading_done || !leituraDe(hoje)) && o.practice_done && o.journal_done) {
        const [h, m] = (state.profile.horario_fixo ?? "21:00").split(":").map(Number);
        const agora = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date()).split(":").map(Number);
        const dif = Math.abs(agora[0] * 60 + agora[1] - (h * 60 + m));
        Object.assign(o, { completed_at: new Date().toISOString(), on_time: Math.min(dif, 1440 - dif) <= 60, reading_done: true });
        fechou = true;
        const st = etapa();
        for (let k = 1; k < st.position; k++) {
          if (!badges.some((b) => b.code === `etapa_${k}`)) { badges.push({ profile_id: state.profile.id, code: `etapa_${k}`, grade_level: 1, ref: null, earned_at: new Date().toISOString() }); novas.push(`etapa_${k}`); }
        }
      }
      return { ...hojeOficio(), just_completed: fechou, new_badges: novas };
    },
    award_badges: () => [],
    insignias_de: () => (state.profile.show_badges === false ? [] : badges.map(({ code, grade_level, ref, earned_at }) => ({ code, grade_level, ref, earned_at }))),
    my_sky: () => (state.profile.grade_level < 1 ? null : {
      lunation_start: lua, next_full: somaDias(lua, 29), today: mansao(hoje), crowns: badges.filter((b) => b.code === "coroa_lua").length,
      stages: stages.map(({ position, title, subgrade_position }) => ({ position, title, subgrade_position })),
      mansions: Array.from({ length: 28 }, (_, i) => {
        const n = i + 1, d = somaDias(lua, n);
        const o = offices.find((x) => x.date === d);
        return { n, name: MANSOES[i], date: d, planet: planetaDe(d),
          state: o?.completed_at ? (o.recovered ? "prata" : "ouro") : d > hoje ? "futuro" : "apagado" };
      }),
    }),
    my_florilegio: () => ({
      name: state.profile.name, vigil: vigil(), recovered_today: recuperouHoje(),
      open: florilegio.map((f) => ({ ...leituraDe(f.reading_date, f.kind), recovered: f.recovered, saved_at: f.saved_at })).filter((c) => c.title)
        .sort((a, b) => a.date.localeCompare(b.date)),
      sealed: readings.filter((r) => r.kind === "dia" && r.date < hoje && !florilegio.some((f) => f.reading_date === r.date))
        .map((r) => ({ date: r.date, planet: r.planet })),
    }),
    recover_day: ({ p_date }) => {
      if (!vigilia) throw new Error("Os dias selados só reabrem na Vigília, a semana antes de cada noite de selo.");
      if (recuperouHoje()) throw new Error("Você já recuperou um dia hoje. Amanhã a Vigília abre outro.");
      const r = leituraDe(p_date);
      florilegio.push({ profile_id: state.profile.id, reading_date: p_date, kind: "dia", saved_at: new Date().toISOString(), recovered: true });
      offices.push({ profile_id: state.profile.id, date: p_date, reading_done: true, practice_done: true, journal_done: true, completed_at: new Date().toISOString(), on_time: false, recovered: true });
      return { ...r, recovered: true };
    },
    staff_oficio_pendencias: () => ({
      sem_leitura: Array.from({ length: 31 }, (_, i) => somaDias(hoje, i)).filter((d) => !readings.some((r) => r.date === d)).map((d) => ({ date: d, planet: planetaDe(d) })),
      ritos_vazios: readings.filter((r) => r.kind === "rito" && !r.body && r.date >= hoje).map(({ date, title, kind }) => ({ date, title, kind })),
    }),
  });
  Object.assign(TABLES, {
    daily_readings: () => readings,
    practice_stages: () => stages,
    daily_offices: () => offices,
    florilegio: () => florilegio,
    practice_sessions: () => sessions,
    badges: () => badges,
  });
}
