// Gera as páginas de cursos, presentes, benefícios e captação com o mesmo cabeçalho das páginas
// abertas (a CSP vem de glossario.html, para continuar idêntica em todas). Rodar de novo depois de
// mudar o texto: deno run --allow-read --allow-write scripts/gerar-paginas-cursos.ts
const csp = Deno.readTextFileSync("glossario.html").split("\n").find((l) => l.includes("Content-Security-Policy"))!.trim();

type Pagina = { arquivo: string; titulo: string; descricao: string; og: string; indexar: boolean; corpo: string; script: string; estilo?: string };

const paginas: Pagina[] = [
  {
    arquivo: "cursos.html",
    titulo: "Cursos da Ágora: oficinas e cursos de filosofia, religiões e esoterismo",
    descricao: "A vitrine de cursos e oficinas da Ágora, feitos pela equipe e por membros da comunidade. Em construção: proponha o seu curso.",
    og: "Cursos e oficinas da Ágora",
    indexar: true,
    corpo: `
  <header class="pub-cabeca">
    <p class="rotulo">Em construção</p>
    <h1>Cursos</h1>
    <p class="chamada">Oficinas e cursos gravados, feitos pela equipe e por quem já sobe a escada. A vitrine está em construção: os primeiros cursos entram aqui assim que forem revisados.</p>
  </header>
  <section class="pub-artigo" aria-labelledby="t-vitrine">
    <h2 id="t-vitrine">A vitrine</h2>
    <div id="vitrine" aria-live="polite"><p class="secundario">Carregando…</p></div>
    <p class="ajuda">Assinantes têm 10% de desconto; o Círculo, 25% e um curso por trimestre incluído.</p>
  </section>
  <section class="pub-artigo convite-criadores" aria-labelledby="t-criadores">
    <h2 id="t-criadores">Convite para criadores</h2>
    <p>Você estuda um tema a fundo e quer ensinar? A Ágora abre a vitrine para oficinas e cursos de quem é da comunidade. Quem cria fica com 80% de cada venda, a mesma regra do Mercado. O repasse sai por Pix, feito pela equipe.</p>
    <p>O caminho: você manda a proposta, a equipe conversa com você, o curso é gravado e revisado, e então entra na vitrine.</p>
    <button class="btn" type="button" id="abrir-convite" aria-expanded="false" aria-controls="form-criador">Quero propor um curso</button>
    <form id="form-criador" class="formulario" hidden novalidate>
      <div><label for="c-nome">Nome</label><input id="c-nome" name="nome" type="text" autocomplete="name" maxlength="120" required></div>
      <div><label for="c-email">E-mail</label><input id="c-email" name="email" type="email" autocomplete="email" maxlength="200" required></div>
      <fieldset><legend>Formato</legend>
        <label class="opcao"><input type="radio" name="formato" value="oficina" checked> Oficina (um encontro, ao vivo ou gravado)</label>
        <label class="opcao"><input type="radio" name="formato" value="curso"> Curso gravado (várias aulas)</label>
      </fieldset>
      <div><label for="c-area">Tema ou área</label><input id="c-area" name="area" type="text" maxlength="200" required></div>
      <div><label for="c-proposta">A proposta</label><textarea id="c-proposta" name="proposta" rows="6" maxlength="4000" required></textarea><p class="ajuda">O que você quer ensinar, para quem, e por que você.</p></div>
      <div><label for="c-links">Links (opcional)</label><input id="c-links" name="links" type="text" maxlength="1000" placeholder="Vídeos, textos, perfil"></div>
      <p class="erro" id="c-erro" role="alert" hidden></p>
      <button class="btn" type="submit">Enviar a proposta</button>
    </form>
    <p class="ok" id="c-ok" role="status" hidden>Proposta recebida. A equipe responde pelo e-mail que você deixou.</p>
  </section>`,
    script: "js/cursos.js",
    estilo: `.vitrine { list-style: none; padding: 0; display: grid; gap: var(--e-3); }
  @media (min-width: 800px) { .vitrine { grid-template-columns: 1fr 1fr; } }
  .vitrine li { border: 1px solid var(--filete-forte); border-radius: var(--raio); padding: var(--e-3); display: flex; flex-direction: column; gap: var(--e-1); }
  .vitrine .preco { color: var(--ouro); }
  .em-construcao { border: 1px dashed var(--ouro); border-radius: var(--raio); padding: var(--e-3); color: var(--marfim-2); }
  .convite-criadores { margin-top: var(--e-5); }
  #form-criador { margin-top: var(--e-3); max-width: 40rem; }`,
  },
  {
    arquivo: "curso.html",
    titulo: "Curso · Ágora",
    descricao: "Um curso da vitrine da Ágora: o que é, para quem, as aulas, o preço e como pagar.",
    og: "Curso da Ágora",
    indexar: true,
    corpo: `
  <div id="curso" aria-live="polite"><p class="secundario">Carregando…</p></div>`,
    script: "js/curso.js",
    estilo: `.aulas { list-style: none; padding: 0; display: grid; gap: var(--e-2); margin-top: var(--e-2); }
  .aulas li { border-bottom: 1px solid var(--filete); padding-bottom: var(--e-2); }
  .aula-video { position: relative; aspect-ratio: 16 / 9; margin-top: var(--e-1); }
  .aula-video iframe { position: absolute; inset: 0; width: 100%; height: 100%; border: 0; }
  .compra { border: 1px solid var(--ouro); border-radius: var(--raio); padding: var(--e-3); margin-top: var(--e-4); max-width: 40rem; }`,
  },
  {
    arquivo: "criador.html",
    titulo: "Espaço de criação · Ágora",
    descricao: "Os seus cursos na Ágora: rascunhos, aulas, revisão, vendas e o extrato do que você tem a receber.",
    og: "Espaço de criação da Ágora",
    indexar: false,
    corpo: `
  <header class="pub-cabeca">
    <h1>Espaço de criação</h1>
    <p class="chamada">Seus cursos, as aulas, o envio para revisão e o extrato do que você tem a receber.</p>
  </header>
  <div id="criador" aria-live="polite"><p class="secundario">Carregando…</p></div>`,
    script: "js/criador.js",
    estilo: `.extrato td.valor { text-align: right; white-space: nowrap; }
  .curso-criador { border: 1px solid var(--filete-forte); border-radius: var(--raio); padding: var(--e-3); margin-top: var(--e-3); }
  .curso-criador .formulario { margin-top: var(--e-2); }`,
  },
  {
    arquivo: "presente.html",
    titulo: "Assinatura de presente · Ágora",
    descricao: "Dê a Ágora de presente: 1, 3 ou 6 meses de assinatura, ou um ano. Quem recebe resgata o código na própria conta.",
    og: "Dê a Ágora de presente",
    indexar: true,
    corpo: `
  <header class="pub-cabeca">
    <h1>Assinatura de presente</h1>
    <p class="chamada">Uma compra só, sem renovação: você paga, recebe um código por e-mail e entrega a quem quiser. Quem recebe resgata na própria conta e tem a assinatura pelo tempo do presente.</p>
  </header>
  <section class="pub-artigo" aria-labelledby="t-dar">
    <h2 id="t-dar">Dar de presente</h2>
    <div id="dar"><p class="secundario">Carregando…</p></div>
  </section>
  <section class="pub-artigo" aria-labelledby="t-resgatar">
    <h2 id="t-resgatar">Recebi um código</h2>
    <div id="resgatar"></div>
  </section>`,
    script: "js/presente.js",
  },
  {
    arquivo: "beneficios.html",
    titulo: "Seu plano · Ágora",
    descricao: "O que o seu plano da Ágora inclui: tutorias, rodas do Círculo, devolutivas, cursos e presentes.",
    og: "Seu plano na Ágora",
    indexar: false,
    corpo: `
  <header class="pub-cabeca">
    <h1>Seu plano</h1>
    <p class="chamada">O que a sua assinatura inclui, e o que está marcado para você.</p>
  </header>
  <div id="beneficios" aria-live="polite"><p class="secundario">Carregando…</p></div>`,
    script: "js/beneficios.js",
    estilo: `.bloco-beneficio { border: 1px solid var(--filete-forte); border-radius: var(--raio); padding: var(--e-3); margin-top: var(--e-3); }
  .bloco-beneficio h2 { font-size: var(--t-20); }
  .lista-simples { list-style: none; padding: 0; display: grid; gap: var(--e-1); margin-top: var(--e-2); }`,
  },
  {
    arquivo: "fontes-do-grau-i.html",
    titulo: "As fontes do Grau I, comentadas · Ágora",
    descricao: "Receba por e-mail as fontes do Grau I da Ágora, comentadas pela equipe: os textos com que a escada começa, lidos direto na fonte.",
    og: "As fontes do Grau I, comentadas",
    indexar: true,
    corpo: `
  <header class="pub-cabeca">
    <h1>As fontes do Grau I</h1>
    <p class="chamada">Os textos com que a escada começa, comentados pela equipe da Ágora, num PDF curto. Deixe o seu e-mail e ele chega na sua caixa.</p>
  </header>
  <section class="pub-artigo">
    <form id="form-fontes" class="formulario" novalidate>
      <div><label for="f-email">E-mail</label><input id="f-email" name="email" type="email" autocomplete="email" maxlength="200" required></div>
      <label class="check"><input type="checkbox" name="consentimento" required> <span>Aceito receber o PDF e mais dois e-mails da Ágora apresentando a escola. Cada e-mail tem um link para sair em um clique. Veja a <a href="privacidade.html">política de privacidade</a>.</span></label>
      <p class="erro" id="f-erro" role="alert" hidden></p>
      <button class="btn" type="submit">Quero as fontes</button>
    </form>
    <p class="ok" id="f-ok" role="status" hidden>Pronto. O e-mail com as fontes chega em breve; confira também a caixa de promoções.</p>
    <p class="secundario">Prefere começar já? <a href="entrar.html?origem=fontes#cadastro">Crie sua conta grátis</a>: os graus 0 e I são abertos.</p>
  </section>`,
    script: "js/fontes.js",
  },
  {
    arquivo: "sair.html",
    titulo: "Sair da lista · Ágora",
    descricao: "Descadastro dos e-mails da Ágora.",
    og: "Sair da lista da Ágora",
    indexar: false,
    corpo: `
  <header class="pub-cabeca">
    <h1>Sair da lista</h1>
    <p class="chamada" id="sair-msg" role="status">Um momento…</p>
  </header>`,
    script: "js/sair.js",
  },
];

