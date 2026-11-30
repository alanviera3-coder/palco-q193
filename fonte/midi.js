/* ======================= teclado MIDI =======================
   Entrada: no editor de partitura, a nota tocada entra no cursor com a figura escolhida;
            várias notas juntas viram um acorde empilhado com a cifra em cima.
   Saída:   ao trocar de música, manda o patch da música (campo "Patch") para o teclado. */
var CHAVE_MIDI="repertorio-chx:midi";
var midiCfg={ativo:false,entrada:"",saida:"",canal:1,escrever:true,patch:true};
try{ var mc=JSON.parse(localStorage.getItem(CHAVE_MIDI)||"{}"); for(var km in mc) midiCfg[km]=mc[km]; }catch(e){}
function gravarMidiCfg(){ try{ localStorage.setItem(CHAVE_MIDI,JSON.stringify(midiCfg)); }catch(e){} }
var midi={acesso:null,ent:null,sai:null,buf:[],tBuf:null,ultMus:null,ultPatch:null};

function midiSuportado(){ return !!navigator.requestMIDIAccess; }
function conectarMidi(avisar){
  if(!midiSuportado()){ if(avisar) toast("Este navegador não tem MIDI — use o Chrome no computador ou Android"); return Promise.resolve(false); }
  return navigator.requestMIDIAccess({sysex:false}).then(function(a){
    midi.acesso=a; midiCfg.ativo=true; gravarMidiCfg();
    a.onstatechange=function(){ ligarPortas(false); };
    ligarPortas(avisar);
    return true;
  }, function(){ if(avisar) toast("O navegador não liberou o MIDI"); return false; });
}
function portas(tipo){ var r=[]; if(!midi.acesso) return r; midi.acesso[tipo].forEach(function(p){ r.push(p); }); return r; }
function ligarPortas(avisar){
  var ents=portas("inputs"), sais=portas("outputs");
  if(midi.ent) midi.ent.onmidimessage=null;
  midi.ent = ents.filter(function(p){ return p.id===midiCfg.entrada; })[0] || ents[0] || null;
  midi.sai = sais.filter(function(p){ return p.id===midiCfg.saida; })[0] || sais[0] || null;
  if(midi.ent) midi.ent.onmidimessage=aoMidi;
  if(avisar) toast(midi.ent ? "Teclado conectado: "+midi.ent.name : "Nenhum teclado MIDI encontrado — ligue o cabo USB");
  atualizarEstadoMidi();
}
function atualizarEstadoMidi(){
  var b=document.getElementById("b-midi"); if(!b) return;
  b.classList.toggle("on", !!midi.ent);
  b.title = midi.ent ? ("Teclado MIDI: "+midi.ent.name) : "Teclado MIDI";
}

/* ---- entrada ---- */
function aoMidi(ev){
  var d=ev.data; if(!d || d.length<3) return;
  var tipo=d[0]&0xF0, nota=d[1], vel=d[2];
  if(tipo===0x90 && vel>0){
    midi.buf.push(nota);
    clearTimeout(midi.tBuf);
    midi.tBuf=setTimeout(function(){ var ns=midi.buf.slice(); midi.buf=[]; escreverDoMidi(ns); },45);
  }
}
function soletrar(n,arm,bem){
  var pc=((n%12)+12)%12, NAT={0:"C",2:"D",4:"E",5:"F",7:"G",9:"A",11:"B"}, cand=[];
  if(NAT[pc]) cand.push({L:NAT[pc],a:0});
  if(NAT[(pc+11)%12]) cand.push({L:NAT[(pc+11)%12],a:1});
  if(NAT[(pc+1)%12]) cand.push({L:NAT[(pc+1)%12],a:-1});
  function daArm(L){ return arm[L]==="#"?1:(arm[L]==="b"?-1:0); }
  var esc=cand.filter(function(c){ return c.a===daArm(c.L); })[0];
  if(!esc) esc=cand.filter(function(c){ return c.a===0; })[0];
  if(!esc) esc=cand.filter(function(c){ return c.a===(bem?-1:1); })[0]||cand[0];
  var acc = esc.a===daArm(esc.L) ? "" : (esc.a===1?"^":(esc.a===-1?"_":"="));
  var oit=Math.floor((n-esc.a)/12)-1, p=(oit-4)*7+"CDEFGAB".indexOf(esc.L);
  return acc+letraPitch(Math.max(-14,Math.min(27,p)));
}
var FORMAS=[["",[0,4,7]],["m",[0,3,7]],["7",[0,4,7,10]],["7M",[0,4,7,11]],["m7",[0,3,7,10]],["m(7M)",[0,3,7,11]],
  ["°",[0,3,6]],["°7",[0,3,6,9]],["m7(b5)",[0,3,6,10]],["+",[0,4,8]],["sus4",[0,5,7]],["sus2",[0,2,7]],
  ["6",[0,4,7,9]],["m6",[0,3,7,9]],["add9",[0,2,4,7]],["9",[0,2,4,7,10]],["m9",[0,2,3,7,10]],["7M(9)",[0,2,4,7,11]],["7sus4",[0,5,7,10]]];
