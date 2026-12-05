// @ts-check
// Sugere a correção de um e-mail digitado com erro no domínio ("gmsil.com" → "gmail.com"), para o
// link de confirmação não se perder num endereço que não existe. Só sugere: a pessoa decide.
const DOMINIOS = [
  "gmail.com", "hotmail.com", "outlook.com", "live.com", "msn.com", "yahoo.com", "yahoo.com.br",
  "icloud.com", "me.com", "uol.com.br", "bol.com.br", "terra.com.br", "globo.com", "globomail.com",
  "ig.com.br", "outlook.com.br", "hotmail.com.br", "live.com.br", "protonmail.com", "proton.me",
];

function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      // Duas letras trocadas de lugar contam como um erro só.
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** O e-mail corrigido, se o domínio parece um erro de digitação de um provedor conhecido; senão null. */
export function sugerirEmail(email) {
  const m = /^([^\s@]+)@([^\s@]+)$/.exec(String(email ?? "").trim().toLowerCase());
  if (!m) return null;
  const [, usuario, dominio] = m;
  if (DOMINIOS.includes(dominio)) return null;
  let melhor = null, menor = Infinity;
  for (const d of DOMINIOS) {
    const n = distancia(dominio, d);
    if (n < menor) { menor = n; melhor = d; }
  }
  // Sem o ponto ("gmailcom") ou até 2 erros (1 em domínios curtos).
  if (dominio.replace(/\./g, "") === melhor.replace(/\./g, "")) return `${usuario}@${melhor}`;
  return menor <= (melhor.length > 8 ? 2 : 1) ? `${usuario}@${melhor}` : null;
}

/**
 * Liga a sugestão a um campo de e-mail: mostra "Você quis dizer …?" ao sair do campo, com um botão
 * que corrige. Devolve conferir(), para o envio do formulário: true se pode seguir; false (e mostra
 * a sugestão) na primeira vez que o e-mail parece ter erro. Na segunda, segue com o que foi digitado.
 */
export function ligarSugestao(input) {
  const aviso = document.createElement("p");
  aviso.className = "ajuda email-sugestao";
  aviso.setAttribute("aria-live", "polite");
  aviso.hidden = true;
  input.insertAdjacentElement("afterend", aviso);
  let conferido = null;

  const mostrar = () => {
    const s = sugerirEmail(input.value);
    if (!s) { aviso.hidden = true; aviso.replaceChildren(); return null; }
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "link link-ouro";
    botao.textContent = s;
    botao.addEventListener("click", () => {
      input.value = s;
      aviso.hidden = true;
      aviso.replaceChildren();
      input.focus();
    });
    aviso.replaceChildren("Você quis dizer ", botao, "? Toque para corrigir.");
    aviso.hidden = false;
    return s;
  };
  input.addEventListener("blur", mostrar);
  input.addEventListener("input", () => { if (!aviso.hidden && !sugerirEmail(input.value)) { aviso.hidden = true; aviso.replaceChildren(); } });

  return function conferir() {
    const valor = input.value.trim().toLowerCase();
    if (!mostrar() || conferido === valor) return true;
    conferido = valor;
    aviso.append(" Se o seu e-mail é este mesmo, envie de novo.");
    input.focus();
    return false;
  };
}
