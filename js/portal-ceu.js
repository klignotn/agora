// @ts-check
// O céu do Início: fundo desenhado em WebGL, atrás da página (que continua HTML comum por cima).
// Estrelas, a Lua na fase de hoje, as gravuras de Fludd (1617) e Cellarius (1660) em linhas de ouro e o
// selo, que ganha luz a cada tarefa do ofício. É só aparência: não cria botão, texto nem função. As
// peças seguem elementos da página marcados com data-ceu ("selo", "texto", "lado", "lua", "horizonte").
// Sem WebGL 2, nada disso aparece e o portal fica como sempre foi. Com pouco movimento ou economia de
// dados no sistema, ou em aparelho lento, o céu fica parado e só se refaz ao rolar.

/** Os sinais dos planetas em traço (24 x 24), na ordem da escada: da Lua a Saturno. */
const TRACOS = [
  "M15 3a9 9 0 1 0 0 18a11 11 0 0 1 0-18z",
  "M12 8.5a4 4 0 1 0 .01 0M8 3a4 4 0 0 0 8 0M12 16.5v6M9 19.5h6",
  "M12 3a5 5 0 1 0 .01 0M12 13v9M8 17.5h8",
  "M12 3a9 9 0 1 0 .01 0M12 11.2a.8 .8 0 1 0 .01 0",
  "M10 9a6 6 0 1 0 .01 0M14.4 10.6L21 4M15.5 4H21v5.5",
  "M5 7c1-5 8-5 8 1c0 4-4 7-8 8h15M16 3v18",
  "M8 2v13M5 6h7M8 11c3-4 9-3 9 2c0 4-4 4-3 7c.4 1.4 2 1.5 3 .5",
];

