/* ======================= sincronização da banda (Supabase) =======================
   Modelo: o repertório oficial fica numa linha só no Supabase (tabela repertorio, id=1).
   - Todo mundo: "Sincronizar" baixa a versão oficial e guarda no aparelho (funciona offline depois).
   - Editor (login por código no e-mail): "Publicar" envia o repertório deste aparelho como nova versão.
   - Cada publicação guarda a anterior no histórico (tabela repertorio_historico).
*/
var SB_URL="__SB_URL__", SB_KEY="__SB_KEY__";
var CHAVE_SYNC="repertorio-chx:sync";
var sync={ativo:false,pode:null,versao:0,em:null,sujo:false,sessao:null,editor:false,ocupado:false,
          remotaVersao:0,remotaEm:null,banner:null,online:navigator.onLine};
(function(){ try{ var s=JSON.parse(localStorage.getItem(CHAVE_SYNC)||"{}");
  sync.versao=s.versao||0; sync.em=s.em||null; sync.sujo=!!s.sujo; sync.sessao=s.sessao||null; sync.editor=!!s.editor;
}catch(e){} })();
function gravarSync(){ try{ localStorage.setItem(CHAVE_SYNC,JSON.stringify({versao:sync.versao,em:sync.em,sujo:sync.sujo,sessao:sync.sessao,editor:sync.editor})); }catch(e){} }

function docDe(m){
  return {titulo:m.titulo||"",tom:m.tom||"",comeca:m.comeca||"",obs:m.obs||"",notas:m.notas||"",
          abc:m.abc||"",compasso:m.compasso||"",bpm:m.bpm||"",
          tipo:m.tipo||"",semNumero:!!m.semNumero,rotulo:m.rotulo||""};
}
function pacoteLocal(){
  var mus={}; acervo.forEach(function(m){ mus[m.id]=docDe(m); });
  return {musicas:mus,ordem:acervo.map(function(m){return m.id;}),
          setlists:setlists.map(function(s){return {id:s.id,nome:s.nome,ordem:s.ordem.slice()};})};
}
function dataCurta(iso){
  if(!iso) return "";
  try{ var d=new Date(iso); function z(n){return (n<10?"0":"")+n;} return z(d.getDate())+"/"+z(d.getMonth()+1)+" "+z(d.getHours())+":"+z(d.getMinutes()); }catch(e){ return ""; }
}
function estado(txt,cls){ var e=$("estado"); e.querySelector("span").textContent=txt; e.className="estado "+(cls||""); }
function atualizarEstado(){
  if(sync.ocupado){ estado("sincronizando…",""); return; }
  if(sync.sujo){ estado(sync.editor?"não publicado":"alterado aqui","leitura"); return; }
  if(sync.remotaVersao>sync.versao){ estado("nova versão disponível","leitura"); return; }
  if(!sync.versao){ estado(sync.online?"não sincronizado":"offline","erro"); return; }
  estado("v"+sync.versao+" · "+dataCurta(sync.em)+(sync.online?"":" · offline"),"ok");
}
function desenharBanner(area){
  if(!sync.banner) return;
  var b=el("div"); b.id="banner";
  b.appendChild(el("div",null,sync.banner.texto));
  if(sync.banner.botao){ var bt=el("button","bt forte",sync.banner.botao); bt.onclick=sync.banner.fn; b.appendChild(bt); }
  area.appendChild(b);
}
function redesenhar(){
  if(editando){ desenharProxima(); } else desenhar();
  if($("painel").classList.contains("aberto")) desenharPainel();
}
function marcarSujo(){ if(!sync.sujo){ sync.sujo=true; gravarSync(); atualizarEstado(); } }