function nomeAcorde(notas,bem){
  var pcs=[]; notas.forEach(function(n){ var p=n%12; if(pcs.indexOf(p)<0) pcs.push(p); });
  if(pcs.length<3) return null;
  var baixo=Math.min.apply(null,notas)%12, melhor=null;
  pcs.forEach(function(r){
    var iv=pcs.map(function(p){ return (p-r+12)%12; }).sort(function(a,b){return a-b;});
    FORMAS.forEach(function(f){
      if(f[1].length===iv.length && f[1].every(function(x,i){ return x===iv[i]; })){
        var pt=(r===baixo?2:0); if(!melhor || pt>melhor.pt) melhor={r:r,s:f[0],pt:pt};
      }
    });
  });
  if(!melhor) return null;
  var nome=nomeNota(melhor.r,bem)+melhor.s;
  if(melhor.r!==baixo) nome+="/"+nomeNota(baixo,bem);
  return nome;
}
function escreverDoMidi(notas){ if(midiCfg.escrever) escreverNotas(notas); }
function escreverNotas(notas){
  if(!notas.length) return;
  if(!editando || !musEdit || abaEd!=="abc"){ toast("Abra a partitura no editor (✎) para escrever tocando"); return; }
  notas=notas.filter(function(n,i){ return notas.indexOf(n)===i; }).sort(function(a,b){ return a-b; });
  var m=musEdit, key=chaveAbc(m.tom), arm=armadura(key), bem=/^(F|Bb|Eb|Ab|Db|Gb|Cb|Dm|Gm|Cm|Fm|Bbm|Ebm|Abm)$/.test(key);
  var toks=notas.map(function(n){ return soletrar(n,arm,bem); });
  var corpo = toks.length>1 ? "["+toks.join("")+"]" : toks[0];
  var cif = (notas.length>=3 && cifraAuto) ? nomeAcorde(notas,bem) : null;
  if(notaSel){ var a0=itemAlvo(); if(a0){ abcPos = a0.it.pausa ? a0.it.ini : a0.it.fim; } notaSel=null; }
  barSel=null;
  var tok=(cif?'"'+cif+'"':"")+corpo+sufixoDur(figSel);
  if(!escreverNoCursor(tok)) inserirAbc(tok+" ");
  aposEditarAbc(true);
}

/* ---- saída: patch por música ---- */
function patchParaMidi(txt){
  txt=String(txt||"").trim(); if(!txt) return null;
  var r=/^(\d{1,3})\s*[:.\/-]\s*(\d{1,3})\s*[:.\/-]\s*(\d{1,3})$/.exec(txt);
  if(r) return {msb:+r[1],lsb:+r[2],pc:Math.max(1,Math.min(128,+r[3]))};
  var n=/(\d{1,3})\D*$/.exec(txt); if(!n) return null;
  return {pc:Math.max(1,Math.min(128,+n[1]))};
}
function enviarPatch(m,avisar){
  if(!midi.sai || !midiCfg.patch || !m) return;
  var me=meu(m.id), p=patchParaMidi(me.patch); if(!p) return;
  var ch=(Math.max(1,Math.min(16,midiCfg.canal||1))-1);
  try{
    if(p.msb!==undefined){ midi.sai.send([0xB0|ch,0,p.msb]); midi.sai.send([0xB0|ch,32,p.lsb]); }
    midi.sai.send([0xC0|ch,p.pc-1]);
    midi.ultPatch=me.patch;
    if(avisar!==false) toast("Teclado: patch "+me.patch);
  }catch(e){}
}
function midiTrocaMusica(){
  if(!midi.sai || !midiCfg.patch) return;
  var m=lista()[idx]; if(!m || m.id===midi.ultMus) return;
  midi.ultMus=m.id; enviarPatch(m);
}