const MES = 29.530588853; // lunação média; mesma referência de faseDaLua() em horas.js
export const RUIDO = `float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+17.;a*=.5;}return s;}`;
export const VERTICE = "layout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
// k é a cor em luz; no fim vira tela. p.y cresce para baixo, em px da janela, como no CSS.
const CEU = `uniform vec2 S,M;uniform float D,t,rol,des,fase,hor,pul,ver;uniform vec3 selo,lua,luz,lado;uniform float nasce,desperto;uniform vec4 txt,cam;uniform float zum;uniform float ac[7];uniform sampler2D tS,tF,tC;out vec4 o;${RUIDO}
vec3 est(vec2 p,float e,float den){
  vec2 g=p/e,i=floor(g),f=fract(g)-.5;float r=h(i),r2=h(i+7.7);
  if(r>den)return vec3(0.);
  vec2 c=(vec2(r2,h(i+3.1))-.5)*.7;float d=length(f-c)*e,b=pow(h(i+11.),6.);float k=(.35+.65*sin(t*(.5+r2*1.8)+r2*60.)*.5+.3)*(exp(-d*d*1.1)*(.5+b*1.6)+exp(-d*.55)*b*.45);return mix(vec3(.7,.82,1.),vec3(1.,.82,.6),step(.8,r2))*k;}
float bril(sampler2D m,vec2 u){return textureLod(m,u,3.).r*.35+textureLod(m,u,4.5).r*.5+textureLod(m,u,6.).r*.55;}
float gira(sampler2D m,vec2 d,float w,out float g){
  float c=cos(w),s=sin(w);
  vec2 u=mat2(c,-s,s,c)*d*.5+.5;g=bril(m,u);return texture(m,u).r;}
/* Cellarius: o zodíaco gira para um lado, as órbitas para o outro */
vec3 cel(vec2 p,vec2 ct,float Z,float dentro,float mou){
  vec2 d=(p-ct)/Z;float r=length(d);
  if(r>=1.||r<dentro)return vec3(0.);float g,l=gira(tC,d,r>.775?t*.022:-t*.034,g);
 float va=pow(.5+.5*sin(atan(d.y,d.x)*2.-t*.5+r*4.),5.);return vec3(1.,.60,.22)*(l*(.44+va*.75+mou*1.2)+g*.10);}
void main(){
  vec2 p=cam.xy+(vec2(gl_FragCoord.x,S.y*D-gl_FragCoord.y)/D-cam.zw)/zum;float mol=0.,prof=0.;
 if(p.y>hor){prof=p.y-hor;mol=1.;float a=6./(prof+14.);p.y=hor-prof*1.25;float y=log(prof+12.)*9.;float am=3.+prof*.075;p.x+=(n(vec2(p.x*.006,y*1.6-t*.8))-.5)*am*1.9+(n(vec2(p.x*.018+t*.15,y*4.2-t*1.6))-.5)*am*1.5;p.y+=(n(vec2(p.x*.010-t*.12,y*2.6-t*.9))-.5)*am*1.3;}
 vec2 pe=cam.xy+(p-cam.xy)*pow(zum,.6);/* as estrelas, mais longe, crescem menos no mergulho */
 vec2 q=pe+vec2(0.,rol*.35);float e=max(S.x,S.y);
  vec2 z=q/900.;
 float a=fb(z*1.7+t*.008),b=fb(z*2.6+a*2.2-t*.012),c=fb(z*1.1+vec2(9.,3.)+b*.8);
 vec3 k=vec3(.004,.006,.017)+vec3(.10,.055,.26)*pow(b,4.)*.95+vec3(.015,.10,.17)*pow(a,4.)*.95+vec3(.20,.05,.07)*pow(c,6.)*.8;
 k+=est(q,46.,.30)+est(q*1.0+300.,19.,.16)*.5+est((pe+vec2(0.,rol*.16))+90.,120.,.34)*1.25;
 float mou=exp(-length(p-M)/170.);
  k+=vec3(.022,.024,.06)*mou*(1.-mol);
 vec3 ouro=vec3(1.,.60,.22);float A;
 /* faixa do zodíaco em volta do selo */
 {vec2 dt=max(max(txt.xy-p,p-txt.zw),0.);float fora=mix(.07,1.,smoothstep(0.,80.,length(dt)));
  if(selo.z>0.)k+=cel(p,selo.xy,selo.z*1.46,.765,mou)*smoothstep(0.,.5,des-.45)*fora*(1.-mol);}
 /* ao lado das leituras, em azul, quase fora da tela */
 if(lado.z>1.){
  vec3 c=cel(p,lado.xy,lado.z,0.,mou);
  k+=vec3(.26,.42,1.)*c.r*.13;}
 /* a roda que nasce do horizonte */
 if(nasce>1.){
  k+=cel(p,vec2(S.x*.5,hor),nasce,0.,mou*.6)*1.05;float d=length(p-vec2(S.x*.5,hor))/nasce;
  k+=vec3(1.,.5,.16)*exp(-d*3.2)*.16;}
 /* o selo: R anéis e dias, G heptagrama e planetas, B sigilo */
 if(selo.z>0.){
  vec2 d=(p-selo.xy)/selo.z;float r=length(d);
  if(r<1.7){
  vec2 w=vec2(n(d*9.+t*.4)-.5,n(d*9.-t*.35+7.)-.5)*.006;
  vec2 u=(d+w)*.5+.5;float an=fract(atan(d.x,-d.y)/6.28318+1.);
  vec3 l=vec3(0.),g=vec3(0.);
  if(r<1.12){l=texture(tS,u).rgb;g=(textureLod(tS,u,2.6).rgb*.55+textureLod(tS,u,4.2).rgb*.75+textureLod(tS,u,5.4).rgb*.6)*smoothstep(1.06,.95,r);l*=step(r,1.);}
  float cx=des*1.25;
  vec3 on=vec3(smoothstep(cx,cx-.06,an),smoothstep(cx-.12,cx-.2,an),smoothstep(.75,1.,des));float pt=exp(-abs(an-cx)*60.)*step(des,.99);
  float vai=pow(.5+.5*sin(atan(d.y,d.x)*2.-t*.55),6.);
  vec3 f=(.42+vec3(1.15,1.15,1.25)*luz)*(.85+.3*fb(d*5.+t*.25)+vai*.45);f.b=mix(.16,f.b+.55+.18*sin(t*1.1),desperto);f+=pul*1.3;
  vec3 I=(l*1.05+g*.62)*f*on;float s=I.r+I.g+I.b+(l.r+l.g)*pt*4.+(l.r+l.g+l.b)*mou*.8*des;
  vec3 s3=ouro*s;s3+=vec3(1.,.85,.6)*pow(max(0.,s-.75),1.5)*.5;
  for(int i=0;i<7;i++){
  float B=float(i)/7.*6.28318;
  vec2 c2=vec2(sin(B),-cos(B))*.7734;float dd=length(d-c2);s3+=ac[i]*des*(vec3(.6,.8,1.)*(l.g+g.g*.6)*exp(-dd*dd*70.)*2.2+vec3(.25,.4,.9)*exp(-dd*7.)*.30);}
  s3+=ouro*(exp(-r*r*7.)*.10*(1.+luz.b*1.6)+exp(-r*2.6)*.05*smoothstep(1.7,1.,r)*(luz.r+luz.g+luz.b))*des*(.9+.1*sin(t*.9));
  s3+=ouro*pul*exp(-pow((r-(1.-pul)*1.6)/.05,2.))*.7;
  k=k*(1.-smoothstep(1.02,.9,r)*.45)+s3*mix(1.,.6,mol);}}
 /* lua e a gravura de Fludd */
 if(lua.z>1.)k+=cel(p,lua.xy,lua.z*1.27,.765,mou)*smoothstep(.55,1.,ver);
 if(lua.z>1.){
  vec2 d=p-lua.xy;float r=length(d)/lua.z;
  if(r<1.9){
  vec2 u=d/lua.z*.5+.5;float L=lua.z*.40,rl=length(d)/L;
  if(rl<1.){
  vec2 v=d/L;v.y=-v.y;float zz=sqrt(1.-rl*rl);
  vec3 li=normalize(vec3(sin(fase),.05,-cos(fase)));float cl=smoothstep(-.06,.32,dot(vec3(v,zz),li));
  vec2 g=v/(1.+zz*.6);float mar=smoothstep(.42,.62,fb(g*2.3+4.)),cr=fb(g*9.),c2=fb(g*22.);float al=1.02-.44*mar+.55*(cr-.5)+.4*(c2-.5);
   k=mix(k,vec3(.78,.86,1.)*al*al*(cl*.62+.012)*(.45+.55*zz),smoothstep(1.,.985,rl));}
  k+=vec3(.42,.56,1.)*(exp(-max(0.,rl-1.)*2.6)*.26+exp(-max(0.,rl-1.)*.9)*.10)*step(1.,rl)*smoothstep(1.9,1.1,r);
  if(r<1.){
  float f=ver*1.3,on=smoothstep(f,f-.2,r),l=texture(tF,u).r,ba=exp(-pow((r-f+.05)/.05,2.))*step(ver,.99),va=pow(.5+.5*sin(atan(d.y,d.x)-t*.35+r*3.),6.);
   k+=ouro*(l*on*(.40+va*.8+mou*1.3+.5*pow(.5+.5*sin(r*9.-t*.8),10.))*smoothstep(.395,.41,r)+l*ba*3.+bril(tF,u)*.12*on*smoothstep(.38,.5,r));}}}
 if(mol>0.){k*=.60*exp(-prof*.0016);
  k+=vec3(.004,.007,.020)*smoothstep(0.,60.,prof);
  k+=vec3(1.,.72,.4)*exp(-prof*.5)*.07*exp(-pow((p.x-S.x*.5)/(nasce*1.1),2.));}
 vec2 vv=gl_FragCoord.xy/(S*D)-.5;
  k*=1.-dot(vv,vv)*.55;
  k=1.-exp(-k*1.55);
  k=pow(k,vec3(1./2.05));
  k+=(h(gl_FragCoord.xy+fract(t))-.5)*.02;o=vec4(k,1.);}`;
