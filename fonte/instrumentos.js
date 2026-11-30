/* ======================= instrumentos (amostras reais) =======================
   Amostras gravadas (FluidR3 GM, CC-BY 3.0) a cada 3 semitons; as notas do meio
   saem ajustando a afinação da amostra mais próxima. Ficam no aparelho (offline).
   Se uma amostra ainda não carregou, toca o som sintetizado antigo. */
var INSTR={
  piano:   {nome:"Piano",            dir:"sons/piano/",   de:36,ate:96,rel:0.45,ganho:1.0},
  epiano:  {nome:"Piano elétrico",dir:"sons/epiano/",  de:36,ate:96,rel:0.40,ganho:1.1},
  violao:  {nome:"Violão (aço)",dir:"sons/violao/",  de:40,ate:82,rel:0.30,ganho:1.2},
  nylon:   {nome:"Violão (nylon)",dir:"sons/nylon/",   de:40,ate:82,rel:0.30,ganho:1.3},
  guitarra:{nome:"Guitarra limpa",   dir:"sons/guitarra/",de:40,ate:82,rel:0.25,ganho:1.1},
  baixo:   {nome:"Baixo elétrico", dir:"sons/baixo/",   de:28,ate:58,rel:0.12,ganho:1.4},
  synth:   {nome:"Sintetizado (antigo)"}
};
var OPC_INSTR={
  mel:  ["piano","epiano","violao","nylon","guitarra","synth"],
  harm: ["piano","epiano","violao","nylon","guitarra","synth"],
  baixo:["baixo","synth"]
};
if(!playCfg.inst || typeof playCfg.inst!=="object") playCfg.inst={};
try{ var pcI=JSON.parse(localStorage.getItem(CHAVE_CFG)||"{}").play; if(pcI && pcI.inst) for(var ki in pcI.inst) playCfg.inst[ki]=pcI.inst[ki]; if(pcI && typeof pcI.baixo==="boolean") playCfg.baixo=pcI.baixo; }catch(e){}
if(!INSTR[playCfg.inst.mel]) playCfg.inst.mel="piano";
if(!INSTR[playCfg.inst.harm]) playCfg.inst.harm="piano";
if(!INSTR[playCfg.inst.baixo]) playCfg.inst.baixo="baixo";
if(typeof playCfg.baixo!=="boolean") playCfg.baixo=true;

