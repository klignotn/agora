// Calendário público: descrição de cada encontro e busca das próximas datas (sem login).

/** Hora padrão dos encontros. */
export const HORA = "21h";

/** O que acontece em cada encontro, em uma frase. */
export function describeMeeting(name = "") {
  if (/porta de prata/i.test(name)) return "Lua cheia: acolhida de novos participantes e início do módulo do mês.";
  if (/selo|oitava/i.test(name)) return "Início de etapa: a turma conclui a etapa atual e começa a seguinte.";
  if (/roda/i.test(name)) return "Roda de conversa sobre as leituras do mês.";
  return "Encontro da escola.";
}

/** Próximos encontros da tabela pública "meetings" (data a partir de hoje, em Brasília). */
export async function fetchMeetings(limit = 4) {
  const cfg = window.AGORA_CONFIG ?? {};
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const url = `${cfg.supabaseUrl}/rest/v1/meetings?select=date,name&date=gte.${today}&order=date&limit=${limit}`;
  const res = await fetch(url, { headers: { apikey: cfg.supabaseAnonKey, Authorization: `Bearer ${cfg.supabaseAnonKey}` } });
  if (!res.ok) throw new Error(`Calendário indisponível (${res.status}).`);
  return res.json();
}

/** "2026-12-23" → { dia: "23", mes: "dez", semana: "quarta-feira", curta: "23/12" } */
export function dateParts(iso) {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00-03:00`);
  const f = (o) => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", ...o }).format(d);
  return {
    dia: f({ day: "2-digit" }),
    mes: f({ month: "short" }).replace(".", ""),
    ano: f({ year: "numeric" }),
    semana: f({ weekday: "long" }),
    curta: f({ day: "2-digit", month: "2-digit" }),
  };
}