/* ---- HTTP ---- */
function sbReq(caminho,opt){
  opt=opt||{};
  var h={"apikey":SB_KEY,"Content-Type":"application/json"};
  if(opt.auth && sync.sessao) h["Authorization"]="Bearer "+sync.sessao.access_token;
  if(opt.prefer) h["Prefer"]=opt.prefer;
  return fetch(SB_URL+caminho,{method:opt.method||"GET",headers:h,body:opt.body?JSON.stringify(opt.body):undefined,cache:"no-store"})
  .then(function(r){
    return r.text().then(function(t){
      var j=null; try{ j=t?JSON.parse(t):null; }catch(e){}
      if(!r.ok){ var err=new Error((j&&(j.msg||j.message||j.error_description||j.error))||("HTTP "+r.status)); err.status=r.status; err.corpo=j; throw err; }
      return j;
    });
  });
}
function tokenValido(){
  var s=sync.sessao; if(!s) return Promise.reject(new Error("sem sessão"));
  if(s.expires_at && s.expires_at*1000 > Date.now()+60000) return Promise.resolve();
  return sbReq("/auth/v1/token?grant_type=refresh_token",{method:"POST",body:{refresh_token:s.refresh_token}})
  .then(function(j){ guardarSessao(j); }, function(e){
    if(e.status===400||e.status===401){ sync.sessao=null; sync.editor=false; gravarSync(); }
    throw e;
  });
}
function guardarSessao(j){
  sync.sessao={access_token:j.access_token,refresh_token:j.refresh_token,
               expires_at:j.expires_at||Math.floor(Date.now()/1000)+(j.expires_in||3600),
               email:(j.user&&j.user.email)||(sync.sessao&&sync.sessao.email)||""};
  gravarSync();
}

/* ---- verificar / baixar ---- */
function verificarNovidade(auto){
  if(!navigator.onLine){ sync.online=false; atualizarEstado(); return Promise.resolve(); }
  return sbReq("/rest/v1/repertorio?id=eq.1&select=versao,atualizado_em").then(function(r){
    sync.online=true;
    var row=r&&r[0]; if(!row){ sync.remotaVersao=0; atualizarEstado(); return; }
    sync.remotaVersao=row.versao; sync.remotaEm=row.atualizado_em;
    if(row.versao>sync.versao){
      if(auto && !sync.versao && !sync.sujo){ return sincronizar(true); }
      sync.banner={texto:"Repertório atualizado em "+dataCurta(row.atualizado_em)+".",botao:"Sincronizar",fn:function(){ sincronizar(); }};
      if(!editando) desenhar();
    } else if(sync.banner){ sync.banner=null; if(!editando) desenhar(); }
    atualizarEstado();
  }, function(){ sync.online=false; atualizarEstado(); });
}
function sincronizar(forcar){
  if(sync.ocupado) return Promise.resolve();
  if(!navigator.onLine){ toast("Sem internet — usando a versão guardada neste aparelho"); return Promise.resolve(); }
  if(sync.sujo && !forcar){
    confirmar("Sincronizar agora?",
      sync.editor ? "Você tem alterações NÃO publicadas neste aparelho. Sincronizar troca tudo pela versão da banda e essas alterações se perdem. Para mantê-las, use Publicar."
                  : "As alterações feitas neste aparelho serão substituídas pela versão oficial da banda.",
      "Sincronizar",function(){ sincronizar(true); });
    return Promise.resolve();
  }
  sync.ocupado=true; atualizarEstado();
  return sbReq("/rest/v1/repertorio?id=eq.1&select=versao,atualizado_em,dados").then(function(r){
    sync.ocupado=false;
    var row=r&&r[0];
    if(!row){ toast("A banda ainda não tem repertório publicado"); atualizarEstado(); return; }
    aplicarDados(row.dados||{});
    sync.versao=row.versao; sync.em=row.atualizado_em; sync.remotaVersao=row.versao; sync.remotaEm=row.atualizado_em;
    sync.sujo=false; sync.banner=null; gravarSync();
    toast("Repertório sincronizado — "+acervo.length+" músicas");
    atualizarEstado(); redesenhar();
  }, function(e){ sync.ocupado=false; atualizarEstado(); toast("Não consegui sincronizar: "+e.message); });
}
function aplicarDados(d){
  var musicas=d.musicas||{}, ordem=(d.ordem||[]).slice();
  Object.keys(musicas).forEach(function(id){ if(ordem.indexOf(id)===-1) ordem.push(id); });
  var antigo={}; acervo.forEach(function(m){ antigo[m.id]=m; });
  var musAtual=lista()[idx], mudouPes=false;
  acervo=ordem.filter(function(id){ return musicas[id]; }).map(function(id){
    var src=musicas[id], n=normalizar(src); n.id=id;
    if((src.patch||src.timbre) && !pessoal.musicas[id]){ pessoal.musicas[id]={patch:src.patch||"",timbre:src.timbre||""}; mudouPes=true; }
    if(antigo[id] && antigo[id].transp) n.transp=antigo[id].transp;
    return n;
  });
  setlists=(d.setlists||[]).map(normSet);
  if(atual && !setlistAtual()) atual=null;
  acervo.forEach(function(m){ if(selec[m.id]===undefined) selec[m.id]=true; });
  var i2=musAtual?lista().map(function(m){return m.id;}).indexOf(musAtual.id):-1;
  idx = i2>-1 ? i2 : Math.min(idx, Math.max(0,lista().length-1));
  hist={};
  if(mudouPes) salvarPessoal();
  gravarLocal();
}