/* ---- configuração ---- */
function menuMidi(){
  var f=document.createDocumentFragment();
  var t=el("div","mtit",""); t.appendChild(el("b",null,"Teclado MIDI")); f.appendChild(t);
  if(!midiSuportado()){
    f.appendChild(el("div","mtexto","Este navegador não tem MIDI. Use o Chrome no computador ou no Android, com o teclado ligado por cabo USB (no celular, com adaptador OTG)."));
    var bs0=el("div","mbotoes"), o0=el("button","bt forte","Ok"); o0.onclick=fecharModal; bs0.appendChild(o0); f.appendChild(bs0); abrirModal(f); return;
  }
  if(!midi.acesso){
    f.appendChild(el("div","mtexto","Ligue o teclado no aparelho pelo cabo USB e toque em Conectar."));
    var bs1=el("div","mbotoes"), c1=el("button","bt","Cancelar"), o1=el("button","bt forte","Conectar");
    c1.onclick=fecharModal; o1.onclick=function(){ conectarMidi(true).then(function(ok){ if(ok) menuMidi(); else fecharModal(); }); };
    bs1.appendChild(c1); bs1.appendChild(o1); f.appendChild(bs1); abrirModal(f); return;
  }
  function sel(rot,ops,val,fn){
    var cp=el("div","mcampo"), lb=el("label",null,rot+" "); lb.style.cssText="display:flex;align-items:center;gap:10px;justify-content:space-between";
    var s=document.createElement("select"); s.style.maxWidth="210px";
    ops.forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; if(String(o[0])===String(val)) op.selected=true; s.appendChild(op); });
    s.onchange=function(){ fn(s.value); }; lb.appendChild(s); cp.appendChild(lb); f.appendChild(cp);
  }
  function chk(rot,chave){
    var cp=el("div","mcampo"), lb=el("label"), c=document.createElement("input"); c.type="checkbox"; c.checked=!!midiCfg[chave];
    lb.style.cssText="display:flex;align-items:center;gap:10px"; c.onchange=function(){ midiCfg[chave]=c.checked; gravarMidiCfg(); };
    lb.appendChild(c); lb.appendChild(document.createTextNode(rot)); cp.appendChild(lb); f.appendChild(cp);
  }
  var ents=portas("inputs").map(function(p){ return [p.id,p.name]; }), sais=portas("outputs").map(function(p){ return [p.id,p.name]; });
  f.appendChild(el("div","mtexto", ents.length ? "Conectado. Toque notas com o editor de partitura aberto: elas entram no cursor com a figura escolhida." : "Nenhum teclado encontrado. Confira o cabo USB."));
  if(ents.length) sel("Entrada",ents,midi.ent?midi.ent.id:"",function(v){ midiCfg.entrada=v; gravarMidiCfg(); ligarPortas(false); });
  if(sais.length) sel("Saída",sais,midi.sai?midi.sai.id:"",function(v){ midiCfg.saida=v; gravarMidiCfg(); ligarPortas(false); });
  var cans=[]; for(var i=1;i<=16;i++) cans.push([i,"Canal "+i]);
  sel("Canal do patch",cans,midiCfg.canal||1,function(v){ midiCfg.canal=parseInt(v,10)||1; gravarMidiCfg(); });
  chk("Escrever as notas tocadas na partitura","escrever");
  chk("Trocar o patch do teclado ao mudar de música","patch");
  f.appendChild(el("div","mtexto","Patch: escreva o número do programa (ex.: 32 ou A-32) no campo Patch da música. Com banco: MSB:LSB:programa (ex.: 0:3:32)."));
  var bs=el("div","mbotoes"), tst=el("button","bt","Testar patch desta música"), ok=el("button","bt forte","Pronto");
  tst.onclick=function(){ var m=lista()[idx]; if(!patchParaMidi(meu(m&&m.id).patch)) toast("Esta música não tem patch preenchido"); else enviarPatch(m,true); };
  ok.onclick=fecharModal; bs.appendChild(tst); bs.appendChild(ok); f.appendChild(bs);
  abrirModal(f);
}
/* reconecta sozinho se já foi ligado antes */
if(midiCfg.ativo && midiSuportado()) setTimeout(function(){ conectarMidi(false); },1200);
