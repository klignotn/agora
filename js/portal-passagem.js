// @ts-check
// A cena da passagem de grau, em tela cheia, por cima do Início: o sigilo bate, muda de cor, enche de luz
// e voa até o lugar dele na página. Quem vê e quando, os textos e o tempo de cada coisa: passagem.js.
// Com pouco movimento no sistema, aparece só a imagem final, parada. Sem WebGL 2, o sigilo em CSS.
import { el, icon, sigilo } from "./ui.js";
import { ceu, cobertura, compilar, RUIDO, VERTICE } from "./portal-ceu.js";
import { quadroDaPassagem, TITULO } from "./passagem.js";

// p em px da janela, y para baixo; A é a altura do sigilo e C o centro dele. Tudo sai como luz (k).
const CENA = `uniform vec2 S,C;uniform float D,t,A,ac,ch,pul,cla,rod,rr,sai,vida,agi;uniform vec3 cor;uniform float an[6];uniform sampler2D tS,tC;out vec4 o;${RUIDO}
float bril(sampler2D m,vec2 u){return textureLod(m,u,3.).r*.35+textureLod(m,u,4.5).r*.5+textureLod(m,u,6.).r*.55;}
vec3 est(vec2 p,float e,float den){vec2 g=p/e,i=floor(g),f=fract(g)-.5;float r=h(i),r2=h(i+7.7);if(r>den)return vec3(0.);
  float d=length(f-(vec2(r2,h(i+3.1))-.5)*.7)*e,b=pow(h(i+11.),6.);return mix(vec3(.7,.82,1.),vec3(1.,.82,.6),step(.8,r2))*(.35+.3*sin(t*(.5+r2*1.8)+r2*60.))*(exp(-d*d*1.1)*(.5+b*1.6)+exp(-d*.55)*b*.45);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,S.y*D-gl_FragCoord.y)/D,q=p-C;float r=length(q)/A,on=0.;vec2 dir=q/max(length(q),1.);
  for(int i=0;i<6;i++){float a=an[i];if(a<0.)continue;float x=r-.3-a*1.15;on+=(exp(-pow(x/(.007+a*.01),2.))+.32*exp(min(x,0.)*(13.-a*3.))*step(x,0.))*exp(-a*1.5);}
  p-=dir*on*A*.045;q=p-C;r=length(q)/A; /* a onda entorta o céu por onde passa */
  vec2 z=mat2(.8,.6,-.6,.8)*p/900.;float f1=fb(z*2.+t*.014),f2=fb(mat2(.6,.8,-.8,.6)*z*3.1+f1*2.2-t*.02);
  vec3 k=vec3(.0015,.002,.007)+vec3(.05,.03,.2)*pow(f1,4.)*.6+cor*pow(f2,4.)*(.15+.5*vida)*exp(-r*.8)*.75;
  k+=est(p,46.,.30)+est(p+300.,19.,.16)*.5+est(p+90.,120.,.34)*1.2;
  k*=1.-smoothstep(0.,.75,sai);
  /* a roda de Cellarius: o zodíaco gira para um lado, as órbitas para o outro */
  {vec2 d=q/(A*rr);float m=length(d);if(m<1.&&m>.3){float w=m>.775?t*.05:-t*.08,c=cos(w),s=sin(w);vec2 u=mat2(c,-s,s,c)*d*.5+.5;
    float va=pow(.5+.5*sin(atan(d.y,d.x)*2.-t*.7+m*4.),4.);
    k+=mix(cor,vec3(1.,.6,.22),.35)*rod*(texture(tC,u).r*(.5+va*.9+on*2.5+pul*.5)+bril(tC,u)*.12)*smoothstep(.36,.62,m);}}
  float dep=cla<0.?0.:1.;
  float raio=pow(n(dir*4.+vec2(40.,t*.22))*.55+n(dir*11.+vec2(90.,t*.35))*.45,3.6)*1.7;
  k+=cor*raio*exp(-r*1.25)*(pul*.55+dep*exp(-cla*.75)*2.6+dep*.06)*vida*(1.-sai);
  k+=cor*(exp(-r*r*6.)*(.03+.17*pul)+exp(-r*2.6)*(.015+.09*pul))*vida*(1.-sai*.6);
  k+=mix(cor,vec3(1.),.5)*dep*exp(-cla*3.8)*(exp(-r*1.7)*1.15+.05);
  k+=mix(cor,vec3(1.),.12)*on*.95*(.4+vida*.6);
  /* o sigilo: traço no vermelho, o de dentro no verde */
  vec2 g2=q/(A/.62)+.5+(vec2(n(q/A*9.+t*.6),n(q/A*9.-t*.5+7.))-.5)*.006*(.3+agi);
  if(all(greaterThan(g2,vec2(0.)))&&all(lessThan(g2,vec2(1.)))){
    float alt=.5-q.y/A,s=texture(tS,g2).r,d=texture(tS,g2).g;
    float gl=textureLod(tS,g2,2.5).r*.5+textureLod(tS,g2,4.).r*.7+textureLod(tS,g2,5.5).r*.8,gd=textureLod(tS,g2,4.5).g;
    float v=alt+(n(g2*16.+t*.4)-.5)*.12,lit=smoothstep(ac,ac-.05,v)*step(.001,ac),fio=exp(-abs(v-ac+.02)*34.)*step(.02,ac)*step(ac,1.1);
    k*=1.-(s*.6+d*.62)*(1.-sai); /* por dentro, vidro escuro: a luz que entra aparece */
    k+=vec3(.19,.21,.29)*(s*.8+gl*.08)*(1.-lit)*(1.-sai);
    k+=(cor*(s*(.75+pul*1.3)+gl*(.24+pul*.75))+vec3(1.,.93,.8)*s*pul*.55)*lit*vida;
    k+=mix(cor,vec3(1.),.6)*(s*2.4+gl*.7)*fio;
    float x=q.x/A,on2=(sin(x*17.+t*2.6)*.5+sin(x*33.-t*3.7)*.3)*.011*(.35+agi)+(n(vec2(x*8.,t*1.1))-.5)*.034*agi;
    float lv=.2+.82*ch+on2,den=smoothstep(lv+.003,lv-.003,alt)*step(.004,ch),fundo=clamp((lv-alt)*2.6,0.,1.);
    float cau=fb(g2*vec2(26.,18.)+vec2(sin(t*.3)*.4,-t*(.3+agi*.7)));
    k+=cor*d*den*(.27+.66*pow(cau,2.4)*(1.+agi)+.18*pul+.16*(1.-fundo));
    k+=mix(cor,vec3(1.),.65)*d*exp(-abs(alt-lv)*130.)*(.45+agi*1.3)*step(.004,ch);
    k+=cor*gd*smoothstep(lv+.05,lv-.1,alt)*(.10+.2*agi+.12*pul)*step(.004,ch);}
  vec2 vv=gl_FragCoord.xy/(S*D)-.5;k*=1.-dot(vv,vv)*.7*(1.-sai);
  k*=1.-smoothstep(.93,1.,sai);
  k=pow(1.-exp(-k*1.5),vec3(1./2.05));k+=(h(gl_FragCoord.xy+fract(t))-.5)*.02*(1.-sai);
  o=vec4(max(k,0.),1.-smoothstep(.1,.85,sai));}`;

