import { requireSession, sb } from "./sb.js";
import { evento } from "./funil.js";
import "./ui.js";

await requireSession();
const params = new URLSearchParams(location.search);
const fatura = params.get("fatura");
const texto = document.getElementById("analise-texto");
const $ = (id) => document.getElementById(id);

// Só abre faturas do Asaas.
if (fatura && /^https:\/\/([a-z0-9-]+\.)*asaas\.com\//i.test(fatura)) {
  $("abrir-fatura").href = fatura;
  $("abrir-fatura").hidden = false;
  texto.textContent = "Abra a fatura para pagar. Quando o pagamento for confirmado, o acesso é liberado na sua conta; esta página acompanha tudo sozinha.";
} else if (params.has("pendente")) {
  texto.textContent = "Sua assinatura foi criada. O link da primeira fatura chega no seu e-mail em alguns minutos; esta página acompanha o pagamento sozinha.";
} else if (params.has("bolsa")) {
  texto.textContent = "Sua bolsa foi aplicada. Estamos liberando o acesso na sua conta.";
}

const show = (id) => { for (const s of ["analise", "ativo", "pausado"]) $(s).hidden = s !== id; };
const INTERVALO = 5000;            // consulta a cada 5 segundos
const LIMITE = 30 * 60 * 1000;     // por até 30 minutos
let inicio = Date.now();
let timer = null;
let boasVindas = false;

/** Acende os passos conforme o status: pago → acesso → WhatsApp. */
function acender(perfil) {
  const s = perfil?.subscription;
  const pago = s?.status === "ativo" || Boolean(s?.last_charge_at) || perfil?.subscribed;
  const acesso = Boolean(perfil?.subscribed);
  const whats = Boolean(s?.welcome_sent_at) && acesso;
  const passos = [["p-recebido", pago], ["p-acesso", acesso], ["p-whatsapp", whats]];
  const atual = passos.find(([, ok]) => !ok)?.[0];
  for (const [id, ok] of passos) {
    $(id).classList.toggle("aceso", ok);
    $(id).classList.toggle("agora", id === atual);
  }
  if (pago) $("p-recebido-det").textContent = s?.payment_method === "bolsa" ? "bolsa aplicada" : "confirmado pelo Asaas";
  return { acesso, whats };
}

async function primeiraPorta() {
  const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const { data } = await sb.from("meetings").select("date, name").gte("date", hoje).order("date").limit(6);
  const porta = (data ?? []).find((m) => /porta de prata/i.test(m.name)) ?? (data ?? [])[0];
  if (!porta) return null;
  const d = new Date(`${porta.date}T12:00:00-03:00`);
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "America/Sao_Paulo" }).format(d).replace(".", "").replace(" de ", " ");
}

async function verificar() {
  const { data } = await sb.rpc("my_profile");
  $("ultima-verificacao").textContent =
    `Última verificação: ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;
  const { acesso, whats } = acender(data);
  if (acesso && !boasVindas) {
    boasVindas = true;
    evento("assinatura_concluida");
    const nome = (data?.nickname || data?.name || "").trim().split(/\s+/)[0];
    const porta = await primeiraPorta();
    $("boas-vindas-final").textContent = `Boas-vindas${nome ? `, ${nome}` : ""}.${porta ? ` Sua primeira Porta de Prata é em ${porta}, 21h.` : ""}`;
    show("ativo");
    $("abrir-fatura").hidden = true;
    $("portal-linha").hidden = true;
    $("ir-portal").hidden = false;
    $("ir-portal").focus();
    // O link do grupo dos assinantes só vem do banco, para quem já tem a assinatura ativa.
    const { data: grupo } = await sb.rpc("grupo_assinantes");
    if (grupo) { $("ir-grupo").href = grupo; $("ir-grupo").hidden = false; }
  }
  if (acesso && whats) { clearInterval(timer); $("ultima-verificacao").textContent = ""; return; }
  if (!acesso && Date.now() - inicio > LIMITE) { clearInterval(timer); show("pausado"); $("verificar").hidden = false; }
}

function comecar() {
  inicio = Date.now();
  if (!boasVindas) show("analise");
  $("verificar").hidden = true;
  verificar();
  clearInterval(timer);
  timer = setInterval(() => { if (!document.hidden) verificar(); }, INTERVALO);
}
$("verificar").addEventListener("click", comecar);
comecar();
