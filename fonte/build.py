import re, sys, json, pathlib
src = pathlib.Path('original.html').read_text(encoding='utf-8')
lines = src.split('\n')
# remove claude.ai wrapper line 1 and trailing wrapper
assert lines[0].startswith('<!doctype html><html><head><meta charset=utf8>')
lines = lines[1:]
txt = '\n'.join(lines)
assert txt.rstrip().endswith('</html>\n\n</body></html>') or txt.rstrip().endswith('</body></html>')
txt = txt.rstrip()
txt = txt[:txt.rfind('</body></html>')].rstrip() + '\n'
assert txt.rstrip().endswith('</html>')

def rep(a, b, count=1):
    global txt
    n = txt.count(a)
    if n != count:
        sys.exit(f'ERRO: esperava {count} ocorrência(s), achei {n}: {a[:80]!r}')
    txt = txt.replace(a, b)

cfg = json.loads(pathlib.Path('config.json').read_text())

# --- head: fontes locais, manifest, PWA
rep('<link rel="preconnect" href="https://fonts.googleapis.com">\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;600;800&family=Caveat:wght@600;700&display=swap" rel="stylesheet">',
    '<link href="fonts/fonts.css" rel="stylesheet">\n<link rel="manifest" href="manifest.webmanifest">\n<meta name="theme-color" content="#0d1117">\n<link rel="icon" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/icon-192.png">\n<meta name="apple-mobile-web-app-capable" content="yes">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">')

# --- bibliotecas locais (com CDN de reserva)
rep('var ABC_URLS=["https://cdn.jsdelivr.net/npm/abcjs@6.7.2/dist/abcjs-basic-min.js",',
    'var ABC_URLS=["vendor/abcjs-basic-min.js","https://cdn.jsdelivr.net/npm/abcjs@6.7.2/dist/abcjs-basic-min.js",')
rep('carregarScript("https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js")', 'carregarScript("vendor/jszip.min.js")')
rep('var base="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/";', 'var base="vendor/";')
rep('var LIBS={h2c:"https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js",', 'var LIBS={h2c:"vendor/html2canvas.min.js",')
rep('pdf:"https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"};', 'pdf:"vendor/jspdf.umd.min.js"};')

# --- gravar(): sem envio automático; marca como alterado
rep('  if(sync.ativo && sync.pode!==false){ sync.sujo=true; clearTimeout(tSync); tSync=setTimeout(enviarDiff,600); }\n',
    '  marcarSujo();\n')
rep('  if(sync.pRef){ clearTimeout(tPes); tPes=setTimeout(enviarPessoal,600); }\n', '')

# --- troca o módulo de sincronização
ini = txt.index('/* ======================= banco da banda ======================= */')
fim = txt.index('/* ======================= navegação e eventos ======================= */')
novo = pathlib.Path('sync_novo.js').read_text(encoding='utf-8')
novo = novo.replace('__SB_URL__', cfg['url']).replace('__SB_KEY__', cfg['anon'])
txt = txt[:ini] + novo + '\n' + txt[fim:]

# --- menu geral: item de sincronização no topo
rep('  abrirModal(menuLista("","",[\n    {k:"\\u26BF"',
    '  abrirModal(menuLista("","",[\n    {k:"\\u21BB", t:"Repert\\u00F3rio da banda (sincronizar / publicar)", fn:menuSync},\n    {sep:true},\n    {k:"\\u26BF"')

