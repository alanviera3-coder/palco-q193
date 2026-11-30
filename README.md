# Repertório Palco — Quintal 193

App de palco da banda: repertório, partituras (ABC) e cifras. **Funciona sem internet** depois da primeira abertura.

**Link do app:** https://alanviera3-coder.github.io/palco-q193/

## Para a banda
1. Abra o link uma vez com internet.
2. Instale: no Android/Chrome, menu ⋮ → *Adicionar à tela inicial* (ou *Instalar app*); no iPhone/Safari, Compartilhar → *Adicionar à Tela de Início*.
3. Antes do show, toque no indicador de versão (ao lado de **Q193**) → **Sincronizar**.
4. No show, tudo funciona offline.

## Para o editor
- Toque no indicador de versão → **Entrar como editor** (código de 6 dígitos chega no e-mail).
- Edite normalmente; o indicador mostra **não publicado**.
- Quando terminar: **Publicar para a banda** e avise no grupo.
- Toda publicação guarda a versão anterior no histórico (tabela `repertorio_historico` no Supabase).

## Estrutura
- `index.html` — o app (gerado por `fonte/build.py` a partir de `fonte/original-artifact.html` + `fonte/sync_novo.js`).
- `sw.js` — service worker (modo offline).
- `vendor/`, `fonts/` — bibliotecas e fontes locais (nada depende de CDN).
- `supabase/schema.sql` — banco (repertório, histórico, editores).

## Sons
Amostras de instrumentos em `sons/` (piano, piano elétrico, violão aço e nylon, guitarra limpa, baixo elétrico) vêm do
[FluidR3_GM](https://github.com/gleitz/midi-js-soundfonts) — licença Creative Commons Attribution 3.0.
Versão de testes do app: https://alanviera3-coder.github.io/palco-q193/beta/
