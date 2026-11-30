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
  function pertoDeNota(x,y){
    return (d._sel||[]).some(function(s){
      if(!s.g || !s.g.getBoundingClientRect) return false;
      var r=s.g.getBoundingClientRect();
      var dx=Math.max(r.left-x,0,x-r.right), dy=Math.max(r.top-y,0,y-r.bottom);
      return dx<22 && dy<26;
    });
  }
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
    } else if(l.length===1 && !pertoDeNota(e.clientX,e.clientY)){
      var a1=area(); pan={x:e.clientX,y:e.clientY,sx:a1?a1.scrollLeft:0,sy:a1?a1.scrollTop:0,dx:d.scrollLeft};
    }
  },true);
  d.addEventListener("pointermove",function(e){
    if(!dedos[e.pointerId]) return;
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
    delete dedos[e.pointerId];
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