for (const p of paginas) {
  const url = `https://novaagora.org/${p.arquivo}`;
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<!-- Google Analytics: G-F1LZ5LEBET, na tag GTM-K3TSCMKV -->
<script src="/js/google.js"></script>
<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-K3TSCMKV"></script>
<meta charset="utf-8">
${csp}
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.titulo}</title>
<meta name="description" content="${p.descricao}">
<meta name="robots" content="${p.indexar ? "index, follow" : "noindex, nofollow"}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:url" content="${url}">
<meta property="og:title" content="${p.og}">
<meta property="og:description" content="${p.descricao}">
<meta property="og:image" content="https://novaagora.org/img/og-agora.jpg">
<meta property="og:locale" content="pt_BR">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0D0E18">
<link rel="icon" href="img/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="img/apple-touch-icon.png">
<link rel="manifest" href="site.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500&family=Inter:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="base.css">
<link rel="stylesheet" href="publico.css">
${p.estilo ? `<style>\n  ${p.estilo}\n</style>\n` : ""}<script src="config.js"></script>
</head>
<body>
<a class="pular" href="#conteudo">Pular para o conteúdo</a>
<header class="cabecalho">
  <div class="wrap">
    <a class="marca" href="index.html">Ágora</a>
    <nav class="navegacao" aria-label="Conta">
      <a class="btn btn-linha btn-pequeno" href="entrar.html">Entrar</a>
    </nav>
  </div>
</header>

<main id="conteudo" class="pub">${p.corpo}
</main>

<footer class="pub-rodape">
  <nav aria-label="Páginas abertas">
    <ul>
      <li><a href="cursos.html">Cursos</a></li>
      <li><a href="presente.html">Dar de presente</a></li>
      <li><a href="fontes-do-grau-i.html">Fontes do Grau I</a></li>
      <li><a href="index.html#acesso">Planos</a></li>
      <li><a href="index.html#perguntas">Perguntas frequentes</a></li>
    </ul>
  </nav>
  <p>© <span id="ano">2026</span> Ágora · <a href="privacidade.html">Política de privacidade</a> · <a href="termos.html">Termos de uso</a></p>
</footer>

<script type="module" src="${p.script}"></script>
</body>
</html>
`;
  Deno.writeTextFileSync(p.arquivo, html);
  console.log(p.arquivo);
}