// Centelhas: metade é puxada para o sigilo entre as batidas; a outra metade voa no clarão.
const CENTELHA_V = `layout(location=0) in vec4 a;uniform vec2 S,C;uniform float D,t,A,cla,puxa,sai;out float k;void main(){
  float r,an=a.x*6.28318;vec2 p;
  if(a.w<.55){float q=fract(a.y+t*(.16+.22*a.z));r=.12+pow(1.-q,1.6)*(1.1+a.z*.6);an+=q*q*2.4;p=C+vec2(cos(an),sin(an))*r*A;k=puxa*smoothstep(0.,.25,q)*(1.-pow(q,6.))*.75;}
  else{float e=max(cla,0.);r=.2+(1.-exp(-e*(1.1+a.z*1.4)))*(.35+a.y*1.5);an+=e*.12*(a.z-.5);p=C+vec2(cos(an),sin(an))*r*A;p.y+=e*e*3.-e*14.*a.z+sin(e*2.+a.x*40.)*5.;k=step(0.,cla)*exp(-e*(.45+a.z*.5))*(.6+.4*sin(e*9.+a.x*90.));}
  k*=1.-sai;gl_Position=vec4(p.x/S.x*2.-1.,1.-p.y/S.y*2.,0.,1.);gl_PointSize=k<.004?0.:(2.5+fract(a.w*37.)*fract(a.z*17.)*13.)*D;}`;