const BRASA_V = `layout(location=0) in vec4 a;uniform vec2 S;uniform vec4 de;uniform vec2 pa;uniform float t,ini,D;out float k;void main(){
  float q=clamp((t-ini-a.z*1.3)/2.6,0.,1.);
  vec2 o=de.xy+de.zw*a.xy;float e=q*q*(3.-2.*q);
  vec2 p=mix(o,pa,e);p+=vec2(sin(q*8.+a.w*9.)*46.,-sin(q*3.14)*150.+cos(q*6.+a.w*20.)*26.)*sin(q*3.14);
  k=step(.001,q)*step(q,.999)*(1.-q*.4);gl_Position=vec4(p.x/S.x*2.-1.,1.-p.y/S.y*2.,0.,1.);gl_PointSize=(4.+a.w*13.)*D;}`;
const BRASA_F = `in float k;out vec4 o;void main(){
  float d=length(gl_PointCoord-.5)*2.;float g=pow(max(0.,1.-d),2.4)*k;o=vec4(vec3(1.,.52,.16)*g*1.3+vec3(1.,.85,.6)*pow(g,4.),0.);}`;
const QUEIMA = `uniform sampler2D m;uniform vec2 S;uniform float q,t;out vec4 o;${RUIDO}void main(){
  vec2 v=gl_FragCoord.xy/S;v.y=1.-v.y;
  vec4 p=texture(m,v);
  if(q<=0.){o=p;return;}vec2 w=v*S/max(S.x,S.y);float r=fb(w*9.+3.)*.6+length(v-vec2(.5,.55))*.55,x=q*1.35-.1-r;float m0=smoothstep(.012,-.012,x),b=exp(-abs(x)*60.)*step(q,.995),c=smoothstep(-.18,0.,x);
  vec3 k=p.rgb*m0*(1.-c*.9);float a=p.a*m0;
  k+=(vec3(1.,.36,.06)*b*1.2+vec3(1.,.8,.4)*b*b)*step(.01,p.a);o=vec4(k,max(a,b*.8*step(.01,p.a)));}`;

