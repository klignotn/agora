import { authMessage, sb } from "./sb.js";
import { GRAUS, GRAVURAS, MOCK } from "./ui.js";
import { registrarChegada } from "./origem.js";
import { evento } from "./funil.js";

registrarChegada();

const form = document.getElementById("form");
const erro = document.getElementById("erro");
const erro1 = document.getElementById("erro-1");
const button = document.getElementById("enviar");
const ready = () => { button.disabled = false; button.textContent = "Continuar para o pagamento"; };
const fail = (msg) => { erro1.textContent = msg; erro1.hidden = false; };

// ---------- Passos ----------
function passo(n) {
  document.getElementById("passo-1").hidden = n !== 1;
  document.getElementById("passo-2").hidden = n !== 2;
  document.getElementById("passo-1-rotulo").toggleAttribute("aria-current", n === 1);
  if (n === 1) document.getElementById("passo-1-rotulo").setAttribute("aria-current", "step");
  document.getElementById("passo-1-rotulo").classList.toggle("feito", n === 2);
  const r2 = document.getElementById("passo-2-rotulo");
  if (n === 2) r2.setAttribute("aria-current", "step"); else r2.removeAttribute("aria-current");
  document.getElementById("barra").style.width = n === 1 ? "50%" : "100%";
  document.querySelector(".barra").setAttribute("aria-valuenow", String(n));
  (n === 1 ? document.getElementById("name") : document.querySelector("[name=plan]:checked")).focus({ preventScroll: true });
}
document.getElementById("continuar").addEventListener("click", () => {
  erro1.hidden = true;
  const campos = ["name", "whatsapp", "cpf"].map((id) => document.getElementById(id));
  const vazio = campos.find((c) => !c.value.trim());
  if (vazio) { fail("Preencha nome, WhatsApp e CPF para continuar."); vazio.focus(); return; }
  if (document.getElementById("cpf").value.replace(/\D/g, "").length !== 11) { fail("O CPF precisa ter 11 números."); document.getElementById("cpf").focus(); return; }
  document.getElementById("dados-texto").textContent = `${document.getElementById("name").value.trim()} · ${document.getElementById("whatsapp").value}`;
  passo(2);
});
document.getElementById("editar").addEventListener("click", () => passo(1));

// ---------- Resumo do pedido ----------
// O preço de cada plano vem do servidor: GET /checkout devolve os valores de PLANS
// (supabase/functions/_shared/util.ts), os mesmos que a cobrança usa. O data-preco e os textos de
// assinar.html são a reserva, se a função não responder; precos_test.ts confere que batem com PLANS.
const NOME_PLANO = {
  mensal: "Mensal", anual: "Anual", apoiador: "Mecenas", anual_livro: "Anual com o livro impresso",
  circulo: "Círculo", circulo_anual: "Círculo anual", vip: "Tutoria Individual VIP",
};
// Planos sem cupom: Mecenas (existe para pagar bolsas), o anual com livro, o Círculo e a Tutoria VIP.
const SEM_CUPOM = ["apoiador", "anual_livro", "circulo", "circulo_anual", "vip"];
const ANUAIS = ["anual", "anual_livro", "circulo_anual"];
// ?plano=vip (ou outro) chega com o plano já escolhido; ?trocar=1 troca o plano de quem já assina.
const pedido = new URLSearchParams(location.search);
const trocando = pedido.get("trocar") === "1";
const opcaoPlano = (plano) => form.querySelector(`[name=plan][value="${plano}"]`);
const precoDe = (plano) => Number(opcaoPlano(plano).dataset.preco);
// Anual com o livro do grau impresso (mais caro: impressão e frete): só com planoLivro no config.js.
const enderecoLivro = document.getElementById("endereco-livro");
if (window.AGORA_CONFIG?.planoLivro) {
  const opcao = document.getElementById("opcao-livro");
  opcao.hidden = false;
  opcao.querySelector("input").disabled = false;
}
const brl = (v) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: v % 1 ? 2 : 0 });
// Plano apoiador (acima do mensal; a diferença paga bolsas): só com planoApoiador no config.js.
if (window.AGORA_CONFIG?.planoApoiador) {
  const opcao = document.getElementById("opcao-apoiador");
  opcao.hidden = false;
  opcao.querySelector("input").disabled = false;
}
// O apoiador não aceita cupom: a caixa do cupom some enquanto ele estiver escolhido.
const caixaCupom = document.getElementById("coupon").closest("details");
let desconto = 0;
function resumo() {
  const plano = form.querySelector("[name=plan]:checked").value;
  const apoiador = plano === "apoiador";
  const livro = plano === "anual_livro";
  const semCupom = SEM_CUPOM.includes(plano) || trocando;
  const d = semCupom ? 0 : desconto;
  const preco = precoDe(plano);
  caixaCupom.hidden = semCupom;
  enderecoLivro.hidden = !livro;
  enderecoLivro.disabled = !livro;
  document.getElementById("r-plano").textContent = NOME_PLANO[plano];
  document.getElementById("r-valor").textContent = brl(preco);
  document.getElementById("r-desconto-linha").hidden = !d;
  document.getElementById("r-desconto").textContent = d ? `− ${d}%` : "";
  document.getElementById("r-total").textContent = d === 100 ? "Bolsa integral" : brl(Math.round(preco * (100 - d)) / 100);
  document.getElementById("r-ciclo").textContent = d === 100 ? "Sem cobrança enquanto durar a bolsa."
    : plano === "vip" ? "por mês, no Pix ou no cartão: tudo do Círculo e quatro encontros individuais de 1 hora por mês, marcados com a equipe."
    : plano === "circulo" ? "por mês, no Pix ou no cartão, com a roda mensal do Círculo, a devolutiva da monografia e 1 curso por trimestre."
    : plano === "circulo_anual" ? "por ano, no Pix ou no cartão, com tudo do Círculo."
    : plano === "anual" ? "por ano, no Pix ou no cartão."
    : livro ? "por ano, no Pix ou no cartão, com o livro do grau impresso e enviado pelo correio uma vez por ano."
    : apoiador ? "por mês, no Pix ou no cartão. A diferença para o plano mensal paga bolsas de quem não pode pagar."
    : "por mês, no Pix ou no cartão.";
}
form.addEventListener("change", (e) => { if (e.target.name === "plan") resumo(); });
{
  const escolhido = opcaoPlano(pedido.get("plano") ?? "");
  if (escolhido && !escolhido.disabled) escolhido.checked = true;
}
let cupomTimer;
document.getElementById("coupon").addEventListener("input", (e) => {
  clearTimeout(cupomTimer);
  cupomTimer = setTimeout(async () => {
    const code = e.target.value.trim();
    desconto = 0;
    if (code.length >= 4) {
      const { data } = await sb.rpc("check_coupon", { p_code: code });
      desconto = data ?? 0;
    }
    resumo();
  }, 400);
});
resumo();