const CENTELHA_F = `in float k;uniform vec3 cor;out vec4 o;void main(){float d=length(gl_PointCoord-.5)*2.,g=pow(max(0.,1.-d),2.4)*k;o=vec4(cor*g*1.2+vec3(1.,.9,.75)*pow(g,3.)*.9,0.);}`;

const N = 900, PROPORCAO = 511 / 728, VOO = 1500, QUADRO_FINAL = 14;

/** @param {string} src @returns {Promise<HTMLImageElement>} */
const imagem = (src) => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = erro; i.src = src; });

/** O sigilo numa textura quadrada: o traço no vermelho e as partes fechadas no verde, com folga para o brilho. */
async function pintarTextura() {
  const [traco, dentro] = await Promise.all([imagem("img/sigilo.png"), imagem("img/ceu/sigilo-dentro.png")]);
  const L = 1024, h = Math.round(L * .62), w = Math.round(h * PROPORCAO), c = document.createElement("canvas"), x = c.getContext("2d");
  c.width = c.height = L;
  x.fillStyle = "#000"; x.fillRect(0, 0, L, L);
  x.globalCompositeOperation = "lighter";
  for (const [img, cor] of /** @type {[HTMLImageElement, string][]} */ ([[traco, "#f00"], [dentro, "#0f0"]])) {
    const m = document.createElement("canvas"), y = m.getContext("2d");
    m.width = w; m.height = h;
    y.drawImage(img, 0, 0, w, h);
    y.globalCompositeOperation = "source-in"; y.fillStyle = cor; y.fillRect(0, 0, w, h);
    x.drawImage(m, (L - w) / 2, (L - h) / 2);
  }
  return c;
}

/**
 * Desenha a cena. Devolve o que a janela usa, ou null quando não há WebGL 2.
 * @param {HTMLCanvasElement} tela @param {import("./passagem.js").Passagem} p @param {boolean} parada
 */