/** @param {WebGL2RenderingContext} g */
export function compilar(g, vs, fs) {
  const p = g.createProgram();
  for (const [tipo, fonte] of /** @type {[number, string][]} */ ([[g.VERTEX_SHADER, vs], [g.FRAGMENT_SHADER, fs]])) {
    const s = g.createShader(tipo);
    g.shaderSource(s, `#version 300 es\nprecision highp float;\n${fonte}`);
    g.compileShader(s);
    if (!g.getShaderParameter(s, g.COMPILE_STATUS)) throw new Error(g.getShaderInfoLog(s));
    g.attachShader(p, s);
  }
  g.linkProgram(p);
  if (!g.getProgramParameter(p, g.LINK_STATUS)) throw new Error(g.getProgramInfoLog(p));
  /** @type {Record<string, WebGLUniformLocation>} */
  const cache = {};
  return { p, u: (nome) => (cache[nome] ??= g.getUniformLocation(p, nome)) };
}

/** Um triângulo que cobre a tela toda. @param {WebGL2RenderingContext} g */
export function cobertura(g) {
  const v = g.createVertexArray();
  g.bindVertexArray(v);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0);
  return v;
}

/** O desenho do selo: anéis e mansões no vermelho, heptagrama e planetas no verde, sigilo no azul (com as partes de dentro acesas até `cheio`). */
function desenharSelo(tela, mansoes, hoje, sig, dentro, cheio) {
  const x = tela.getContext("2d"), W = tela.width, m = W / 2, volta = Math.PI * 2;
  x.globalCompositeOperation = "source-over";
  x.fillStyle = "#000";
  x.fillRect(0, 0, W, W);
  x.globalCompositeOperation = "lighter";
  x.lineCap = x.lineJoin = "round";
  const cor = (c) => { x.strokeStyle = x.fillStyle = c; };
  const circulo = (cx, cy, r, l, cheio = false) => { x.lineWidth = l; x.beginPath(); x.arc(cx, cy, r, 0, volta); if (cheio) x.fill(); else x.stroke(); };
  cor("#f00");
  circulo(m, m, 750, 5); circulo(m, m, 736, 2); circulo(m, m, 668, 3.5);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * volta - Math.PI / 2, px = m + Math.cos(a) * 702, py = m + Math.sin(a) * 702;
    const estado = mansoes?.[i]?.state;
    circulo(px, py, 16, 2.6, estado === "ouro");
    if (estado === "prata") circulo(px, py, 8, 2.6, true); // dia recuperado: acesa pela metade
    if (hoje === i + 1) { circulo(px, py, 25, 2.6); if (estado !== "ouro") circulo(px, py, 6, 1, true); }
  }
  cor("#0f0");
  circulo(m, m, 520, 3.5); circulo(m, m, 508, 1.6); circulo(m, m, 214, 3.5);
  const ponta = (i) => { const a = (i / 7) * volta - Math.PI / 2; return [Math.cos(a), Math.sin(a)]; };
  x.save();
  x.beginPath(); x.rect(0, 0, W, W); x.moveTo(m + 212, m); x.arc(m, m, 212, 0, volta, true); x.clip();
  for (const [salto, l] of [[3, 4], [2, 1.6]]) {
    x.lineWidth = l;
    x.beginPath();
    for (let i = 0; i <= 7; i++) { const v = ponta((i * salto) % 7); x[i ? "lineTo" : "moveTo"](m + v[0] * 508, m + v[1] * 508); }
    x.stroke();
  }
  x.restore();
  TRACOS.forEach((traco, i) => {
    const v = ponta(i), cx = m + v[0] * 594, cy = m + v[1] * 594;
    circulo(cx, cy, 50, 2.8);
    x.save(); x.translate(cx - 28, cy - 28); x.scale(56 / 24, 56 / 24); x.lineWidth = 2.2; x.stroke(new Path2D(traco)); x.restore();
  });
  for (const [img, topo, cor] of [[sig, 0, "#00f"], [dentro, cheio ? 1 - nivelDoSigilo(cheio) : 1, "#00002e"]]) {
    if (!img || topo >= 1) continue;
    const c = document.createElement("canvas"), h = 350, l = (h * img.naturalWidth) / img.naturalHeight, y = c.getContext("2d");
    c.width = l; c.height = h;
    y.drawImage(img, 0, 0, l, h);
    y.globalCompositeOperation = "source-in"; y.fillStyle = cor; y.fillRect(0, h * topo, l, h);
    if (topo) { y.globalCompositeOperation = "destination-in"; y.fillRect(0, h * topo, l, h); }
    x.drawImage(c, m - l / 2, m - h / 2);
  }
}