# --- instrumentos com amostras reais
rep('function vozMelodia(ctx,dest,t,dur,midi){', 'function vozMelodiaSynth(ctx,dest,t,dur,midi){')
rep('function vozHarmonia(ctx,dest,t,dur,ac,curto){\n  if(!ac) return;', 'function vozHarmoniaSynth(ctx,dest,t,dur,ac,curto,semBaixo){\n  if(!ac) return;')
rep('  var b=ctx.createOscillator(), gb=ctx.createGain(); b.type="sine"; b.frequency.value=hz(36+ac.baixo);\n  gb.gain.setValueAtTime(0,t); gb.gain.linearRampToValueAtTime(curto?0.3:0.24,t+0.012);',
    '  if(semBaixo) return;\n  var b=ctx.createOscillator(), gb=ctx.createGain(); b.type="sine"; b.frequency.value=hz(36+ac.baixo);\n  gb.gain.setValueAtTime(0,t); gb.gain.linearRampToValueAtTime(curto?0.3:0.24,t+0.012);')
inst = pathlib.Path('instrumentos.js').read_text(encoding='utf-8')
rep('function achatar(a,out){', inst + '\nfunction achatar(a,out){')
# baixo independente da harmonia
rep('      else if(s.tipo==="acorde" && playCfg.harmonia) vozHarmonia(ctx,player.mestre,t,dur,s.ac,false);\n      else if(s.tipo==="stab" && playCfg.harmonia) vozHarmonia(ctx,player.mestre,t,0.16,s.ac,true);',
    '      else if(s.tipo==="acorde" && (playCfg.harmonia||playCfg.baixo)) vozHarmonia(ctx,player.mestre,t,dur,s.ac,false);\n      else if(s.tipo==="stab" && (playCfg.harmonia||playCfg.baixo)) vozHarmonia(ctx,player.mestre,t,0.16,s.ac,true);')
rep('  if(playCfg.harmonia){\n    var ant=null;', '  if(playCfg.harmonia||playCfg.baixo){\n    var ant=null;')
rep('if(!playCfg.harmonia && !playCfg.melodia && !playCfg.metro){ toast("Marque harmonia, melodia ou metrônomo"); return; }',
    'if(!playCfg.harmonia && !playCfg.melodia && !playCfg.baixo && !playCfg.metro){ toast("Marque melodia, harmonia, baixo ou metrônomo"); return; }')
# sala (reverb leve)
rep('  var comp=ctx.createDynamicsCompressor(); mestre.connect(comp); comp.connect(ctx.destination);',
    '  var comp=ctx.createDynamicsCompressor(); comp.threshold.value=-14; comp.ratio.value=4; mestre.connect(comp); var saidaF=ctx.createGain(); saidaF.gain.value=1.7; comp.connect(saidaF); saidaF.connect(ctx.destination); ligarSala(ctx,mestre,comp);')
# esperar amostras antes de tocar
rep('function tocar(opts){\n  opts=opts||{};', """function tocar(opts){
  var AC0=window.AudioContext||window.webkitAudioContext;
  if(AC0){ if(!player.ctx) player.ctx=new AC0(); try{ player.ctx.resume(); }catch(e){} }
  var falta=instrumentosUsados().filter(function(k){ return !instrPronto(k); });
  if(!falta.length) return tocarJa(opts);
  toast("Carregando sons\\u2026");
  var pronto=false;
  Promise.race([Promise.all(falta.map(carregarInstr)), new Promise(function(r){ setTimeout(r,5000); })]).then(function(){ if(!pronto){ pronto=true; tocarJa(opts); } });
}
function tocarJa(opts){
  opts=opts||{};""")