async function montarCena(tela, p, parada) {
  const g = tela.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!g) return null;
  const [sig, roda] = await Promise.all([pintarTextura(), imagem("img/ceu/cellarius.webp")]);
  const fundo = compilar(g, VERTICE, CENA), pontos = compilar(g, CENTELHA_V, CENTELHA_F), plano = cobertura(g), graos = g.createVertexArray();
  g.bindVertexArray(graos);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array(N * 4).map(() => Math.random()), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);
  [sig, roda].forEach((img, i) => {
    g.activeTexture(g.TEXTURE0 + i);
    g.bindTexture(g.TEXTURE_2D, g.createTexture());
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  });

  let W = 1, H = 1, D = 1, qualidade = 1, T = parada ? QUADRO_FINAL : 0, antes = 0, vivo = true, soma = 0, quadros = 0;
  /** @type {{ ini: number, x: number, y: number, alto: number, roda: number, fim: () => void } | null} */
  let voo = null;
  const medir = () => {
    W = innerWidth; H = innerHeight;
    D = Math.min(devicePixelRatio || 1, 1.5) * qualidade;
    tela.width = Math.max(1, Math.round(W * D)); tela.height = Math.max(1, Math.round(H * D));
    tela.style.width = `${W}px`; tela.style.height = `${H}px`;
    if (parada) desenhar();
  };

  function desenhar() {
    const c = quadroDaPassagem(T, p), k = voo ? Math.min(1, (performance.now() - voo.ini) / VOO) : 0, e = k * k * (3 - 2 * k);
    const deitado = H < 480, meia = H * (deitado ? .33 : .41); // no celular deitado, o texto precisa de mais espaço
    const base = Math.min(H * (deitado ? .5 : .47), W * .82 / PROPORCAO), ir = (a, b) => a + (b - a) * e;
    const A = voo ? base * c.tamanho * (voo.alto / base) ** e : base * c.tamanho;
    const x = voo ? ir(W / 2, voo.x) : W / 2, y = voo ? ir(meia, voo.y) : meia;
    g.viewport(0, 0, tela.width, tela.height);
    for (const prog of [fundo, pontos]) {
      g.useProgram(prog.p);
      g.uniform2f(prog.u("S"), W, H); g.uniform2f(prog.u("C"), x, y); g.uniform3f(prog.u("cor"), c.cor[0], c.cor[1], c.cor[2]);
      for (const [nome, v] of /** @type {[string, number][]} */ ([
        ["D", D], ["t", 30 + T], ["A", A], ["ac", c.aceso], ["ch", c.cheio], ["pul", c.pulso], ["cla", c.clarao], ["vida", c.vida], ["agi", c.agito],
        ["rod", c.roda + k * .5], ["rr", voo ? ir(c.abre, voo.roda / voo.alto) : c.abre], ["sai", k], ["puxa", c.puxa],
      ])) g.uniform1f(prog.u(nome), v);
    }
    g.useProgram(fundo.p);
    g.uniform1fv(fundo.u("an"), new Float32Array(6).map((_, i) => c.aneis[i] ?? -1));
    g.uniform1i(fundo.u("tS"), 0); g.uniform1i(fundo.u("tC"), 1);
    g.disable(g.BLEND);
    g.bindVertexArray(plano);
    g.drawArrays(g.TRIANGLES, 0, 3);
    g.enable(g.BLEND);
    g.blendFunc(g.ONE, g.ONE);
    g.useProgram(pontos.p);
    g.bindVertexArray(graos);
    g.drawArrays(g.POINTS, 0, N);
    if (voo && k >= 1) { const { fim } = voo; voo = null; fim(); }
  }

  /** @param {number} ms */
  function quadro(ms) {
    if (!vivo) return;
    requestAnimationFrame(quadro);
    const dt = Math.min(.1, Math.max(0, ms / 1000 - antes));
    antes = ms / 1000;
    if (document.hidden) return;
    T += dt;
    desenhar();
    // Aparelho lento: baixa a resolução; a cena anda pelo relógio e não fica mais longa.
    soma += dt;
    if (++quadros === 40) { if (soma / 40 > .028 && qualidade > .45) { qualidade *= .75; medir(); } soma = quadros = 0; }
  }
  addEventListener("resize", medir);
  medir();
  if (!parada) requestAnimationFrame((ms) => { antes = ms / 1000; quadro(ms); });
  return {
    tempo: () => T,
    /** Leva o sigilo até o selo da página. @param {DOMRect} r @returns {Promise<void>} */
    voar: (r) => new Promise((fim) => {
      voo = { ini: performance.now(), x: r.left + r.width / 2, y: r.top + r.height / 2, alto: r.width * 350 / 1536, roda: r.width / 2 * 1.46, fim: () => fim() };
    }),
    fim() { vivo = false; removeEventListener("resize", medir); g.getExtension("WEBGL_lose_context")?.loseContext(); },
  };
}