/** Troca os valores de reserva pelos do servidor. Se a função não responder, fica o que está no HTML. */
async function precosDoServidor() {
  if (MOCK) return;
  try {
    const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/checkout`);
    if (!res.ok) return;
    const { planos } = await res.json();
    const valido = (v) => typeof v === "number" && v > 0;
    for (const input of form.querySelectorAll("[name=plan]")) {
      const preco = planos?.[input.value]?.preco;
      if (!valido(preco)) continue;
      input.dataset.preco = preco.toFixed(2);
      // O valor é o primeiro texto de .valor; o <small> ao lado continua (no anual, é o preço por mês).
      const valor = input.closest("label").querySelector(".valor");
      valor.firstChild.textContent = valor.querySelector("small") ? `${brl(preco)} ` : brl(preco);
    }
    for (const nome of ANUAIS) {
      const p = planos?.[nome]?.preco;
      const small = opcaoPlano(nome)?.closest("label").querySelector(".valor small");
      if (valido(p) && small && /por mês/.test(small.textContent)) small.textContent = `${brl(Math.round((p / 12) * 100) / 100)} por mês`;
    }
    const mensal = planos?.mensal?.preco, anual = planos?.anual?.preco;
    if (valido(mensal) && valido(anual)) {
      const opcao = opcaoPlano("anual").closest("label");
      opcao.querySelector(".valor small").textContent = `${brl(Math.round((anual / 12) * 100) / 100)} por mês`;
      const gratis = Math.round((mensal * 12 - anual) / mensal);
      const selo = opcao.querySelector(".selo-economia");
      selo.textContent = gratis === 1 ? "1 mês de graça" : `${gratis} meses de graça`;
      selo.hidden = gratis < 1;
    }
    resumo();
  } catch {
    // Sem conexão ou sem CORS (no site local): ficam os valores escritos no HTML.
  }
}
precosDoServidor();

// ---------- Dados da conta ----------
let session, perfil;
let visitante = false;
// Quem está na fila de cadastro pode assinar antes de ter a conta (assinar.html?fila=TOKEN):
// o e-mail vem da fila e, com o pagamento confirmado, a pessoa passa para a frente.
const filaToken = /^[0-9a-f-]{36}$/i.test(new URLSearchParams(location.search).get("fila") ?? "")
  ? new URLSearchParams(location.search).get("fila") : null;
let pelaFila = false;
try {
  // Assinar exige estar logado (a assinatura fica ligada à conta) ou estar na fila.
  ({ data: { session } } = await sb.auth.getSession());
  if (!session && filaToken) {
    const { data: lugar, error } = await sb.rpc("posicao_na_fila", { p_token: filaToken });
    if (error) throw error;
    if (lugar?.email) {
      pelaFila = true;
      document.getElementById("email").value = lugar.email;
      document.querySelector("label[for=email]").textContent = "E-mail (o da fila)";
      window.agoraPronto = true;
      erro1.hidden = true;
      ready();
      throw null;
    }
  }
  if (!session) {
    // Sem conta: mostra os planos, o preço e as condições; o botão leva ao cadastro e volta para cá.
    visitante = true;
    document.getElementById("passo-1").hidden = true;
    document.getElementById("passo-2").hidden = false;
    document.querySelector(".passos").hidden = true;
    document.querySelector(".dados-resumo").hidden = true;
    for (const c of form.querySelectorAll("[name=age18], [name=whatsappOptin]")) c.closest("label").hidden = true;
    window.agoraPronto = true;
    erro1.hidden = true;
    button.disabled = false;
    button.textContent = "Criar conta para continuar";
    throw null;
  }
  const res = await sb.rpc("my_profile");
  if (res.error) throw res.error;
  perfil = res.data;
  document.getElementById("email").value = session.user.email ?? "";
  document.getElementById("name").value = perfil?.name ?? "";
  if (perfil?.whatsapp) {
    const w = perfil.whatsapp.replace(/^55/, "");
    document.getElementById("whatsapp").value = `(${w.slice(0, 2)}) ${w.slice(2, -4)}-${w.slice(-4)}`;
  }
  if (perfil?.subscribed && !trocando) { location.replace("pagamento.html"); throw null; }
  if (trocando) {
    // Troca de plano: só o plano; o novo valor começa no fim do período já pago.
    document.getElementById("passo-1").hidden = true;
    document.getElementById("passo-2").hidden = false;
    document.querySelector(".passos").hidden = true;
    document.querySelector(".dados-resumo").hidden = true;
    form.querySelector("fieldset:has([name=method])").hidden = true;
    for (const c of form.querySelectorAll("[name=whatsappOptin]")) c.closest("label").hidden = true;
    document.querySelector("#assinar-cabeca h1").textContent = "Trocar de plano";
    document.querySelector("#assinar-cabeca .introducao").textContent =
      "O plano novo começa no fim do período que você já pagou. Até lá, nada muda.";
    const atual = perfil?.subscription?.plan;
    if (atual && opcaoPlano(atual)) opcaoPlano(atual).disabled = true;
  }
  // Gravura da próxima etapa da pessoa.
  const prox = Math.min(8, Math.max(1, (perfil?.grade_level ?? 0) + 1));
  const g = GRAVURAS[prox], gr = GRAUS[prox];
  const fig = document.getElementById("gravura-entrada");
  fig.querySelector("source").srcset = g.src;
  fig.querySelector("img").src = g.jpg;
  fig.querySelector("img").alt = g.alt;
  fig.querySelector("strong").textContent = prox === 8 ? "A Oitava" : `Grau ${["", "I", "II", "III", "IV", "V", "VI", "VII"][prox]} · ${gr.planeta}`;
  fig.querySelector(".so-largo").textContent = "O próximo degrau do seu percurso.";
  fig.lastElementChild.lastChild.textContent = ` ${g.credito}`;
  window.agoraPronto = true;
  erro1.hidden = true;
  ready();
} catch (err) {
  if (err) fail(`Não foi possível carregar seus dados: ${authMessage(err)} Recarregue a página para tentar de novo.`);
}

function mask(el, fn) { el.addEventListener("input", () => { el.value = fn(el.value.replace(/\D/g, "")); }); }
mask(document.getElementById("cpf"), (d) => {
  d = d.slice(0, 11);
  return d.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d)/, ".$1-$2");
});
mask(document.getElementById("whatsapp"), (d) => {
  d = d.slice(0, 11);
  if (d.length <= 2) return d.length ? "(" + d : d;
  const rest = d.slice(2);
  const split = rest.length > 8 ? 5 : 4;
  return `(${d.slice(0, 2)}) ${rest.slice(0, split)}${rest.length > split ? "-" + rest.slice(split) : ""}`;
});

function showPix() {
  for (const s of [document.getElementById("assinar-cabeca"), document.getElementById("etapa-form"), document.getElementById("resumo")]) s.hidden = true;
  document.getElementById("etapa-pix").hidden = false;
  window.scrollTo(0, 0);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!window.agoraPronto) return;
  erro.hidden = true;
  const f = new FormData(form);
  if (visitante) {
    evento("cadastro_inicio");
    const volta = `assinar.html?${new URLSearchParams({ plano: String(f.get("plan") ?? "mensal") })}`;
    location.href = `entrar.html?volta=${encodeURIComponent(volta)}#cadastro`;
    return;
  }
  if (trocando) {
    button.disabled = true;
    try {
      const { data: { session: atual } } = await sb.auth.getSession();
      if (!atual) throw new Error("Sua sessão expirou. Entre de novo.");
      if (!form.querySelector("[name=age18]").checked) throw new Error("Marque a caixa de confirmação para continuar.");
      const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/checkout`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${atual.access_token}` },
        body: JSON.stringify({ trocar: true, plan: f.get("plan") }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Não foi possível trocar o plano.");
      const [a, m, d] = String(data.a_partir).split("-");
      document.querySelector("#assinar-cabeca .introducao").textContent = `Pronto: o plano ${NOME_PLANO[f.get("plan")]} começa em ${d}/${m}/${a}.`;
      document.getElementById("etapa-form").hidden = true;
    } catch (err) {
      erro.textContent = err.message;
      erro.hidden = false;
    } finally {
      button.disabled = false;
    }
    return;
  }
  evento("checkout_inicio");
  // Só os campos em uso: o endereço do livro fica escondido e desligado (fieldset disabled) nos outros planos.
  const missing = [...form.querySelectorAll("[required]")].filter((el) => !el.matches(":disabled"))
    .find((el) => el.type === "checkbox" ? !el.checked : !el.value.trim());
  if (missing) {
    if (missing.closest("#passo-1")) { passo(1); fail("Preencha todos os seus dados."); missing.focus(); return; }
    erro.textContent = missing.type === "checkbox" ? "Marque as duas caixas de confirmação para continuar." : "Preencha todos os campos.";
    erro.hidden = false;
    missing.focus();
    return;
  }

  button.disabled = true;
  button.textContent = "Abrindo o pagamento…";
  try {
    const headers = { "Content-Type": "application/json" };
    if (!pelaFila) {
      const { data: { session: atual } } = await sb.auth.getSession();
      if (!atual) throw new Error("Sua sessão expirou. Entre de novo para assinar.");
      headers.Authorization = `Bearer ${atual.access_token}`;
      // O convite fica guardado e vira padrinho quando o pagamento for confirmado.
      const inv = await sb.rpc("set_pending_invite", { p_code: f.get("convite") ?? "" });
      if (inv.error) throw new Error(authMessage(inv.error));
    }
    const res = await fetch(`${window.AGORA_CONFIG.functionsUrl}/checkout`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: f.get("name"), whatsapp: f.get("whatsapp"), cpf: f.get("cpf"),
        plan: f.get("plan"), method: f.get("method"), coupon: SEM_CUPOM.includes(f.get("plan")) ? "" : f.get("coupon"),
        ...(f.get("plan") === "anual_livro" ? { endereco: {
          cep: f.get("cep"), logradouro: f.get("logradouro"), numero: f.get("numero"), complemento: f.get("complemento"),
          bairro: f.get("bairro"), cidade: f.get("cidade"), uf: f.get("uf"),
        } } : {}),
        age18: f.get("age18") === "on", whatsappOptin: f.get("whatsappOptin") === "on",
        ...(pelaFila ? { fila: filaToken } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Não foi possível continuar. Tente de novo.");

    // Pela fila não há conta ainda: a fatura abre direto e a pessoa acompanha a vaga em entrar.html.
    if (pelaFila && data.kind !== "pix") {
      location.href = data.kind === "redirect" ? data.url : "entrar.html#fila";
      return;
    }
    if (pelaFila) {
      const volta = Object.assign(document.createElement("a"), { className: "btn btn-linha", href: "entrar.html#fila", textContent: "Acompanhar minha vaga" });
      document.getElementById("etapa-pix").append(volta);
    }
    if (data.kind === "redirect") { location.href = `pagamento.html?${new URLSearchParams({ fatura: data.url })}`; return; }
    if (data.kind === "pendente") { location.href = "pagamento.html?pendente=1"; return; }
    if (data.kind === "bolsa") { location.href = "pagamento.html?bolsa=1"; return; }
    if (data.kind === "pix") {
      document.getElementById("pix-qr").src = "data:image/png;base64," + data.image;
      document.getElementById("pix-code").value = data.payload;
      showPix();
    }
  } catch (err) {
    erro.textContent = err.message === "Failed to fetch" ? "Sem conexão com o servidor. Tente de novo." : err.message;
    erro.hidden = false;
  } finally {
    ready();
  }
});

document.getElementById("copiar").addEventListener("click", async (e) => {
  const code = document.getElementById("pix-code");
  try { await navigator.clipboard.writeText(code.value); } catch { code.select(); document.execCommand("copy"); }
  e.target.textContent = "Copiado";
});
