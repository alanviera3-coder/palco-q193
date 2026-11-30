/* ======================= largura da pauta e gestos no editor ======================= */
/* largura realmente disponível (não confia na largura que o abcjs grava na própria caixa) */
function larguraUtil(d){
  try{
    d.style.width="";
    var p=d.parentElement; if(!p) return d.clientWidth;
    var cp=getComputedStyle(p), cd=getComputedStyle(d);
    var w=p.clientWidth-parseFloat(cp.paddingLeft)-parseFloat(cp.paddingRight)
          -parseFloat(cd.paddingLeft)-parseFloat(cd.paddingRight)-parseFloat(cd.borderLeftWidth)-parseFloat(cd.borderRightWidth);
    return Math.max(180,Math.floor(w));
  }catch(e){ return d.clientWidth; }
}
function mudarTamanho(novo){
  novo=Math.max(18,Math.min(72,Math.round(novo)));
  if(novo===tam) return false;
  tam=novo; document.documentElement.style.setProperty("--nota",tam+"px"); gravarCfg();
  return true;
}
/* gestos: dois dedos = aproximar/afastar e mover; um dedo longe das notas = mover a página */
function ligarGestosPauta(d){
  if(d._gestos) return; d._gestos=true;
  var dedos={}, pinca=null, pan=null;
  function area(){ return document.getElementById("folha-area"); }
  function notaPerto(x,y){
    var melhor=null, md=1e9;
    (d._sel||[]).forEach(function(s){
      if(!s.g || !s.g.getBoundingClientRect) return;
      var r=s.g.getBoundingClientRect();
      var dx=Math.max(r.left-x,0,x-r.right), dy=Math.max(r.top-y,0,y-r.bottom);
      if(dx<22 && dy<26 && dx+dy*1.5<md){ md=dx+dy*1.5; melhor=s; }
    });
    return melhor;
  }
  function pertoDeNota(x,y){ return !!notaPerto(x,y); }
  function listaDedos(){ return Object.keys(dedos).map(function(k){ return dedos[k]; }); }
  function dist(a,b){ return Math.hypot(a.x-b.x,a.y-b.y); }
  function fimPinca(){
    if(!pinca) return;
    var f=pinca.f; d.style.transform=""; d.style.transformOrigin="";
    var p=pinca; pinca=null;
    if(Math.abs(f-1)>0.06 && mudarTamanho(tam*f)){ desenharPautaEd(); toast("Tamanho "+Math.round(tam/36*100)+"%"); }
    else if(p) d.style.transform="";
  }
  d.addEventListener("pointerdown",function(e){
    if(e.pointerType==="mouse") return;
    dedos[e.pointerId]={x:e.clientX,y:e.clientY};
    var l=listaDedos();
    if(l.length===2){
      pan=null;
      var a=area(), r=d.getBoundingClientRect();
      pinca={d0:dist(l[0],l[1])||1,f:1,cx:(l[0].x+l[1].x)/2,cy:(l[0].y+l[1].y)/2,sx:a?a.scrollLeft:0,sy:a?a.scrollTop:0};
      d.style.transformOrigin=(pinca.cx-r.left)+"px "+(pinca.cy-r.top)+"px";
      e.preventDefault(); e.stopPropagation();
      fecharLupa();
    } else if(l.length===1){
      var sN=notaPerto(e.clientX,e.clientY);
      if(sN){ if(e.pointerType!=="mouse") iniciarLupa(d,sN.g,sN,e); }
      else { var a1=area(); pan={x:e.clientX,y:e.clientY,sx:a1?a1.scrollLeft:0,sy:a1?a1.scrollTop:0,dx:d.scrollLeft}; }
    }
  },true);
  d.addEventListener("pointermove",function(e){
    if(!dedos[e.pointerId]) return;
    moverLupa(e);
    dedos[e.pointerId]={x:e.clientX,y:e.clientY};
    var a=area(), l=listaDedos();
    if(pinca && l.length>=2){
      var f=Math.max(0.5,Math.min(2.5,dist(l[0],l[1])/pinca.d0));
      pinca.f=f; d.style.transform="scale("+f+")";
      var cx=(l[0].x+l[1].x)/2, cy=(l[0].y+l[1].y)/2;
      if(a){ a.scrollTop=pinca.sy-(cy-pinca.cy); a.scrollLeft=pinca.sx-(cx-pinca.cx); }
      e.preventDefault(); e.stopPropagation(); return;
    }
    if(pan && a){ a.scrollTop=pan.sy-(e.clientY-pan.y); if(d.scrollWidth>d.clientWidth+2) d.scrollLeft=pan.dx-(e.clientX-pan.x); }
  },true);
  function solta(e){
    delete dedos[e.pointerId]; fecharLupa();
    if(pinca && listaDedos().length<2) fimPinca();
    if(!listaDedos().length) pan=null;
  }
  d.addEventListener("pointerup",solta,true);
  d.addEventListener("pointercancel",solta,true);
  /* computador: Ctrl + rodinha aproxima/afasta */
  var tRoda=null;
  d.addEventListener("wheel",function(e){
    if(!(e.ctrlKey||e.metaKey)) return;
    e.preventDefault();
    if(mudarTamanho(tam*(e.deltaY<0?1.08:1/1.08))){ clearTimeout(tRoda); tRoda=setTimeout(desenharPautaEd,120); }
  },{passive:false});
}
/* ---- lupa ao arrastar nota: balão ao lado do dedo com a pauta ampliada e o nome da nota ---- */
var lupa={on:false,el:null,cena:null,clone:null,nota:null,idx:-1,raf:null,t0:null,p0:null,y0:0,meio:6,info:null};
function iniciarLupa(d,g,s,e){
  fecharLupa();
  var svg=d.querySelector("svg"); if(!svg || !g) return;
  lupa.d=d; lupa.nota=g; lupa.x=e.clientX; lupa.y=e.clientY;
  var todas=svg.querySelectorAll(".abcjs-note"); lupa.idx=[].indexOf.call(todas,g);
  var rg=g.getBoundingClientRect(); lupa.y0=rg.top+rg.height/2;
  var st=svg.querySelector(".abcjs-staff"); lupa.meio = st ? Math.max(2,st.getBoundingClientRect().height/8) : 6;
  lupa.p0=null; try{ var a=infoAltura(musEdit.abc.slice(s.ini,s.fim)); if(a) lupa.p0=a.p; }catch(x){}
  lupa.t0=setTimeout(function(){ abrirLupa(); },110);
}
function abrirLupa(){
  var d=lupa.d, svg=d && d.querySelector("svg"); if(!svg) return;
  var W=Math.min(220,window.innerWidth*0.55), H=150;
  var box=el("div","lupa"); box.style.width=W+"px"; box.style.height=H+"px";
  var cena=el("div","lupa-cena partitura"), cl=svg.cloneNode(true);
  cena.appendChild(cl); box.appendChild(cena);
  box.appendChild(el("div","lupa-mira"));
  var info=el("div","lupa-info",""); box.appendChild(info);
  document.body.appendChild(box);
  lupa.el=box; lupa.cena=cena; lupa.clone=cl; lupa.info=info; lupa.on=true; lupa.W=W; lupa.H=H;
  passoLupa();
}
function moverLupa(e){ if(!lupa.d) return; lupa.x=e.clientX; lupa.y=e.clientY; }
function passoLupa(){
  if(!lupa.on) return;
  var d=lupa.d, svg=d.querySelector("svg"), g=lupa.nota;
  if(!svg || !g || !g.isConnected){ fecharLupa(); return; }
  /* copia a nota que está sendo arrastada para o clone */
  var cn=lupa.clone.querySelectorAll(".abcjs-note")[lupa.idx];
  if(cn){ var novo=g.cloneNode(true); cn.parentNode.replaceChild(novo,cn); }
  var cab=g.querySelector(".abcjs-notehead")||g.querySelector("path")||g;
  var Z=2.3, rs=svg.getBoundingClientRect(), rg=cab.getBoundingClientRect();
  var fx=rg.left+rg.width/2, fy=rg.top+rg.height/2;
  lupa.cena.style.width=rs.width+"px"; lupa.cena.style.height=rs.height+"px";
  lupa.cena.style.transform="translate("+(lupa.W/2-(fx-rs.left)*Z)+"px,"+(lupa.H/2-(fy-rs.top)*Z)+"px) scale("+Z+")";
  /* posição do balão: acima e para o lado oposto ao dedo */
  var x = lupa.x < window.innerWidth/2 ? lupa.x+36 : lupa.x-lupa.W-36;
  var y = lupa.y-lupa.H-48;
  var topo=(document.getElementById("barra")||{getBoundingClientRect:function(){return{bottom:0};}}).getBoundingClientRect().bottom+6;
  if(y<topo) y=topo;
  x=Math.max(6,Math.min(window.innerWidth-lupa.W-6,x));
  lupa.el.style.left=x+"px"; lupa.el.style.top=y+"px";
  /* nome da nota pela altura atual */
  if(lupa.p0!==null){
    var mt=/translate\(\s*[-\d.]+[\s,]+([-\d.]+)/.exec(g.getAttribute("transform")||""), k=1;
    try{ k=(g.parentNode.getScreenCTM()||{d:1}).d; }catch(x){}
    var dyTela=mt? parseFloat(mt[1])*k : 0;
    var passos=Math.round(-dyTela/lupa.meio), p=lupa.p0+passos, l=((p%7)+7)%7, oit=4+Math.floor(p/7);
    var arm=armadura(chaveAbc(musEdit.tom)), L="CDEFGAB".charAt(l), ac=arm[L]==="#"?"♯":(arm[L]==="b"?"♭":"");
    lupa.info.textContent=NOMES_PT[l]+ac+oit+(passos? "  ("+(passos>0?"+":"")+passos+")" : "");
  }
  lupa.raf=requestAnimationFrame(passoLupa);
}
function fecharLupa(){
  clearTimeout(lupa.t0); if(lupa.raf) cancelAnimationFrame(lupa.raf);
  if(lupa.el && lupa.el.parentNode) lupa.el.parentNode.removeChild(lupa.el);
  lupa.on=false; lupa.el=null; lupa.d=null; lupa.nota=null; lupa.raf=null;
}