/** Até que altura do desenho (0 a 1) vai a luz de dentro do sigilo; as partes fechadas começam perto de .2. @param {number} cheio 0 a 1 */
export const nivelDoSigilo = (cheio) => .2 + .82 * cheio;

const poucoMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches || Boolean(/** @type {any} */ (navigator).connection?.saveData);

/** O que a página usa. Tudo é seguro de chamar mesmo sem WebGL. */
export const ceu = {
  vivo: false,
  parado: poucoMovimento(),
  /** Nada se desenha enquanto outra cena cobre a página (portal-passagem.js). */
  pausa: false,
  /** O selo fica apagado até acender() (o sigilo ainda está voando para ele). */
  espera: false,
  acender() {},
  /** @param {{ luz?: boolean[], mansoes?: any[] | null, hoje?: number | null, planeta?: number, desperto?: boolean, cheio?: number }} _e */
  estado(_e) {},
  /** Brasas que saem de um retângulo (da janela) e sobem até o selo. @param {DOMRect} _r */
  brasas(_r) {},
  /** A câmera entra pelo selo ("ida") ou chega ao destino ("volta"). @param {"ida" | "volta"} _fase @param {number} _ms */
  camera(_fase, _ms) {},
};

/** Cria o céu atrás da página. Chame uma vez. */
export function iniciarCeu() {
  const tela = document.createElement("canvas");
  tela.className = "ceu-fundo";
  tela.setAttribute("aria-hidden", "true");
  const g = tela.getContext("webgl2", { alpha: false, antialias: false });
  if (!g) return;
  try { montar(tela, g); } catch (err) { console.error("céu:", err); }
}

