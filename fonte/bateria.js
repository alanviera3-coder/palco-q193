/* ======================= bateria de ensaio (sintetizada, funciona offline) =======================
   Cada ritmo: 16 passos por compasso de 4 tempos (x = forte, o = fraco, . = nada). */
var RITMOS={
  pagode:   {nome:"Pagode",    p:{surdo:"o...x...o...x...", pandeiro:"xooxxooxxooxxoox", tamborim:"x.x..x.x.x..x.x."}},
  sertanejo:{nome:"Sertanejo", p:{bumbo:"x.....x.x.......", caixa:"....x.......x...", chimbal:"x.x.x.x.x.x.x.x."}},
  arrocha:  {nome:"Arrocha",   p:{bumbo:"x.....x.x.....x.", caixa:"....x.......x...", chimbal:"xoxoxoxoxoxoxoxo"}},
  balada:   {nome:"Balada",    p:{bumbo:"x.......x.x.....", caixa:"....x.......x...", chimbal:"o.o.o.o.o.o.o.o."}},
  xote:     {nome:"Xote",      p:{bumbo:"x..x....x..x....", caixa:"....x.......x...", chimbal:"x.o.x.o.x.o.x.o."}}
};
if(typeof playCfg.groove!=="string"){ try{ var pcG=JSON.parse(localStorage.getItem(CHAVE_CFG)||"{}").play; playCfg.groove=(pcG && typeof pcG.groove==="string")?pcG.groove:""; }catch(e){ playCfg.groove=""; } }
if(playCfg.groove && !RITMOS[playCfg.groove]) playCfg.groove="";

function ruido(ctx){
  if(ctx._ruido) return ctx._ruido;
  var n=Math.floor(ctx.sampleRate*0.6), b=ctx.createBuffer(1,n,ctx.sampleRate), d=b.getChannelData(0);
  for(var i=0;i<n;i++) d[i]=Math.random()*2-1;
  ctx._ruido=b; return b;
}
function env(ctx,dest,t,pico,dec){ var g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(pico,t+0.003); g.gain.exponentialRampToValueAtTime(0.0001,t+dec); g.connect(dest); return g; }
function tomGrave(ctx,dest,t,f0,f1,dec,v){ var o=ctx.createOscillator(); o.type="sine"; o.frequency.setValueAtTime(f0,t); o.frequency.exponentialRampToValueAtTime(f1,t+dec*0.6); o.connect(env(ctx,dest,t,v,dec)); o.start(t); o.stop(t+dec+0.05); }
function chiado(ctx,dest,t,tipo,f,q,dec,v){ var s=ctx.createBufferSource(); s.buffer=ruido(ctx); var fl=ctx.createBiquadFilter(); fl.type=tipo; fl.frequency.value=f; fl.Q.value=q||0.7; s.connect(fl); fl.connect(env(ctx,dest,t,v,dec)); s.start(t,Math.random()*0.3); s.stop(t+dec+0.05); }
var PECAS={
  bumbo:   function(c,d,t,v){ tomGrave(c,d,t,150,45,0.32,0.9*v); },
  caixa:   function(c,d,t,v){ chiado(c,d,t,"highpass",1600,0.7,0.17,0.45*v); var o=c.createOscillator(); o.type="triangle"; o.frequency.value=190; o.connect(env(c,d,t,0.25*v,0.08)); o.start(t); o.stop(t+0.1); },
  chimbal: function(c,d,t,v){ chiado(c,d,t,"highpass",7500,0.7,0.045,0.22*v); },
  surdo:   function(c,d,t,v){ tomGrave(c,d,t,95,58,v>0.7?0.55:0.18,0.85*v); },
  pandeiro:function(c,d,t,v){ chiado(c,d,t,"bandpass",6500,1.2,v>0.7?0.09:0.05,0.3*v); },
  tamborim:function(c,d,t,v){ var o=c.createOscillator(); o.type="square"; o.frequency.value=880; var fl=c.createBiquadFilter(); fl.type="bandpass"; fl.frequency.value=1200; o.connect(fl); fl.connect(env(c,d,t,0.12*v,0.05)); o.start(t); o.stop(t+0.07); }
};
/* chamado a cada tempo do compasso (evento "clique") */
function vozGroove(ctx,dest,t,beatIdx,beatSeg){
  var R=RITMOS[playCfg.groove]; if(!R) return;
  var bi=((beatIdx||0)%4), passo=beatSeg/4;
  if(!dest._bat){ dest._bat=ctx.createGain(); dest._bat.gain.value=0.7; dest._bat.connect(dest); }
  Object.keys(R.p).forEach(function(peca){
    var pad=R.p[peca];
    for(var s=0;s<4;s++){
      var ch=pad.charAt(bi*4+s); if(ch==="." || !ch) continue;
      try{ PECAS[peca](ctx,dest._bat,t+s*passo,ch==="x"?1:0.55); }catch(e){}
    }
  });
}
