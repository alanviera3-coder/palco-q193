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

# --- service worker
rep('</body>\n</html>', '<script>if("serviceWorker" in navigator){window.addEventListener("load",function(){navigator.serviceWorker.register("sw.js").catch(function(){});});}</script>\n</body>\n</html>')

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '../palco-q193/index.html')
out.write_text(txt, encoding='utf-8')
print('ok', out, len(txt))