var amostras={};
var ctxDecod=null;
function decodificar(ab){
  if(!ctxDecod){ var OAC=window.OfflineAudioContext||window.webkitOfflineAudioContext; ctxDecod= OAC ? new OAC(2,1,44100) : (player.ctx||null); }
  if(!ctxDecod) return Promise.reject(new Error("sem áudio"));
  return new Promise(function(ok,falha){ try{ var p=ctxDecod.decodeAudioData(ab,ok,falha); if(p&&p.then) p.then(ok,falha); }catch(e){ falha(e); } });
}
function carregarInstr(k){
  var I=INSTR[k]; if(!I || !I.dir) return Promise.resolve(false);
  if(amostras[k]) return amostras[k].p;
  var a={buf:{},notas:[],ok:false}; amostras[k]=a;
  var lista=[]; for(var m=I.de;m<=I.ate;m+=3) lista.push(m);
  a.p=Promise.all(lista.map(function(m){
    return fetch(I.dir+m+".mp3").then(function(r){ if(!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
      .then(decodificar).then(function(b){ a.buf[m]=b; }).catch(function(){});
  })).then(function(){
    a.notas=Object.keys(a.buf).map(Number).sort(function(x,y){return x-y;});
    a.ok=a.notas.length>0; if(!a.ok) delete amostras[k];
    return a.ok;
  });
  return a.p;
}
function instrPronto(k){ return k==="synth" || !!(amostras[k] && amostras[k].ok); }
function instrumentosUsados(){
  var r=[]; if(playCfg.melodia) r.push(playCfg.inst.mel); if(playCfg.harmonia) r.push(playCfg.inst.harm); if(playCfg.baixo) r.push(playCfg.inst.baixo);
  return r.filter(function(k,i){ return k!=="synth" && r.indexOf(k)===i; });
}
function preCarregar(){ instrumentosUsados().forEach(carregarInstr); }

/* toca uma nota amostrada; devolve false se o instrumento não está pronto */
function tocarAmostra(ctx,dest,k,t,dur,midi,vol,soltura){
  var a=amostras[k], I=INSTR[k]; if(!a || !a.ok) return false;
  var ns=a.notas, base=ns[0];
  for(var i=0;i<ns.length;i++){ if(Math.abs(ns[i]-midi)<Math.abs(base-midi)) base=ns[i]; }
  var src=ctx.createBufferSource(); src.buffer=a.buf[base];
  src.playbackRate.value=Math.pow(2,(midi-base)/12);
  var g=ctx.createGain(), pico=(vol||0.5)*(I.ganho||1), fim=t+Math.max(0.05,dur), rel=soltura||I.rel||0.3;
  g.gain.setValueAtTime(0,t); g.gain.linearRampToValueAtTime(pico,t+0.004);
  g.gain.setValueAtTime(pico,fim); g.gain.setTargetAtTime(0,fim,rel/4);
  src.connect(g); g.connect(dest);
  src.start(t); src.stop(Math.min(fim+rel*1.5, t+src.buffer.duration/src.playbackRate.value+0.05));
  return true;
}

function destSynth(ctx,dest){ if(!dest._sy){ dest._sy=ctx.createGain(); dest._sy.gain.value=0.55; dest._sy.connect(dest); } return dest._sy; }
function vozMelodia(ctx,dest,t,dur,midi){
  var k=playCfg.inst.mel;
  if(k!=="synth" && tocarAmostra(ctx,dest,k,t,dur,midi,0.95)) return;
  vozMelodiaSynth(ctx,destSynth(ctx,dest),t,dur,midi);
}
function vozBaixo(ctx,dest,t,dur,ac,curto){
  var mi=28+((ac.baixo-4+12)%12); // E1..D#2, região do baixo elétrico
  var k=playCfg.inst.baixo, d=curto?0.18:Math.max(0.12,dur-0.03);
  if(k!=="synth" && tocarAmostra(ctx,dest,k,t,d,mi,1.2)) return;
  var b=ctx.createOscillator(), gb=ctx.createGain(); b.type="sine"; b.frequency.value=hz(36+ac.baixo);
  var fim=t+d;
  gb.gain.setValueAtTime(0,t); gb.gain.linearRampToValueAtTime(curto?0.3:0.24,t+0.012);
  gb.gain.setValueAtTime(0.2,fim); gb.gain.exponentialRampToValueAtTime(0.0008,fim+0.12);
  b.connect(gb); gb.connect(destSynth(ctx,dest)); b.start(t); b.stop(fim+0.15);
}
function vozesAcorde(ac,k){
  /* violão/guitarra: forma aberta na região do instrumento; piano: bloco na região média */
  var ehCorda = k==="violao"||k==="nylon"||k==="guitarra";
  var base = ehCorda ? 52+((ac.raiz-4+12)%12) : 48+ac.raiz; // corda: a partir de E3
  if(!ehCorda && base<53) base+=12;
  var notas=ac.iv.map(function(i){ var m=base+i; while(m>(ehCorda?76:79)) m-=12; return m; });
  if(ehCorda && ac.iv.indexOf(0)>-1) notas.push(base+12); // dobra a fundamental em cima
  var vist={}; notas=notas.filter(function(m){ if(vist[m]) return false; vist[m]=1; return true; }).sort(function(a,b){return a-b;});
  return {notas:notas,corda:ehCorda};
}
function vozHarmonia(ctx,dest,t,dur,ac,curto){
  if(!ac) return;
  if(playCfg.harmonia){
    var k=playCfg.inst.harm;
    if(k==="synth" || !instrPronto(k)) vozHarmoniaSynth(ctx,destSynth(ctx,dest),t,dur,ac,curto,true);
    else {
      var v=vozesAcorde(ac,k), d=curto?0.16:Math.max(0.1,dur-0.02), vol=0.75/Math.sqrt(v.notas.length);
      v.notas.forEach(function(m,i){ tocarAmostra(ctx,dest,k,t+(v.corda?i*0.018:0),d,m,vol,curto?0.08:null); });
    }
  }
  if(playCfg.baixo) vozBaixo(ctx,dest,t,dur,ac,curto);
}

/* ambiência leve (sala) */
function ligarSala(ctx,entrada,saida){
  try{
    if(!ctx._ir){
      var n=Math.floor(ctx.sampleRate*1.4), ir=ctx.createBuffer(2,n,ctx.sampleRate);
      for(var c=0;c<2;c++){ var d=ir.getChannelData(c); for(var i=0;i<n;i++) d[i]=(Math.random()*2-1)*Math.pow(1-i/n,3); }
      ctx._ir=ir;
    }
    var cv=ctx.createConvolver(); cv.buffer=ctx._ir;
    var mol=ctx.createGain(); mol.gain.value=0.16;
    entrada.connect(cv); cv.connect(mol); mol.connect(saida);
  }catch(e){}
}

/* escolha dos sons */
function menuSons(){
  var f=document.createDocumentFragment();
  var t=el("div","mtit",""); t.appendChild(el("b",null,"Sons do play")); f.appendChild(t);
  f.appendChild(el("div","mtexto","Sons gravados de instrumentos reais. Ficam guardados no aparelho e funcionam sem internet."));
  function linha(rot,chave,ops){
    var cp=el("div","mcampo"); var lb=el("label",null,rot+" "); lb.style.cssText="display:flex;align-items:center;gap:10px;justify-content:space-between";
    var s=document.createElement("select"); s.style.minWidth="180px";
    ops.forEach(function(k){ var o=document.createElement("option"); o.value=k; o.textContent=INSTR[k].nome; if(playCfg.inst[chave]===k) o.selected=true; s.appendChild(o); });
    s.onchange=function(){ playCfg.inst[chave]=s.value; salvarPlayCfg(); carregarInstr(s.value).then(function(ok){ if(ok) demoInstr(s.value); }); if(player.on){ pararPlayer(true); tocar(); } };
    lb.appendChild(s); cp.appendChild(lb); f.appendChild(cp);
  }
  linha("Melodia","mel",OPC_INSTR.mel);
  linha("Harmonia (acordes)","harm",OPC_INSTR.harm);
  linha("Baixo","baixo",OPC_INSTR.baixo);
  (function(){
    var cp=el("div","mcampo"), lb=el("label",null,"Bateria (ensaio) "); lb.style.cssText="display:flex;align-items:center;gap:10px;justify-content:space-between";
    var s=document.createElement("select"); s.style.minWidth="180px";
    [["","Sem bateria"]].concat(Object.keys(RITMOS).map(function(k){ return [k,RITMOS[k].nome]; })).forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; if(playCfg.groove===o[0]) op.selected=true; s.appendChild(op); });
    s.onchange=function(){ playCfg.groove=s.value; salvarPlayCfg(); if(player.on){ pararPlayer(true); tocar(); } };
    lb.appendChild(s); cp.appendChild(lb); f.appendChild(cp);
  })();
  var bs=el("div","mbotoes"), o=el("button","bt forte","Pronto"); o.onclick=function(){ fecharModal(); atualizarBarrasPlayer(); }; bs.appendChild(o); f.appendChild(bs);
  abrirModal(f);
}
function demoInstr(k){
  try{
    var AC=window.AudioContext||window.webkitAudioContext; if(!AC || player.on) return;
    if(!player.ctx) player.ctx=new AC();
    var ctx=player.ctx; if(ctx.resume) ctx.resume();
    var g=ctx.createGain(); g.gain.value=0.9; g.connect(ctx.destination); var t=ctx.currentTime+0.05;
    var ns = k==="baixo" ? [40,47,52] : [60,64,67,72];
    ns.forEach(function(m,i){ tocarAmostra(ctx,g,k,t+i*0.12,0.5,m,0.5); });
    setTimeout(function(){ try{ g.disconnect(); }catch(e){} },2500);
  }catch(e){}
}
setTimeout(preCarregar,1500);