/** @param {HTMLCanvasElement} tela @param {WebGL2RenderingContext} g */
function montar(tela, g) {
  const fundo = compilar(g, VERTICE, CEU), brasa = compilar(g, BRASA_V, BRASA_F);
  const plano = cobertura(g), graos = g.createVertexArray(), N = 260;
  g.bindVertexArray(graos);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array(N * 4).map((_, i) => i % 4 < 2 ? Math.random() - .5 : i % 4 === 3 ? Math.random() ** 3 : Math.random()), g.STATIC_DRAW);
  g.enableVertexAttribArray(0);
  g.vertexAttribPointer(0, 4, g.FLOAT, false, 0, 0);

  const texturas = [0, 1, 2].map(() => {
    const t = g.createTexture();
    g.bindTexture(g.TEXTURE_2D, t);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    return t;
  });
  let suja = true;
  const enviar = (i, imagem) => {
    g.bindTexture(g.TEXTURE_2D, texturas[i]);
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, imagem);
    g.generateMipmap(g.TEXTURE_2D);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
    g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
    suja = true;
  };
  const carregar = (src, fn) => { const i = new Image(); i.onload = () => fn(i); i.src = src; };
  carregar("img/ceu/cellarius.webp", (i) => enviar(2, i));
  let fludd = false; // só desce quando a Lua está perto de aparecer

  const desenho = document.createElement("canvas");
  desenho.width = desenho.height = 1536;
  const est = { luz: [0, 0, 0], mansoes: null, hoje: null, planeta: -1, desperto: 1, cheio: 0 };
  /** @type {HTMLImageElement | null} */
  let sig = null, dentro = null;
  let assinatura = "";
  const refazerSelo = () => {
    const nova = JSON.stringify([est.mansoes?.map((m) => m.state), est.hoje, est.cheio, Boolean(sig), Boolean(dentro)]);
    if (nova === assinatura) return;
    assinatura = nova;
    desenharSelo(desenho, est.mansoes, est.hoje, sig, dentro, est.cheio);
    enviar(0, desenho);
  };
  refazerSelo();
  carregar("img/sigilo.png", (i) => { sig = i; refazerSelo(); });
  carregar("img/ceu/sigilo-dentro.png", (i) => { dentro = i; refazerSelo(); });

  let W = 1, H = 1, D = 1, qualidade = 1, desenhado = 0, girada = 0, pulso = 0, inicioBrasas = -99, soma = 0, quadros = 0, antes = 0, relogio = 0;
  let de = [0, 0, 1, 1];
  const luz = [0, 0, 0], astros = new Float32Array(7), alvoMouse = [-999, -999], mouse = [-999, -999];
  const medir = () => {
    W = innerWidth; H = innerHeight;
    D = Math.min(devicePixelRatio || 1, 1.5) * qualidade;
    tela.width = Math.max(1, Math.round(W * D)); tela.height = Math.max(1, Math.round(H * D));
    suja = true;
  };
  addEventListener("resize", medir);
  addEventListener("scroll", () => { suja = true; }, { passive: true });
  addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { alvoMouse[0] = e.clientX; alvoMouse[1] = e.clientY; } }, { passive: true });
  medir();

  /** @type {{ fase: string, ini: number, ms: number, rects: Record<string, DOMRect | null> } | null} */
  let viagem = null;
  const medirCaixa = (nome) => document.querySelector(`[data-ceu="${nome}"]`)?.getBoundingClientRect() ?? null;
  // Na ida a página cresce junto; as peças do céu ficam presas onde estavam, e quem anda é a câmera.
  const caixa = (nome) => (viagem?.fase === "ida" ? viagem.rects[nome] : medirCaixa(nome));
  const meio = (r) => (r && r.width ? [r.left + r.width / 2, r.top + r.height / 2, r.width / 2] : [0, 0, 0]);

  function quadro(ms) {
    requestAnimationFrame(quadro);
    const dt = Math.min(.05, ms / 1000 - antes);
    antes = ms / 1000;
    if (document.hidden || ceu.pausa || document.body.classList.contains("lendo")) return;
    const parado = ceu.parado;
    const mudando = est.luz.some((v, i) => v !== luz[i]) || est.planeta >= 0 && astros[est.planeta] !== 1;
    if (parado && !suja && !mudando && !viagem) return;
    suja = false;
    if (!parado) relogio += dt;
    const ir = (v, a, k) => (parado || Math.abs(a - v) < .001 ? a : v + (a - v) * (1 - Math.exp(-dt * k)));
    const rSelo = caixa("selo"), rLua = caixa("lua"), rTexto = caixa("texto"), rLado = caixa("lado"), rHor = caixa("horizonte");
    const selo = meio(ceu.espera ? null : rSelo), lua = meio(rLua);
    if (rSelo && !ceu.espera && rSelo.top + rSelo.height * .4 < H) desenhado = parado ? 1 : Math.min(1, desenhado + dt / 2.8);
    if (rLua && rLua.top < H * 2.5 && !fludd) { fludd = true; carregar("img/ceu/fludd.webp", (i) => enviar(1, i)); }
    if (rLua && lua[1] < H * .95) girada = parado ? 1 : Math.min(1, girada + dt / 3);
    est.luz.forEach((v, i) => { luz[i] = ir(luz[i], v, 2.4); });
    for (let i = 0; i < 7; i++) astros[i] = ir(astros[i], i === est.planeta ? 1 : 0, 5);
    pulso = parado ? 0 : Math.max(0, pulso - dt / 1.5);
    for (const i of [0, 1]) mouse[i] = mouse[i] < -900 ? alvoMouse[i] : ir(mouse[i], alvoMouse[i], 7);
    let zum = 1, cam = [0, 0, 0, 0], abre = 0;
    if (viagem) {
      const k = Math.min(1, (performance.now() - viagem.ini) / viagem.ms);
      if (viagem.fase === "ida") {
        const e = k * k * (3 - 2 * k);
        zum = Math.exp(Math.log(16) * k * k); // acelera até atravessar o sigilo
        cam = [selo[0], selo[1], selo[0] + (W / 2 - selo[0]) * e, selo[1] + (H / 2 - selo[1]) * e];
        abre = e * 900; // o zodíaco deixa de se apagar perto do texto, que já sumiu
        tela.style.opacity = String(1 - Math.max(0, (k - .72) / .28));
      } else {
        const e = 1 - (1 - k) ** 3;
        zum = .55 + .45 * e;
        cam = [W / 2, H / 2, W / 2, H / 2];
        tela.style.opacity = String(Math.min(1, k * 2.2));
        if (k >= 1) { viagem = null; tela.style.opacity = ""; }
      }
    }
    const idade = ((((Date.now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % MES) + MES) % MES;

    g.viewport(0, 0, tela.width, tela.height);
    g.disable(g.BLEND);
    g.useProgram(fundo.p);
    g.bindVertexArray(plano);
    ["tS", "tF", "tC"].forEach((nome, i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, texturas[i]); g.uniform1i(fundo.u(nome), i); });
    g.activeTexture(g.TEXTURE0);
    g.uniform2f(fundo.u("S"), W, H);
    g.uniform2f(fundo.u("M"), mouse[0], mouse[1]);
    for (const [nome, v] of /** @type {[string, number][]} */ ([
      ["D", D], ["t", 20 + relogio], ["rol", scrollY], ["des", desenhado], ["fase", (idade / MES) * Math.PI * 2], ["pul", pulso], ["ver", girada],
      ["desperto", est.desperto], ["hor", rHor ? rHor.top + rHor.height * .62 : 1e6], ["nasce", rHor ? Math.min(400, W * .46) : 0],
    ])) g.uniform1f(fundo.u(nome), v);
    g.uniform3f(fundo.u("selo"), selo[0], selo[1], selo[2]);
    g.uniform3f(fundo.u("lua"), lua[0], lua[1], lua[2] * .76);
    g.uniform3f(fundo.u("lado"), W * 1.02, rLado ? rLado.top + Math.min(rLado.height * .5, 420) : 0, rLado ? Math.min(440, W * .4) : 0);
    g.uniform3f(fundo.u("luz"), luz[0], luz[1], luz[2]);
    g.uniform4f(fundo.u("txt"), (rTexto?.left ?? 1e6) + abre, rTexto?.top ?? 1e6, (rTexto?.right ?? 1e6) + abre, rTexto?.bottom ?? 1e6);
    g.uniform1fv(fundo.u("ac"), astros);
    g.uniform4f(fundo.u("cam"), cam[0], cam[1], cam[2], cam[3]);
    g.uniform1f(fundo.u("zum"), zum);
    g.drawArrays(g.TRIANGLES, 0, 3);

    if (relogio - inicioBrasas < 4.5 && rSelo) {
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE);
      g.useProgram(brasa.p);
      g.bindVertexArray(graos);
      g.uniform2f(brasa.u("S"), W, H);
      g.uniform4f(brasa.u("de"), de[0], de[1] - scrollY, de[2], de[3]);
      g.uniform2f(brasa.u("pa"), selo[0], selo[1]);
      g.uniform1f(brasa.u("t"), relogio);
      g.uniform1f(brasa.u("ini"), inicioBrasas);
      g.uniform1f(brasa.u("D"), D);
      g.drawArrays(g.POINTS, 0, N);
    }
    // Aparelho lento: primeiro baixa a resolução; se nem assim, o céu para (e a página fica leve).
    if (!parado) {
      soma += dt;
      if (++quadros === 80) {
        if (soma / 80 > .03) { if (qualidade > .5) { qualidade *= .75; medir(); } else ceu.parado = true; }
        soma = quadros = 0;
      }
    }
  }

  ceu.estado = (e) => {
    if (e.luz) {
      if (est.mansoes !== null && e.luz.some((v, i) => Number(v) > est.luz[i])) pulso = 1;
      est.luz = e.luz.map(Number);
    }
    if (e.mansoes !== undefined) est.mansoes = e.mansoes ?? [];
    if (e.hoje !== undefined) est.hoje = e.hoje;
    if (e.planeta !== undefined) est.planeta = e.planeta;
    if (e.desperto !== undefined) est.desperto = Number(e.desperto);
    if (e.cheio !== undefined) est.cheio = e.cheio;
    refazerSelo();
    suja = true;
  };
  ceu.acender = () => { desenhado = 1; pulso = 1; suja = true; };
  ceu.brasas = (r) => { de = [r.left + r.width / 2, r.top + r.height / 2 + scrollY, r.width * .85, r.height * .8]; inicioBrasas = relogio + .2; };
  ceu.camera = (fase, ms) => {
    const rects = Object.fromEntries(["selo", "lua", "texto", "lado", "horizonte"].map((n) => [n, medirCaixa(n)]));
    viagem = { fase, ini: performance.now(), ms, rects };
    if (fase === "ida") { pulso = 1; desenhado = 1; }
  };
  tela.addEventListener("webglcontextlost", () => { ceu.vivo = false; document.documentElement.classList.remove("com-ceu"); tela.remove(); });
  document.body.prepend(tela);
  document.documentElement.classList.add("com-ceu");
  ceu.vivo = true;
  requestAnimationFrame(quadro);
}

