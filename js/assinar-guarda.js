// deno-lint-ignore-file no-var -- script clássico (sem módulo) de propósito: segura o formulário mesmo se o módulo falhar.
// Antes de qualquer espera: o formulário nunca é enviado pelo navegador (CPF e WhatsApp
// não podem ir para a URL). O envio de verdade é ligado pelo módulo abaixo.
(function () {
  var form = document.getElementById("form");
  form.addEventListener("submit", function (e) { if (!window.agoraPronto) e.preventDefault(); });
  var convite = new URLSearchParams(location.search).get("convite");
  if (convite) document.getElementById("convite").value = convite.toUpperCase().slice(0, 20);
  if (window.AGORA_CONFIG && window.AGORA_CONFIG.pixAutomatic) {
    document.getElementById("opcao-pix").lastElementChild.textContent = "Pix Automático: autoriza uma vez, cobra todo mês";
  }
  // Se o servidor não responder em 20 s, explica em vez de deixar o botão carregando.
  setTimeout(function () {
    if (window.agoraPronto) return;
    var erro = document.getElementById("erro-1");
    erro.textContent = "Não conseguimos falar com o servidor. Confira a conexão e recarregue a página.";
    erro.hidden = false;
  }, 20000);
})();