# botões na barra do player
rep('  op("harmonia","Harmonia"); op("melodia","Melodia");', '  op("melodia","Melodia"); op("harmonia","Harmonia"); op("baixo","Baixo");\n  var bSons=el("button","op sons","\\u266B Sons"); bSons.title="Escolher piano, viol\\u00E3o, guitarra, baixo"; bSons.onclick=menuSons; b.appendChild(bSons);')
rep('</style>\n</head>', '.player button.sons{border:1px solid currentColor;border-radius:999px;padding:6px 12px;background:transparent;font:inherit;font-weight:600;cursor:pointer;opacity:.85}\n.player button.sons:hover{opacity:1}\n.mcampo select{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid #c8ccd2;background:#fff;color:#111}\n</style>\n</head>')
# --- editor: largura correta, zoom e gestos
gestos = pathlib.Path('editor_gestos.js').read_text(encoding='utf-8')
rep('function excede(svg){', '/* abcjs: com escala < 1 a largura vale em pixels; com escala >= 1 e multiplicada pela escala e soma ~58 unidades */\nfunction larguraPauta(w,esc){ return Math.max(150, esc<1 ? Math.floor(w-10) : Math.floor(w/esc)-64); }\n' + gestos + '\nfunction excede(svg){')
# leitura: largura real; se não couber, menos compassos por linha (até 1) ou quebra automática
rep('  var w=d.clientWidth||720;\n  var noPdf0=', '  var w=larguraUtil(d)||720;\n  var noPdf0=')
rep('  var sw=Math.max(220,Math.floor(w/esc)-6);', '  var sw=noPdf?Math.max(220,Math.floor(w/esc)-6):larguraPauta(w,esc);')
rep('    posDesenho(svg);\n    if(refl && plR>2 && excede(svg)){', '    posDesenho(svg);\n    if(!noPdf){ d.style.width=""; }\n    if(refl && plR>2 && excede(svg)){')
rep('      wrap: (w<560 && !noPdf && !refl) ? {minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:2} : undefined,',
    '      wrap: (!noPdf && !refl && (w<560 || d._quebra)) ? {minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:(w<560?2:4)} : undefined,')
rep('    if(refl && plR>2 && excede(svg)){ d._pl=plR-1; desenharPartitura(d); return; }',
    '    if(refl && plR>1 && excede(svg)){ d._pl=plR-1; desenharPartitura(d); return; }\n    if(!refl && !noPdf && !d._quebra && excede(svg)){ d._quebra=true; desenharPartitura(d); return; }')
# editor: idem
rep('  var w=d.clientWidth||700, esc=Math.max(.75,Math.min(1.6,tam/36)), cor="#111";', '  var w=larguraUtil(d)||700, esc=Math.max(.6,Math.min(2.2,tam/36)), cor="#111";')
rep('      add_classes:true, scale:esc, staffwidth:Math.max(220,Math.floor(w/esc)-6), paddingleft:0,', '      add_classes:true, scale:esc, staffwidth:larguraPauta(w,esc), paddingleft:0,')
rep('      wrap: (w<560 && corpoR===null) ? {minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:2} : undefined,',
    '      wrap: (corpoR===null && (w<560 || d._quebra)) ? {minSpacing:1.4,maxSpacing:2.6,preferredMeasuresPerLine:(w<560?2:4)} : undefined,')
rep('  ligarArrastoHorizontal(d);\n  desenharMarcas(d);\n  posDesenho(d.querySelector("svg"));', '  ligarArrastoHorizontal(d); ligarGestosPauta(d);\n  desenharMarcas(d);\n  posDesenho(d.querySelector("svg"));\n  d.style.width="";')
rep('  if(corpoR!==null && nPL>2 && excede(d.querySelector("svg"))){ d._pl=nPL-1; desenharPautaEd(); return; }',
    '  if(corpoR!==null && nPL>1 && excede(d.querySelector("svg"))){ d._pl=nPL-1; desenharPautaEd(); return; }\n  if(corpoR===null && !d._quebra && excede(d.querySelector("svg"))){ d._quebra=true; desenharPautaEd(); return; }')