/** Ativo enquanto a página está em zoom: medidas e rolagem não valem nesse meio-tempo. */
export const mergulho = { ativo: false };

/**
 * Mergulha pelo selo até outro ponto da página: a câmera atravessa o sigilo e o destino surge do outro
 * lado. Devolve false quando não há céu em movimento: aí vale o salto comum do link.
 * @param {HTMLElement} origem @param {HTMLElement} pagina o que cresce e some @param {() => void} chegar leva a página ao destino
 */
export function mergulhar(origem, pagina, chegar) {
  if (mergulho.ativo) return true;
  if (!ceu.vivo || ceu.parado || !pagina.animate) return false;
  mergulho.ativo = true;
  const IDA = 950, VOLTA = 750;
  const s = origem.getBoundingClientRect(), p = pagina.getBoundingClientRect();
  pagina.style.transformOrigin = `${s.left + s.width / 2 - p.left}px ${s.top + s.height / 2 - p.top}px`;
  ceu.camera("ida", IDA);
  const ida = pagina.animate(
    [{ opacity: 1, transform: "none" }, { opacity: 0, transform: "scale(1.5)", offset: .55 }, { opacity: 0, transform: "scale(1.5)" }],
    { duration: IDA, easing: "ease-in", fill: "forwards" });
  setTimeout(() => {
    ida.cancel();
    try { chegar(); } finally {
      pagina.style.transformOrigin = `50% ${innerHeight / 2 - pagina.getBoundingClientRect().top}px`;
      ceu.camera("volta", VOLTA);
      pagina.animate([{ opacity: 0, transform: "scale(.9)" }, { opacity: 1, transform: "none" }], { duration: VOLTA, easing: "cubic-bezier(.16, 1, .3, 1)" });
      setTimeout(() => { pagina.style.transformOrigin = ""; mergulho.ativo = false; }, VOLTA);
    }
  }, IDA);
  return true;
}