/* ---- publicar (editor) ---- */
function publicar(confirmado){
  if(!sync.sessao){ entrarEditor(); return; }
  if(!navigator.onLine){ toast("Sem internet — publique quando tiver conexão. Suas alterações ficam guardadas aqui."); return; }
  if(sync.ocupado) return;
  sync.ocupado=true; atualizarEstado();
  tokenValido().then(function(){
    return sbReq("/rest/v1/repertorio?id=eq.1&select=versao,atualizado_em");
  }).then(function(r){
    var row=r&&r[0], rv=row?row.versao:0;
    if(rv>sync.versao && !confirmado){
      sync.ocupado=false; atualizarEstado();
      confirmar("Publicar por cima?","A versão da banda (v"+rv+", "+dataCurta(row.atualizado_em)+") é mais nova que a que você baixou (v"+sync.versao+"). Publicar substitui ela pela deste aparelho. A anterior fica guardada no histórico.","Publicar",function(){ publicar(true); });
      return null;
    }
    var corpo={dados:pacoteLocal(),atualizado_por:sync.sessao.email||""};
    var p = row ? sbReq("/rest/v1/repertorio?id=eq.1",{method:"PATCH",auth:true,prefer:"return=representation",body:corpo})
                : sbReq("/rest/v1/repertorio",{method:"POST",auth:true,prefer:"return=representation",body:Object.assign({id:1},corpo)});
    return p.then(function(res){
      var nv=res&&res[0];
      if(!nv) throw new Error("sem permissão de editor para este e-mail");
      sync.versao=nv.versao; sync.em=nv.atualizado_em; sync.remotaVersao=nv.versao; sync.remotaEm=nv.atualizado_em;
      sync.sujo=false; sync.banner=null; sync.editor=true; sync.ocupado=false; gravarSync();
      atualizarEstado(); redesenhar();
      toast("Publicado — v"+nv.versao+". Avise a banda para sincronizar.");
      return nv;
    });
  }).catch(function(e){
    sync.ocupado=false; atualizarEstado();
    if(e.status===401||e.status===403||/JWT|sem sess/.test(e.message)){ toast("Sessão expirada — entre de novo"); entrarEditor(publicar); return; }
    toast("Não consegui publicar: "+e.message);
  });
}

