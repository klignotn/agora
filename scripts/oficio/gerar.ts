// Gera, a partir de leituras-lunacao-1.ts e praticas-grau1.ts:
//   supabase/migrations/20261201000000_leituras_lunacao_1.sql
//   supabase/migrations/20261201000100_praticas_grau1.sql
//   scripts/oficio/leituras-lunacao-1.csv   (modelo de importação do painel: date,planet,kind,title,context,body,source)
// Uso: deno run -A scripts/oficio/gerar.ts [texto-original.txt]
// Com o texto original, confere que cada parágrafo das leituras e das etapas aparece nele sem alteração.
import { LEITURAS, RITOS } from "./leituras-lunacao-1.ts";
import { ETAPAS, MOLDURA } from "./praticas-grau1.ts";

const raiz = new URL("../../", import.meta.url);
const PLANETAS = ["sol", "lua", "marte", "mercurio", "jupiter", "venus", "saturno"];
const q = (s: string | null | undefined) => (s == null ? "null" : `$t$${s}$t$`);

// ---------- conferências ----------
const erros: string[] = [];
for (const l of [...LEITURAS, ...RITOS]) {
  const dow = new Date(`${l.date}T12:00:00Z`).getUTCDay();
  if (PLANETAS[dow] !== l.planet) erros.push(`${l.date}: planeta ${l.planet}, mas o dia é de ${PLANETAS[dow]}`);
}
if (LEITURAS.length !== 28) erros.push(`esperadas 28 leituras, há ${LEITURAS.length}`);
for (const e of ETAPAS) {
  const soma = e.steps.reduce((s, p) => s + p.segundos, 0);
  if (soma !== e.duration_min * 60) erros.push(`etapa ${e.position}: passos somam ${soma}s, esperado ${e.duration_min * 60}s`);
}
if (Deno.args[0]) {
  const original = (await Deno.readTextFile(Deno.args[0])).replace(/\r/g, "");
  const confere = (onde: string, trecho: string) => {
    // Só a primeira letra pode mudar de caixa (um trecho do meio da frase que abre o passo).
    const ok = original.includes(trecho) || original.includes(trecho[0].toLowerCase() + trecho.slice(1));
    if (!ok) erros.push(`${onde}: não encontrado no original: ${trecho.slice(0, 80)}…`);
  };
  for (const l of LEITURAS) {
    confere(`${l.date} título`, l.title);
    confere(`${l.date} contexto`, l.context);
    l.body.split("\n\n").forEach((par, i) => confere(`${l.date} §${i + 1}`, par));
    confere(`${l.date} fonte`, l.source);
  }
  for (const e of ETAPAS) {
    confere(`etapa ${e.position} texto-base`, e.text_base);
    confere(`etapa ${e.position} pergunta`, e.question);
    for (const p of e.steps) for (const frase of p.texto.split(/(?<=[.?!"]) (?=[A-Z"])/)) confere(`etapa ${e.position} ${p.titulo}`, frase.trim());
  }
  for (const [k, v] of Object.entries(MOLDURA)) confere(`moldura ${k}`, v);
}
if (erros.length) {
  console.error(erros.join("\n"));
  Deno.exit(1);
}

// ---------- leituras ----------
const cabecalho = `-- Leituras do dia da 1ª lunação (24/12/2026 a 20/01/2027), do documento "Ofício diário da Ágora".
-- Gerado por scripts/oficio/gerar.ts a partir de scripts/oficio/leituras-lunacao-1.ts. Não alterar os textos.
-- 23/12/2026, 21/01/2027 e 22/01/2027 são dias de rito (kind 'rito'): ficam vazios, e o painel avisa.
-- Nenhuma leitura foi inventada para outras datas.
begin;

insert into daily_readings (date, kind, planet, title, context, body, source, updated_by) values
`;
const linhas = [
  ...RITOS.map((r) => `  ('${r.date}', 'rito', '${r.planet}', ${q(r.title)}, null, null, null, null)`),
  ...LEITURAS.map((l) => `  ('${l.date}', '${l.kind}', '${l.planet}', ${q(l.title)},\n   ${q(l.context)},\n   ${q(l.body)},\n   ${q(l.source)}, null)`),
];
const sqlLeituras = cabecalho + linhas.join(",\n") +
  `\non conflict (date, kind) do update set planet = excluded.planet, title = excluded.title, context = excluded.context,\n  body = excluded.body, source = excluded.source, updated_at = now();\n\ncommit;\n`;
await Deno.writeTextFile(new URL("supabase/migrations/20261201000000_leituras_lunacao_1.sql", raiz), sqlLeituras);

// ---------- etapas ----------
const sqlEtapas = `-- As 8 etapas da prática do Grau I, da aba "Práticas do Grau I" do documento "Ofício diário da Ágora".
-- Gerado por scripts/oficio/gerar.ts a partir de scripts/oficio/praticas-grau1.ts. Não alterar os textos.
-- Cada passo: {titulo, segundos, texto, sigilo}. Os passos com sigilo (Fixação e Imagem) correm em tela escura.
begin;

insert into practice_stages (grade_level, position, subgrade_position, title, text_base, steps, duration_min, question, min_sessions) values
${ETAPAS.map((e) => `  (1, ${e.position}, ${e.subgrade_position}, ${q(e.title)},\n   ${q(e.text_base)},\n   ${q(JSON.stringify(e.steps, null, 1))}::jsonb,\n   ${e.duration_min}, ${q(e.question)}, 7)`).join(",\n")}
on conflict (grade_level, position) do update set subgrade_position = excluded.subgrade_position, title = excluded.title,
  text_base = excluded.text_base, steps = excluded.steps, duration_min = excluded.duration_min, question = excluded.question;

commit;
`;
await Deno.writeTextFile(new URL("supabase/migrations/20261201000100_praticas_grau1.sql", raiz), sqlEtapas);

// ---------- CSV ----------
const c = (s: string | null | undefined) => `"${(s ?? "").replace(/"/g, '""')}"`;
const csv = ["date,planet,kind,title,context,body,source",
  ...[...RITOS.map((r) => ({ ...r, kind: "rito", context: "", body: "", source: "" })), ...LEITURAS]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((l) => [l.date, l.planet, l.kind, c(l.title), c(l.context), c(l.body), c(l.source)].join(",")),
].join("\r\n") + "\r\n";
await Deno.writeTextFile(new URL("scripts/oficio/leituras-lunacao-1.csv", raiz), "﻿" + csv);

console.log(`ok: ${LEITURAS.length} leituras, ${RITOS.length} ritos, ${ETAPAS.length} etapas`);

// ---------- dados para o modo de exemplo (?mock=1) ----------
await Deno.writeTextFile(new URL("scripts/oficio/dados.js", raiz),
  `// Gerado por scripts/oficio/gerar.ts: leituras e etapas para o modo de exemplo (?mock=1). Não editar à mão.\n` +
  `export const LEITURAS = ${JSON.stringify(LEITURAS)};\nexport const ETAPAS = ${JSON.stringify(ETAPAS)};\n`);
