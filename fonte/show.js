/* ======================= modo show sincronizado =======================
   Quem conduz passa a música; os celulares que seguem vão junto (Supabase Realtime, canal de broadcast).
   Sem internet, cada um continua navegando sozinho. */
var show={papel:"",ws:null,ref:0,hb:null,tReconn:null,tRepete:null,conectado:false,ult:null,espera:0};
var SALA_SHOW="realtime:show-q193";
try{ show.papel=sessionStorage.getItem("q193-show")||""; }catch(e){}
function urlRealtime(){ return SB_URL.replace(/^http/,"ws")+"/realtime/v1/websocket?apikey="+encodeURIComponent(SB_KEY)+"&vsn=1.0.0"; }
function showEnviar(msg){ if(show.ws && show.ws.readyState===1) show.ws.send(JSON.stringify(msg)); }
function showConectar(){
  if(!show.papel || show.ws) return;
  if(!navigator.onLine){ showAgendar(); return; }
  var ws; try{ ws=new WebSocket(urlRealtime()); }catch(e){ showAgendar(); return; }
  show.ws=ws;
  ws.onopen=function(){
    show.ref++;
    showEnviar({topic:SALA_SHOW,event:"phx_join",payload:{config:{broadcast:{self:false,ack:false},presence:{key:""}}},ref:String(show.ref)});
    clearInterval(show.hb);
    show.hb=setInterval(function(){ show.ref++; showEnviar({topic:"phoenix",event:"heartbeat",payload:{},ref:String(show.ref)}); },25000);
  };
  ws.onmessage=function(e){
    var m; try{ m=JSON.parse(e.data); }catch(x){ return; }
    if(m.topic!==SALA_SHOW) return;
    if(m.event==="phx_reply" && m.payload && m.payload.status==="ok" && !show.conectado){
      show.conectado=true; show.espera=0; desenharSelo();
      if(show.papel==="conduz") showTransmitir(true); else showEnviarPedido();
    }
    if(m.event==="broadcast" && m.payload){
      var ev=m.payload.event, p=m.payload.payload||{};
      if(ev==="musica" && show.papel==="segue") showAplicar(p);
      if(ev==="pedido" && show.papel==="conduz") showTransmitir(true);
    }
  };
  ws.onclose=function(){ show.ws=null; show.conectado=false; clearInterval(show.hb); desenharSelo(); showAgendar(); };
  ws.onerror=function(){ try{ ws.close(); }catch(x){} };
}
function showAgendar(){
  clearTimeout(show.tReconn); if(!show.papel) return;
  show.espera=Math.min(30000,(show.espera||1000)*2);
  show.tReconn=setTimeout(showConectar,show.espera);
}
function showDesligar(){
  show.papel=""; try{ sessionStorage.removeItem("q193-show"); }catch(e){}
  clearTimeout(show.tReconn); clearInterval(show.hb); clearInterval(show.tRepete);
  if(show.ws){ try{ show.ws.close(); }catch(e){} } show.ws=null; show.conectado=false; desenharSelo();
}
function showIniciar(papel){
  showDesligar(); show.papel=papel; try{ sessionStorage.setItem("q193-show",papel); }catch(e){}
  show.espera=0; showConectar(); desenharSelo();
  if(papel==="conduz") show.tRepete=setInterval(function(){ showTransmitir(true); },15000);
  toast(papel==="conduz" ? "Você conduz: quem seguir vai junto" : "Seguindo quem conduz");
}
function estadoAtual(){
  var m=lista()[idx]; if(!m) return null;
  return {mus:m.id,titulo:m.titulo,lista:atual||"",transp:Number(m.transp)||0,marca:(player.marca&&player.marca.mus===m.id)?player.marca.num:null,em:Date.now()};
}
function showTransmitir(forcar){
  if(show.papel!=="conduz" || !show.conectado) return;
  var e=estadoAtual(); if(!e) return;
  var chave=e.mus+"|"+e.lista+"|"+e.transp+"|"+e.marca;
  if(!forcar && chave===show.ult) return;
  show.ult=chave; show.ref++;
  showEnviar({topic:SALA_SHOW,event:"broadcast",payload:{type:"broadcast",event:"musica",payload:e},ref:String(show.ref)});
}
function showEnviarPedido(){ show.ref++; showEnviar({topic:SALA_SHOW,event:"broadcast",payload:{type:"broadcast",event:"pedido",payload:{}},ref:String(show.ref)}); }
function showAplicar(p){
  if(!p || !p.mus || editando) return;
  if(p.lista!==undefined && p.lista!==(atual||"")){
    var existe = !p.lista || setlists.concat(pessoal.setlists).some(function(s){ return s.id===p.lista; });
    if(existe){ atual=p.lista||null; }
  }
  var L=lista(), i=-1; L.forEach(function(m,k){ if(m.id===p.mus) i=k; });
  if(i<0){ atual=null; L=lista(); L.forEach(function(m,k){ if(m.id===p.mus) i=k; }); }
  if(i<0){ toast("Música do show não está neste aparelho — sincronize: "+(p.titulo||"")); return; }
  var m=L[i];
  if(typeof p.transp==="number" && (Number(m.transp)||0)!==p.transp){ m.transp=p.transp; gravarLocal(); }
  if(p.marca!==null && p.marca!==undefined) player.marca={mus:m.id,num:p.marca};
  if(i!==idx || show.ultAplicada!==p.mus){ idx=i; show.ultAplicada=p.mus; desenhar(); gravarCfg(); }
}
function showMudou(){ if(show.papel==="conduz") showTransmitir(false); }
function desenharSelo(){
  var b=document.getElementById("selo-show");
  if(!show.papel){ if(b) b.remove(); return; }
  if(!b){ b=el("button","selo-show"); b.id="selo-show"; b.onclick=menuShow; var e=document.getElementById("estado"); if(e && e.parentNode) e.parentNode.insertBefore(b,e.nextSibling); }
  b.textContent=(show.papel==="conduz"?"● CONDUZINDO":"● SEGUINDO")+(show.conectado?"":" · sem sinal");
  b.className="selo-show "+(show.conectado?"vivo":"off");
}
function menuShow(){
  var sub = show.papel ? (show.papel==="conduz"?"Você está conduzindo":"Você está seguindo")+(show.conectado?"":" (sem sinal — tentando de novo)") : "Um passa as músicas, todos acompanham. Precisa de internet no local; sem sinal, cada um segue sozinho.";
  abrirModal(menuLista("Modo show",sub,[
    {k:"▶", t:"Conduzir (eu passo as músicas)", sel:show.papel==="conduz", fn:function(){ showIniciar("conduz"); }},
    {k:"↳", t:"Seguir quem conduz", sel:show.papel==="segue", fn:function(){ showIniciar("segue"); }},
    {k:"✕", t:"Desligar modo show", off:!show.papel, fn:function(){ showDesligar(); toast("Modo show desligado"); }}
  ]));
}
window.addEventListener("online",function(){ if(show.papel && !show.ws){ show.espera=0; showConectar(); } });
if(show.papel) setTimeout(function(){ showConectar(); desenharSelo(); if(show.papel==="conduz") show.tRepete=setInterval(function(){ showTransmitir(true); },15000); },800);