/* ---- login do editor: link enviado por e-mail ---- */
function pedirCampo(titulo,texto,ph,tipo,rotulo,fn){
  var f=document.createDocumentFragment();
  var t=el("div","mtit",""); t.appendChild(el("b",null,titulo)); f.appendChild(t);
  if(texto) f.appendChild(el("div","mtexto",texto));
  var cp=el("div","mcampo"), i=document.createElement("input");
  i.type=tipo||"text"; i.placeholder=ph||""; i.autocomplete="email";
  cp.appendChild(i); f.appendChild(cp);
  var bs=el("div","mbotoes"), c=el("button","bt","Cancelar"); c.onclick=fecharModal; bs.appendChild(c);
  var o=el("button","bt forte",rotulo); o.onclick=function(){ var v=i.value.trim(); if(!v){ i.focus(); return; } fecharModal(); fn(v); };
  i.onkeydown=function(e){ if(e.key==="Enter"){ e.preventDefault(); o.click(); } };
  bs.appendChild(o); f.appendChild(bs); abrirModal(f); setTimeout(function(){ try{ i.focus(); }catch(e){} },50);
}
function aviso(titulo,texto){
  var f=document.createDocumentFragment();
  var t=el("div","mtit",""); t.appendChild(el("b",null,titulo)); f.appendChild(t);
  f.appendChild(el("div","mtexto",texto));
  var bs=el("div","mbotoes"), o=el("button","bt forte","Ok"); o.onclick=fecharModal; bs.appendChild(o); f.appendChild(bs); abrirModal(f);
}
function entrarEditor(){
  if(!navigator.onLine){ toast("Precisa de internet para entrar"); return; }
  var ult=""; try{ ult=localStorage.getItem("repertorio-chx:email")||""; }catch(e){}
  pedirCampo("Entrar como editor","Voc\u00EA recebe um link no e-mail. Abra o e-mail NESTE aparelho e toque no link \u2014 o app abre j\u00E1 com voc\u00EA como editor.","seu@email.com","email","Enviar link",function(email){
    try{ localStorage.setItem("repertorio-chx:email",email); }catch(e){}
    sbReq("/auth/v1/otp",{method:"POST",body:{email:email,create_user:false}}).then(function(){
      aviso("Link enviado","Abra o e-mail de "+email+" neste aparelho (confira o spam) e toque em \u201CSign in\u201D. Suas altera\u00E7\u00F5es n\u00E3o publicadas continuam guardadas aqui.");
    }, function(e){
      if(e.status===429) toast("Muitos pedidos \u2014 espere alguns minutos");
      else if(e.status===422||e.status===400) toast("Este e-mail n\u00E3o est\u00E1 autorizado");
      else toast("N\u00E3o consegui enviar o link: "+e.message);
    });
  });
}
function lerRetornoLogin(){
  var h=location.hash||"";
  if(h.indexOf("access_token=")===-1 && h.indexOf("error")===-1) return;
  var q={}; h.replace(/^#/,"").split("&").forEach(function(par){ var kv=par.split("="); q[decodeURIComponent(kv[0])]=decodeURIComponent((kv[1]||"").replace(/\+/g," ")); });
  try{ history.replaceState(null,"",location.pathname+location.search); }catch(e){}
  if(q.error||q.error_description){ toast("Link de login inv\u00E1lido ou vencido \u2014 pe\u00E7a outro"); return; }
  guardarSessao({access_token:q.access_token,refresh_token:q.refresh_token,expires_in:Number(q.expires_in)||3600,expires_at:Number(q.expires_at)||0});
  sbReq("/auth/v1/user",{auth:true}).then(function(u){
    if(u && u.email){ sync.sessao.email=u.email; }
    return sbReq("/rest/v1/editores?select=email",{auth:true});
  }).then(function(r){
    sync.editor=!!(r && r.length); gravarSync(); atualizarEstado();
    toast(sync.editor ? "Voc\u00EA entrou como editor \u2014 pode publicar" : "Este e-mail n\u00E3o tem permiss\u00E3o de editor");
    if(!sync.editor){ sync.sessao=null; gravarSync(); }
  }).catch(function(e){ toast("N\u00E3o consegui confirmar o login: "+e.message); });
}
function sairEditor(){ sync.sessao=null; sync.editor=false; gravarSync(); atualizarEstado(); toast("Saiu do modo editor"); }


/* ---- histórico de versões (só editor) ---- */
function menuHistorico(){
  if(!sync.sessao){ entrarEditor(); return; }
  if(!navigator.onLine){ toast("Precisa de internet para ver o histórico"); return; }
  toast("Carregando histórico…");
  tokenValido().then(function(){
    return Promise.all([
      sbReq("/rest/v1/repertorio?id=eq.1&select=versao,atualizado_em,atualizado_por,ordem:dados->ordem",{auth:true}),
      sbReq("/rest/v1/repertorio_historico?select=id,versao,atualizado_em,atualizado_por,ordem:dados->ordem&order=versao.desc&limit=40",{auth:true})
    ]);
  }).then(function(r){
    var atualR=(r[0]||[])[0], hs=r[1]||[];
    function linha(h){ return "v"+h.versao+" · "+dataCurta(h.atualizado_em)+" · "+((h.ordem||[]).length)+" músicas"+(h.atualizado_por?" · "+String(h.atualizado_por).split("@")[0]:""); }
    var itens=[];
    if(atualR) itens.push({grupo:"Versão oficial agora"},{k:"✓", t:linha(atualR), off:true, fn:function(){}});
    if(hs.length){ itens.push({grupo:"Versões anteriores"}); hs.forEach(function(h){ itens.push({k:"↺", t:linha(h), fn:function(){ menuVersao(h); }}); }); }
    else itens.push({k:"—", t:"Ainda não há versões anteriores", off:true, fn:function(){}});
    abrirModal(menuLista("Histórico de versões","Cada publicação guarda a anterior aqui.",itens));
  }).catch(function(e){ toast("Não consegui abrir o histórico: "+e.message); });
}
function baixarVersao(h){
  return tokenValido().then(function(){ return sbReq("/rest/v1/repertorio_historico?id=eq."+h.id+"&select=dados",{auth:true}); })
    .then(function(r){ var d=r&&r[0]&&r[0].dados; if(!d) throw new Error("versão não encontrada"); return d; });
}
function menuVersao(h){
  abrirModal(menuLista("Versão "+h.versao, dataCurta(h.atualizado_em)+" · "+((h.ordem||[]).length)+" músicas",[
    {k:"◉", t:"Ver neste aparelho (sem publicar)", fn:function(){
      baixarVersao(h).then(function(d){
        aplicarDados(d); marcarSujo(); redesenhar();
        toast("Versão "+h.versao+" aberta só aqui — Publicar torna oficial; Sincronizar volta para a atual");
      }).catch(function(e){ toast("Falhou: "+e.message); });
    }},
    {k:"↺", t:"Restaurar para a banda", perigo:true, fn:function(){
      confirmar("Restaurar a versão "+h.versao+"?","Ela vira a versão oficial para todos. A versão atual fica guardada no histórico e pode ser recuperada.","Restaurar",function(){
        baixarVersao(h).then(function(d){
          return sbReq("/rest/v1/repertorio?id=eq.1",{method:"PATCH",auth:true,prefer:"return=representation",body:{dados:d,atualizado_por:(sync.sessao.email||"")+" (restaurou v"+h.versao+")"}}).then(function(res){
            var nv=res&&res[0]; if(!nv) throw new Error("sem permissão");
            aplicarDados(d); sync.versao=nv.versao; sync.em=nv.atualizado_em; sync.remotaVersao=nv.versao; sync.sujo=false; sync.banner=null; gravarSync();
            atualizarEstado(); redesenhar(); toast("Versão "+h.versao+" restaurada como v"+nv.versao+". Avise a banda para sincronizar.");
          });
        }).catch(function(e){ toast("Não consegui restaurar: "+e.message); });
      });
    }}
  ]));
}

function menuSync(){
  var itens=[
    {k:"↻", t:"Sincronizar (baixar versão da banda)", fn:function(){ sincronizar(); }}
  ];
  if(sync.editor) itens.push({k:"⇧", t:"Publicar para a banda"+(sync.sujo?" •":""), fn:function(){ publicar(); }});
  else itens.push({k:"✎", t:"Entrar como editor", fn:function(){ entrarEditor(); }});
  if(sync.editor) itens.push({k:"\u29D6", t:"Hist\u00F3rico de vers\u00F5es", fn:menuHistorico});
  if(sync.editor) itens.push({k:"✕", t:"Sair do modo editor ("+((sync.sessao&&sync.sessao.email)||"")+")", fn:sairEditor});
  var sub = sync.versao ? ("Versão "+sync.versao+" de "+dataCurta(sync.em)) : "Ainda não sincronizado";
  if(sync.sujo) sub+=" · com alterações locais";
  abrirModal(menuLista("Repertório da banda",sub,itens));
}

function iniciarSync(){
  aplicarMigracao(false);
  lerRetornoLogin();
  window.addEventListener("hashchange",lerRetornoLogin);
  atualizarEstado();
  $("estado").style.cursor="pointer";
  $("estado").onclick=menuSync;
  window.addEventListener("online",function(){ sync.online=true; verificarNovidade(); });
  window.addEventListener("offline",function(){ sync.online=false; atualizarEstado(); });
  document.addEventListener("visibilitychange",function(){ if(document.visibilityState==="visible") verificarNovidade(); });
  if(sync.sessao) tokenValido().catch(function(){});
  setInterval(function(){ if(document.visibilityState==="visible") verificarNovidade(); },120000);
  verificarNovidade(true);
}
