// @ts-check
/**
 * Google Analytics: o fluxo G-F1LZ5LEBET, dentro da tag GTM-K3TSCMKV (o <script async> logo abaixo deste, em cada página).
 * Vem antes da tag, no topo do <head>, porque é aqui que se decide o que ela pode mandar:
 * - O endereço vai sem os parâmetros nem o que vem depois do #: ali há código de pedido, de convite e de conversa, a
 *   entrada na conta e o que a pessoa busca. Só passam os de campanha, que dizem de onde a visita veio.
 * - O título sai do endereço: o da aba às vezes traz o nome de alguém, a cidade ou a busca.
 * - Ficam de fora a coleta de formulários, de buscas, de downloads, de cliques para outros sites (o link da fatura e o do
 *   arquivo são pessoais) e a de e-mail, telefone e endereço digitados. Também a contagem automática quando a página
 *   troca o próprio endereço, que mandaria o endereço inteiro e contaria a visita duas vezes, e a dos vídeos, que
 *   depende de um script do YouTube que a CSP não deixa entrar.
 * - O uso para anúncios vai negado. Quem desligou a medição em privacidade.html, ou usa um navegador com Global Privacy
 *   Control, não é contado.
 * Fora de novaagora.org e com ?mock=1, nada é enviado. O que cada pessoa lê sobre isso: privacidade.html#medir.
 */
const w = /** @type {any} */ (window), { origin, pathname, hostname, search } = location;
w.dataLayer = w.dataLayer || [];
w.gtag = function () { w.dataLayer.push(arguments); };

/** @param {string} endereco */
const limpo = (endereco) => {
  const u = new URL(endereco), fica = [...u.searchParams].filter(([k]) => /^(utm_[a-z_]+|gclid|gbraid|wbraid|fbclid)$/.test(k));
  return `${u.origin}${u.pathname.replace(/(\/index)?\.html$/, "") || "/"}${fica.length ? `?${new URLSearchParams(fica)}` : ""}`;
};
/** Os mesmos botões do Clarity (js/medir.js): desligar um deles basta. */
const desligou = () => {
  const gpc = Boolean(/** @type {any} */ (navigator).globalPrivacyControl);
  try { const v = ["agora:medir", "agora:medir-portal"].map((k) => localStorage.getItem(k)); return v.includes("nao") || (gpc && v[0] !== "sim"); } catch { return gpc; }
};
if (desligou() || hostname !== "novaagora.org" || new URLSearchParams(search).has("mock")) w["ga-disable-G-F1LZ5LEBET"] = true;

const titulo = pathname.replace(/(\/index)?\.html$/, "").split("/").filter(Boolean).map((p) => p.replaceAll("-", " ")).join(" · ") || "página inicial";
w.gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
w.dataLayer.push({ "gtm.blocklist": ["ccd_em_form", "ccd_em_site_search", "ccd_em_outbound_click", "ccd_em_download", "ccd_em_page_view", "ccd_em_video", "ogt_1p_data_v2"] });
w.gtag("set", {
  page_location: limpo(origin + pathname + search),
  page_referrer: document.referrer ? limpo(document.referrer) : "",
  page_title: titulo.charAt(0).toUpperCase() + titulo.slice(1),
});
w.gtag("js", new Date());
