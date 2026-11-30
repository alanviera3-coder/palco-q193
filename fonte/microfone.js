/* ======================= cantar / tocar no microfone vira nota =======================
   Detecção de altura (YIN) no próprio aparelho, sem internet. Cada nota sustentada
   (~0,12 s estável) entra no cursor com a figura escolhida. Silêncio separa notas repetidas. */
var mic={on:false,ctx:null,stream:null,an:null,buf:null,raf:null,cand:null,n:0,ult:null,silencio:0,oitava:0,painel:null};
try{ mic.oitava=parseInt(localStorage.getItem("repertorio-chx:mic-oitava")||"0",10)||0; }catch(e){}
function yin(buf,sr){
  var N=buf.length, half=Math.floor(N/2), d=new Float32Array(half), lim=0.15, tau, i;
  var minT=Math.floor(sr/1200), maxT=Math.min(half-2,Math.floor(sr/60));
  for(tau=1;tau<=maxT+1;tau++){ var s=0; for(i=0;i<half;i++){ var x=buf[i]-buf[i+tau]; s+=x*x; } d[tau]=s; }
  var run=0; d[0]=1;
  for(tau=1;tau<=maxT+1;tau++){ run+=d[tau]; d[tau]=d[tau]*tau/(run||1); }
  for(tau=minT;tau<maxT;tau++){
    if(d[tau]<lim){ while(tau+1<maxT && d[tau+1]<d[tau]) tau++;
      var a=d[tau-1], b=d[tau], c=d[tau+1], den=2*(2*b-a-c), dt= den? (c-a)/den : 0;
      return {f:sr/(tau+dt), conf:1-b}; }
  }
  return null;
}
function nomeMidiPt(n){ var NM=["Dó","Dó♯","Ré","Mi♭","Mi","Fá","Fá♯","Sol","Sol♯","Lá","Si♭","Si"]; return NM[((n%12)+12)%12]+(Math.floor(n/12)-1); }
function painelMic(){
  if(mic.painel) return mic.painel;
  var p=el("div","mic-painel");
  p.innerHTML='<span class="mic-pt"></span><span class="mic-nota">—</span><span class="mic-nivel"><i></i></span>';
  var om=el("button","mic-bt","8ᵛᵃ−"), op=el("button","mic-bt","8ᵛᵃ+"), ov=el("span","mic-oit",""), pa=el("button","mic-bt parar","Parar");
  function mostraOit(){ ov.textContent = mic.oitava? (mic.oitava>0?"+":"")+mic.oitava+" oit." : "oitava real"; }
  om.onclick=function(){ mic.oitava=Math.max(-2,mic.oitava-1); mostraOit(); try{ localStorage.setItem("repertorio-chx:mic-oitava",mic.oitava); }catch(e){} };
  op.onclick=function(){ mic.oitava=Math.min(2,mic.oitava+1); mostraOit(); try{ localStorage.setItem("repertorio-chx:mic-oitava",mic.oitava); }catch(e){} };
  pa.onclick=pararMic; mostraOit();
  p.appendChild(om); p.appendChild(ov); p.appendChild(op); p.appendChild(pa);
  document.body.appendChild(p); mic.painel=p; return p;
}
function iniciarMic(){
  if(mic.on){ pararMic(); return; }
  if(!editando || !musEdit || abaEd!=="abc"){ toast("Abra a partitura no editor (✎) para escrever cantando"); return; }
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ toast("Este navegador não libera o microfone"); return; }
  navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}}).then(function(st){
    var AC=window.AudioContext||window.webkitAudioContext;
    mic.ctx=mic.ctx||new AC(); try{ mic.ctx.resume(); }catch(e){}
    mic.stream=st; var src=mic.ctx.createMediaStreamSource(st);
    mic.an=mic.ctx.createAnalyser(); mic.an.fftSize=2048; src.connect(mic.an);
    mic.buf=new Float32Array(mic.an.fftSize); mic.on=true; mic.cand=null; mic.n=0; mic.ult=null; mic.silencio=0;
    painelMic().style.display="flex";
    toast("Cante ou toque uma nota e segure um instante");
    lacoMic();
  }, function(){ toast("O microfone não foi liberado"); });
}
function pararMic(){
  mic.on=false; if(mic.raf) cancelAnimationFrame(mic.raf);
  if(mic.stream) mic.stream.getTracks().forEach(function(t){ t.stop(); });
  mic.stream=null; if(mic.painel) mic.painel.style.display="none";
}
function lacoMic(){
  if(!mic.on) return;
  if(!editando || abaEd!=="abc"){ pararMic(); return; }
  mic.par=!mic.par; if(mic.par){ mic.raf=requestAnimationFrame(lacoMic); return; }
  mic.an.getFloatTimeDomainData(mic.buf);
  var rms=0; for(var i=0;i<mic.buf.length;i++) rms+=mic.buf[i]*mic.buf[i]; rms=Math.sqrt(rms/mic.buf.length);
  var pn=mic.painel, nivel=pn.querySelector(".mic-nivel i"), rot=pn.querySelector(".mic-nota");
  nivel.style.width=Math.min(100,Math.round(rms*400))+"%";
  var r = rms>0.012 ? yin(mic.buf,mic.ctx.sampleRate) : null;
  if(r && r.conf>0.85 && r.f>60 && r.f<1200){
    mic.silencio=0;
    var n=Math.round(69+12*Math.log(r.f/440)/Math.LN2)+12*mic.oitava;
    rot.textContent=nomeMidiPt(n);
    if(n===mic.cand) mic.n++; else { mic.cand=n; mic.n=1; }
    if(mic.n===4 && n!==mic.ult){
      mic.ult=n; pn.classList.add("pegou"); setTimeout(function(){ pn.classList.remove("pegou"); },200);
      escreverNotas([n]);
    }
  } else {
    mic.silencio++; if(mic.silencio>3){ mic.ult=null; mic.cand=null; mic.n=0; rot.textContent="—"; }
  }
  mic.raf=requestAnimationFrame(lacoMic);
}