/**
 * A linha do diário, já guardada, queima e vira brasa. É só um efeito por cima da página: o texto é
 * redesenhado num canvas próprio, some em cerca de 2 segundos e nada espera por ele.
 * @param {DOMRect} r @param {string} texto
 */
export function queimarLinha(r, texto) {
  if (!ceu.vivo || ceu.parado || r.width < 40) return;
  const c = document.createElement("canvas"), d = Math.min(devicePixelRatio || 1, 2), alt = Math.max(r.height, 84);
  const f = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true });
  if (!f) return;
  try {
    const papel = document.createElement("canvas"), x = papel.getContext("2d");
    c.width = papel.width = Math.round(r.width * d);
    c.height = papel.height = Math.round(alt * d);
    x.scale(d, d);
    x.fillStyle = "#12121f"; x.fillRect(0, 0, r.width, alt);
    x.strokeStyle = "#8b7445"; x.strokeRect(.5, .5, r.width - 1, alt - 1);
    x.fillStyle = "#EDE7D9"; x.font = '500 22px "Cormorant Garamond", Garamond, serif'; x.textBaseline = "middle";
    const linhas = [""];
    for (const p of texto.split(/\s+/)) {
      const junto = `${linhas.at(-1)} ${p}`.trim();
      if (x.measureText(junto).width > r.width - 32 && linhas.at(-1)) linhas.push(p); else linhas[linhas.length - 1] = junto;
    }
    const cabem = linhas.slice(0, Math.max(1, Math.floor((alt - 16) / 26)));
    cabem.forEach((l, i) => x.fillText(l, 16, alt / 2 + (i - (cabem.length - 1) / 2) * 26));
    const q = compilar(f, VERTICE, QUEIMA);
    cobertura(f);
    f.bindTexture(f.TEXTURE_2D, f.createTexture());
    f.pixelStorei(f.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    f.texImage2D(f.TEXTURE_2D, 0, f.RGBA, f.RGBA, f.UNSIGNED_BYTE, papel);
    f.texParameteri(f.TEXTURE_2D, f.TEXTURE_MIN_FILTER, f.LINEAR);
    f.texParameteri(f.TEXTURE_2D, f.TEXTURE_WRAP_S, f.CLAMP_TO_EDGE);
    f.texParameteri(f.TEXTURE_2D, f.TEXTURE_WRAP_T, f.CLAMP_TO_EDGE);
    c.className = "linha-chama";
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = `left:${r.left + scrollX}px;top:${r.top + scrollY}px;width:${r.width}px;height:${alt}px`;
    document.body.append(c);
    ceu.brasas(r);
    const ini = performance.now();
    const passo = () => {
      const k = (performance.now() - ini) / 2100;
      if (k >= 1) { c.remove(); f.getExtension("WEBGL_lose_context")?.loseContext(); return; }
      f.viewport(0, 0, c.width, c.height);
      f.useProgram(q.p);
      f.uniform2f(q.u("S"), c.width, c.height);
      f.uniform1f(q.u("q"), Math.max(.001, k));
      f.drawArrays(f.TRIANGLES, 0, 3);
      requestAnimationFrame(passo);
    };
    passo();
  } catch (err) { console.error("chama:", err); c.remove(); }
}