# zoom muda o tamanho: volta a tentar mais compassos por linha
rep('function mudarTamanho(novo){', 'function mudarTamanho(novo){\n  if(pautaEd){ pautaEd._pl=99; pautaEd._quebra=false; }')
# barra do topo cabe no celular
rep('@media (max-width:480px){ .estado span{display:none} }', '.partitura svg{overflow:visible;max-width:none!important}\n.pauta-ed{overflow-x:auto!important;overflow-y:hidden!important}\n@media (max-width:480px){ .estado span{display:none} .tb{min-width:36px;height:40px} #barra{gap:1px;padding-left:4px;padding-right:4px} }')
rep('  [].slice.call(area.querySelectorAll(".partitura")).forEach(function(d){ if(d._mus){ d.innerHTML=""; d.classList.add("pend"); } });',
    '  [].slice.call(area.querySelectorAll(".partitura")).forEach(function(d){ d._pl=99; d._quebra=false; if(d.classList.contains("pauta-ed")){ desenharPautaEd(); return; } if(d._mus){ d.innerHTML=""; d.classList.add("pend"); } });')
rep('function excede(svg){\n  if(!svg) return false;\n  var r=svg.getBoundingClientRect(), mx=0;',
    'function excede(svg){\n  if(!svg) return false;\n  var host=(svg.closest&&svg.closest(".partitura"))||svg, r=host.getBoundingClientRect(), mx=0;\n  try{ var cs=getComputedStyle(host); r={right:r.right-parseFloat(cs.paddingRight)-parseFloat(cs.borderRightWidth)}; }catch(e){}')