/**
 * Mostra a cena e espera a pessoa entrar (ou pular). Ao terminar, o Início está no lugar, com o selo aceso.
 * @param {import("./passagem.js").Passagem} p @param {{ titulo: string, linha: string, botao: string }} texto
 * @param {{ pagina: HTMLElement, vista: () => void }} opcoes `vista` é chamada uma vez, quando a cena já valeu
 * @returns {Promise<void>}
 */
export async function viverPassagem(p, texto, { pagina, vista }) {
  const parada = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const tela = el("canvas", { class: "passagem-tela", "aria-hidden": "true" });
  const entrar = el("button", { type: "button", class: "btn" }, texto.botao, icon("seta", "16"));
  const pular = el("button", { type: "button", class: "link passagem-pular" }, "Pular");
  const dlg = /** @type {HTMLDialogElement} */ (el("dialog", { class: "passagem", tabindex: "-1", "aria-labelledby": "t-passagem", "aria-describedby": "d-passagem" },
    tela,
    el("div", { class: "passagem-texto" },
      el("h2", { id: "t-passagem" }, texto.titulo),
      el("p", { id: "d-passagem" }, texto.linha),
      entrar),
    pular));
  let valeu = false;
  const contar = () => { if (!valeu) { valeu = true; vista(); } };
  const revelar = () => { contar(); dlg.classList.add("passagem-pronta"); pular.remove(); };
  document.body.append(dlg);
  document.documentElement.classList.add("em-passagem"); // a página não rola por baixo
  ceu.pausa = true;
  dlg.showModal();
  dlg.focus();

  /** @type {Awaited<ReturnType<typeof montarCena>>} */
  let cena = null;
  try { cena = await montarCena(tela, p, parada); } catch (err) { console.error("passagem:", err); }
  if (!cena) {
    tela.replaceWith(el("div", { class: "passagem-simples", style: `--de:${p.de * 100}%;--para:${p.para * 100}%`, "aria-hidden": "true" }, sigilo(300), sigilo(300, { classe: "passagem-luz" })));
  }
  dlg.classList.add("passagem-viva");
  await new Promise((sair) => {
    entrar.addEventListener("click", sair);
    pular.addEventListener("click", sair);
    dlg.addEventListener("cancel", (e) => { e.preventDefault(); sair(null); });
    dlg.addEventListener("close", sair);
    tela.addEventListener("webglcontextlost", sair);
    if (parada || !cena) { setTimeout(revelar, parada ? 0 : 4200); return; }
    const espera = setInterval(() => { if (cena.tempo() >= TITULO) { clearInterval(espera); revelar(); } }, 100);
  });
  contar();

  // A saída: o sigilo voa até o selo do Início, e a página clareia por baixo.
  dlg.classList.add("passagem-saindo");
  document.documentElement.classList.remove("em-passagem");
  ceu.pausa = false;
  const alvo = /** @type {HTMLElement | null} */ (document.querySelector('[data-ceu="selo"]'));
  if (alvo && (alvo.getBoundingClientRect().bottom > innerHeight || alvo.getBoundingClientRect().top < 0)) alvo.scrollIntoView({ block: "center", behavior: "instant" });
  if (cena && !parada && alvo && ceu.vivo) {
    ceu.espera = true; // o selo da página só acende quando o sigilo pousa
    pagina.animate([{ opacity: 0 }, { opacity: 0, offset: .35 }, { opacity: 1 }], { duration: VOO, easing: "ease-out" });
    await Promise.race([cena.voar(alvo.getBoundingClientRect()), new Promise((ok) => setTimeout(ok, VOO + 1500))]);
    ceu.espera = false;
    ceu.acender();
  } else {
    await dlg.animate([{ opacity: 1 }, { opacity: 0 }], { duration: parada ? 250 : 500, fill: "forwards" }).finished.catch(() => {});
  }
  dlg.close();
  dlg.remove();
  cena?.fim();
}
