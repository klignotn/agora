// @ts-check
// Painel: aba Equipe (só o fundador). Quem tem cada papel, a busca para pôr alguém na equipe e o
// histórico de alterações feitas pelo painel (staff_audit).
import { el, formatDateTime } from "./sb.js";
import { rpc, run, select, table } from "./painel-comum.js";

export async function renderEquipeAdmin(area) {
  const [team, audit] = await Promise.all([rpc("staff_team"), rpc("staff_audit", { p_limit: 80 })]);
  const ROLES = ["fundador", "acolhimento", "escada", "ritos", "membros", "mercado"];
  const papel = select(ROLES.slice(1).map((r) => [r, `Papel: ${r}`]), "membros", { "aria-label": "Papel de quem entra na equipe" });
  const find = el("input", { type: "search", placeholder: "Buscar pessoa para a equipe (nome ou e-mail)", "aria-label": "Buscar pessoa" });
  const results = el("div", {});
  find.addEventListener("change", async () => {
    if (!find.value.trim()) return results.replaceChildren();
    const rows = await run(() => rpc("staff_members", { p_search: find.value.trim(), p_grade: null }));
    if (!rows) return;
    results.replaceChildren(el("ul", { class: "lista-filetes" }, rows.slice(0, 10).map((p) => el("li", { class: "linha-acao" },
      el("span", {}, `${p.name || "(sem nome)"} · ${p.email}`),
      el("button", { type: "button", class: "btn btn-linha btn-pequeno", onclick: async () => {
        if (await run(() => rpc("staff_set_role", { p_profile: p.id, p_role: papel.value, p_on: true }), `Adicionado à equipe (papel ${papel.value}).`)) renderEquipeAdmin(area);
      } }, "Adicionar à equipe")))));
  });

  area.replaceChildren(
    el("section", { class: "bloco" }, el("h2", {}, "Equipe"),
      table([
        { label: "Pessoa", render: (p) => el("span", {}, p.name, el("span", { class: "ajuda bloco-linha" }, p.email)) },
        ...ROLES.map((r) => ({ label: r, render: (p) => el("input", {
          type: "checkbox", "aria-label": `${r} para ${p.name}`, checked: (p.roles ?? []).includes(r),
          onchange: async (e) => {
            const ok = await run(() => rpc("staff_set_role", { p_profile: p.id, p_role: r, p_on: e.target.checked }), "Papel atualizado.");
            if (!ok) e.target.checked = !e.target.checked;
          },
        }) })),
      ], team),
      el("div", { class: "busca-equipe" }, find, papel, results)),
    el("section", { class: "bloco" }, el("h2", {}, "Histórico de alterações"),
      table([
        { label: "Quando", render: (a) => formatDateTime(a.at) },
        { label: "Quem", render: (a) => a.actor },
        { label: "O quê", render: (a) => `${a.table_name} · ${({ INSERT: "criou", UPDATE: "alterou", DELETE: "apagou" })[a.op]}` },
        { label: "Detalhe", render: (a) => diff(a) },
      ], audit, "Nenhuma alteração registrada.")));
}

function diff(a) {
  if (a.op !== "UPDATE") return a.row_id ?? "";
  const keys = Object.keys(a.new ?? {}).filter((k) => k !== "updated_at" && JSON.stringify(a.new[k]) !== JSON.stringify(a.old?.[k]));
  return keys.slice(0, 4).map((k) => `${k}: ${short(a.old?.[k])} → ${short(a.new[k])}`).join("; ") + (keys.length > 4 ? "…" : "");
}
const short = (v) => { const s = v == null ? "—" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 40 ? `${s.slice(0, 40)}…` : s; };