# --- layout compacto
css = pathlib.Path('layout.css').read_text(encoding='utf-8')
rep('</style>\n</head>', css + '</style>\n</head>')
rep('  var b=el("div","player");', '  var b=el("div","player"+(playCfg.abertas?" aberta":""));')
txt=txt.replace('bSons.onclick=menuSons; b.appendChild(bSons);', 'bSons.onclick=menuSons; b.appendChild(bSons);\n  var bOp=el("button","tgl",playCfg.abertas?"\\u25B4 Menos":"\\u2699 Op\\u00E7\\u00F5es"); bOp.title="Melodia, harmonia, baixo, metr\\u00F4nomo, loop, velocidade"; bOp.onclick=function(){ playCfg.abertas=!playCfg.abertas; salvarPlayCfg(); [].slice.call(document.querySelectorAll(".player")).forEach(function(x){ x.classList.toggle("aberta",!!playCfg.abertas); }); [].slice.call(document.querySelectorAll(".player button.tgl")).forEach(function(x){ x.textContent=playCfg.abertas?"\\u25B4 Menos":"\\u2699 Op\\u00E7\\u00F5es"; }); }; b.appendChild(bOp);',1)
# cursor sempre visível acima do teclado
rep('function aposEditarAbc(imediato){', """function cursorVisivel(){
  var d=pautaEd, a=document.getElementById("folha-area"); if(!d || !a || !editando) return;
  var alvo=d.querySelector(".abcjs-note_selected,.cursor-ed,.cursor-fim"); if(!alvo) return;
  var r=alvo.getBoundingClientRect(), ra=a.getBoundingClientRect();
  if(!r.height) return;
  if(r.bottom>ra.bottom-24) a.scrollTop+=r.bottom-ra.bottom+Math.min(140,ra.height*0.35);
  else if(r.top<ra.top+16) a.scrollTop-=ra.top-r.top+60;
}
function aposEditarAbc(imediato){""")
rep('  if(imediato) desenharPautaEd(); else tPrev=setTimeout(desenharPautaEd,120);\n}', '  if(imediato){ desenharPautaEd(); setTimeout(cursorVisivel,30); } else tPrev=setTimeout(function(){ desenharPautaEd(); setTimeout(cursorVisivel,30); },120);\n}')
# --- teclado MIDI
midijs = pathlib.Path('midi.js').read_text(encoding='utf-8')
rep('function achatar(a,out){', midijs + '\nfunction achatar(a,out){')
rep('function desenhar(){\n  pararPlayer(true);', 'function desenhar(){\n  pararPlayer(true);\n  setTimeout(midiTrocaMusica,0);')
rep('    {k:"\\u21BB", t:"Repert\\u00F3rio da banda (sincronizar / publicar)", fn:menuSync},', '    {k:"\\u21BB", t:"Repert\\u00F3rio da banda (sincronizar / publicar)", fn:menuSync},\n    {k:"\\uD83C\\uDFB9", t:"Teclado MIDI", fn:menuMidi},')
rep('  acoes.appendChild(bc);', '  acoes.appendChild(bc);\n  var bmi=el("button","bt","\\uD83C\\uDFB9 Teclado MIDI"); bmi.id="b-midi"; bmi.onclick=menuMidi; acoes.appendChild(bmi); setTimeout(atualizarEstadoMidi,0);')
# --- modo show
showjs = pathlib.Path('show.js').read_text(encoding='utf-8')
rep('function achatar(a,out){', showjs + '\nfunction achatar(a,out){')
rep('  setTimeout(midiTrocaMusica,0);', '  setTimeout(midiTrocaMusica,0); setTimeout(showMudou,0);')
rep('    {k:"\\uD83C\\uDFB9", t:"Teclado MIDI", fn:menuMidi},', '    {k:"\\uD83C\\uDFB9", t:"Teclado MIDI", fn:menuMidi},\n    {k:"\\u25CE", t:"Modo show (todos acompanham)", fn:menuShow},')
rep('</style>\n</head>', '.selo-show{font:inherit;font-size:10.5px;font-weight:800;letter-spacing:.06em;padding:4px 8px;border-radius:999px;border:0;white-space:nowrap;cursor:pointer}\n.selo-show.vivo{background:#e4572e;color:#fff}\n.selo-show.off{background:#555c66;color:#fff}\n</style>\n</head>')
# --- bateria de ensaio
bat = pathlib.Path('bateria.js').read_text(encoding='utf-8')
rep('function achatar(a,out){', bat + '\nfunction achatar(a,out){')
rep('sons.push({t:tb,tipo:"clique",forte:b===0}); }\n  });\n  sons.sort(', 'sons.push({t:tb,tipo:"clique",forte:b===0,b:b}); }\n  });\n  sons.sort(')
rep('      else if(s.tipo==="clique" && playCfg.metro) vozClique(ctx,player.mestre,t,s.forte);', '      else if(s.tipo==="clique"){ if(playCfg.metro) vozClique(ctx,player.mestre,t,s.forte); if(playCfg.groove) vozGroove(ctx,player.mestre,t,s.b,lt.beat/1000); }')
rep('if(!playCfg.harmonia && !playCfg.melodia && !playCfg.baixo && !playCfg.metro){', 'if(!playCfg.harmonia && !playCfg.melodia && !playCfg.baixo && !playCfg.metro && !playCfg.groove){')
# --- limpeza: ramo antigo de figura em digitarAbc nunca roda (novosComandos sempre trata fig: e retorna true)
rep('  if(/^fig:/.test(v)){\n    figSel=parseFloat(v.slice(4));\n    if(notaSel) trocarSel(function(t){ return trocaDur(t,figSel); });\n    aposEditarAbc(true); montarTeclado("abc"); return;\n  }\n', '')
# --- microfone
micjs = pathlib.Path('microfone.js').read_text(encoding='utf-8')
rep('function achatar(a,out){', micjs + '\nfunction achatar(a,out){')
rep('acoes.appendChild(bmi); setTimeout(atualizarEstadoMidi,0);', 'acoes.appendChild(bmi); setTimeout(atualizarEstadoMidi,0);\n  var bmic=el("button","bt","\\uD83C\\uDFA4 Cantar / tocar"); bmic.title="Cante ou toque uma nota no microfone e ela entra na partitura"; bmic.onclick=iniciarMic; acoes.appendChild(bmic);')
# --- service worker
rep('</body>\n</html>', '<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});}</script>\n</body>\n</html>')

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '../palco-q193/index.html')
out.write_text(txt, encoding='utf-8')
print('ok', out, len(txt))
