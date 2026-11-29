'use strict';
/* Tela "Consulta em massa de pacotes": histórico completo de bipagens de muitos pedidos de uma vez. Somente leitura no JMS.
   A chave é a da sessão do JMS que a extensão já captura (não precisa colar). Nada da consulta fica guardado no navegador. */
const $ = id => document.getElementById(id);
const C = Core, Q = CONSULTA;
const LOTE = 100, LINHAS_POR_ARQUIVO = 100000, LIMITE_PASSOS = 400000, MOSTRAR = 400;
let ctrl = null, rodando = false, arquivos = [], R = null, aberto = null, filtro = '';

const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]));
const n0 = v => Number(v || 0).toLocaleString('pt-BR');
const espera = ms => new Promise(r => setTimeout(r, ms));
const tempo = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + 'h ' : '') + String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
const dh = s => (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(s || '') ? s.slice(8, 10) + '/' + s.slice(5, 7) + ' ' + s.slice(11, 16) : s || '—');
const status = (m, erro) => { $('status').textContent = m; $('status').style.color = erro ? '#b00020' : ''; };
const log = t => { $('cqLog').textContent += new Date().toLocaleTimeString('pt-BR') + '  ' + t + '\n'; $('cqLog').scrollTop = 1e9; };

async function lerToken() { const { token: t } = await chrome.storage.session.get(['token']); return C.limparToken(t || ''); }
async function fetchJms(url, init) {
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' }); } catch (_) {}
  if (!tabs.length) return fetch(url, init);
  if (init.signal && init.signal.aborted) throw new C.Cancelado('Cancelado');
  const { signal, ...ini } = init;
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tabs[0].id }, args: [url, ini], func: async (u, i) => { try { const r = await fetch(u, i); return { status: r.status, ok: r.ok, texto: await r.text() }; } catch (e) { return { erro: String(e) }; } } });
  const r = res && res.result;
  if (!r) throw new TypeError('sem resposta da aba do JMS');
  if (r.erro) throw new TypeError(r.erro);
  return { status: r.status, ok: r.ok, text: async () => r.texto, json: async () => JSON.parse(r.texto) };
}

function salvar(a) { const l = document.createElement('a'); l.href = URL.createObjectURL(a.blob); l.download = a.nome; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); }
function guardar(blob, nome) { const a = { blob, nome }; arquivos.push(a); salvar(a); log('Arquivo gerado: ' + nome); }

function contagem() { const n = Q.lerPedidos($('cqPedidos').value).length; $('cqContagem').textContent = n0(n) + ' pedido(s) · repetidos são ignorados' + (n ? ' · ' + n0(Math.ceil(n / LOTE)) + ' lote(s)' : ''); }

async function iniciar() {
  if (rodando) return;
  const ids = Q.lerPedidos($('cqPedidos').value);
  if (!ids.length) { status('Cole pelo menos um número de pedido.', true); return; }
  const token = await lerToken();
  if (!token) { alert('Sem token do JMS\nAbra o JMS, navegue em qualquer tela e tente de novo.'); return; }
  const base = $('cqBase').value.trim() || C.CFG.SCAN_SITE;
  let limite = Math.min(8, Math.max(1, Math.floor(Number($('cqParalelo').value)) || 4));
  const h = new Date(), z = n => String(n).padStart(2, '0');
  const carimbo = `${h.getFullYear()}${z(h.getMonth() + 1)}${z(h.getDate())}${z(h.getHours())}${z(h.getMinutes())}${z(h.getSeconds())}`;

  rodando = true; arquivos = []; ctrl = new AbortController(); aberto = null; filtro = '';
  R = { pedidos: ids.length, consultados: new Set(), mapa: new Map(), vazios: [], bips: 0, semPassos: false, fim: false };
  const travar = v => { ['cqIniciar', 'cqLimpar', 'cqBaixar', 'cqParalelo', 'cqBase', 'cqArquivo'].forEach(i => { $(i).disabled = v; }); $('cqParar').disabled = !v; $('cqPedidos').readOnly = v; };
  travar(true); status('Consultando o JMS…'); $('cqLog').textContent = ''; $('cqProg').hidden = false; desenhar();
  const inicio = Date.now(), totalLotes = Math.ceil(ids.length / LOTE), parcial = new Map();
  let proximo = 0, ativos = 0, parte = 0, pendente = [], falha = '', ultimaReducao = 0, parado = false, ultimoDesenho = 0;
  let gravacao = Promise.resolve();
  const progresso = () => {
    let soma = R.consultados.size; parcial.forEach(v => { soma += v; });
    const f = Math.min(1, soma / ids.length);
    $('cqPct').textContent = Math.floor(f * 100) + '%'; $('barra').style.width = $('cqBarra').style.width = Math.floor(f * 100) + '%';
    $('cqFeitos').textContent = n0(R.consultados.size) + ' de ' + n0(ids.length); $('cqBips').textContent = n0(R.bips); $('cqVazios').textContent = n0(R.vazios.length);
    $('cqDecorrido').textContent = tempo((Date.now() - inicio) / 1000);
    $('cqRestante').textContent = !rodando ? '00:00' : f > 0.01 ? tempo((Date.now() - inicio) / 1000 * (1 - f) / f) : 'calculando';
  };
  const relogio = setInterval(progresso, 500);
  log(`${n0(ids.length)} pedidos em ${n0(totalLotes)} lote(s), ${limite} consulta(s) ao mesmo tempo.`);
  const montar = (linhas, resumo) => Q.excel([{ nome: 'Sheet0', titulos: Q.COLUNAS.map(c => c.label), linhas }].concat(resumo ? [{ nome: 'Ultima movimentacao', titulos: Q.TIT_RESUMO, linhas: resumo, larguras: Q.LARG_RESUMO }] : []));
  // um arquivo por vez; as linhas saem da memória depois de gravadas
  const gravar = (linhas, sufixo, resumo) => {
    gravacao = gravacao.then(async () => guardar(await montar(linhas, resumo), `Número_do_pedido_JMS-${carimbo}${sufixo}.xlsx`))
      .catch(e => { falha = 'erro ao gerar o Excel: ' + e.message; parado = true; log(falha); });
    return gravacao;
  };
  const reduzir = motivo => { if (limite > 1 && Date.now() - ultimaReducao > 10000) { limite--; ultimaReducao = Date.now(); log(`O JMS falhou (${motivo}). Reduzindo para ${limite} consulta(s) ao mesmo tempo.`); } };

  async function trabalhador() {
    ativos++;
    while (!parado && !ctrl.signal.aborted && proximo < totalLotes && ativos <= limite) {
      const l = proximo++, grupo = ids.slice(l * LOTE, (l + 1) * LOTE);
      try {
        let regs = null;
        // se chegarem bipagens durante a leitura, o total muda: relê o lote uma vez. Só entra o lote que fechar com o total do JMS.
        for (let volta = 1; volta <= 2 && !regs; volta++) {
          const api = new C.ScanApi(token, { signal: ctrl.signal, fetch: fetchJms, pausa: 0, esperas: [2, 5, 10, 20], janelaDias: 30, scanSite: base,
            log: m => { if (/nova tentativa|tentando|falh|erro|HTTP/i.test(String(m))) reduzir(String(m).slice(0, 80)); },
            aoPagina: (n, t) => { parcial.set(l, grupo.length * Math.min(0.99, n / Math.max(1, t || n))); } });
          const lidos = await api.lote(grupo);
          if (api.total == null || lidos.length === Number(api.total)) regs = lidos;
          else log(`Lote ${l + 1}: vieram ${n0(lidos.length)} de ${n0(api.total)} bipagens${volta === 1 ? ', lendo de novo' : ''}.`);
        }
        parcial.delete(l);
        if (!regs) { log(`Lote ${l + 1} não fechou o total. Os pedidos ficam como pendentes.`); continue; }
        const achados = new Set();
        for (const x of regs) { achados.add(String(x.billNo).toUpperCase()); const g = Q.acumular(R.mapa, x); if (R.semPassos) g.passos.length = 0; pendente.push(Q.converter(x)); }
        grupo.forEach(i => { R.consultados.add(i); if (!achados.has(i)) R.vazios.push(i); });
        R.bips += regs.length;
        // consultas gigantes: a linha do tempo na tela deixa de ser guardada (o Excel continua completo)
        if (!R.semPassos && R.bips > LIMITE_PASSOS) { R.semPassos = true; R.mapa.forEach(g => { g.passos.length = 0; }); log('Muitas bipagens: a linha do tempo na tela foi desligada para poupar memória (o Excel vem completo).'); }
        status(`Consultando… ${ativos} consulta(s) ao mesmo tempo.`);
        while (pendente.length > LINHAS_POR_ARQUIVO) await gravar(pendente.splice(0, LINHAS_POR_ARQUIVO), `_parte${z(++parte)}`);
        progresso();
        if (Date.now() - ultimoDesenho > 4000) { ultimoDesenho = Date.now(); desenhar(); }
      } catch (e) {
        parcial.delete(l);
        if (e instanceof C.Cancelado) { parado = true; break; }
        if (!falha) falha = e instanceof C.TokenInvalido ? 'o JMS recusou a sessão: recarregue a aba do JMS' : e.message;
        parado = true; log('Erro: ' + falha);
      }
    }
    ativos--;
  }

  try {
    const equipe = [];
    for (let n = 0; n < limite; n++) { equipe.push(trabalhador()); await espera(250); }
    await Promise.all(equipe);
    const completo = R.consultados.size === ids.length;
    status('Gerando o arquivo…');
    const resumo = Array.from(R.mapa.values()).map(Q.linhaResumo).concat(R.vazios.map(i => [i, 'SEM HISTÓRICO', '', '', '', '', 0]));
    if (pendente.length || (completo && !parte)) {
      await gravar(pendente, (parte ? `_parte${z(++parte)}` : '') + (completo ? '' : '_INCOMPLETO'), parte ? null : resumo);
      pendente = [];
    } else await gravacao;
    if (parte && resumo.length) { gravacao = gravacao.then(async () => guardar(await Q.excel([{ nome: 'Ultima movimentacao', titulos: Q.TIT_RESUMO, linhas: resumo, larguras: Q.LARG_RESUMO }]), `Ultima_movimentacao-${carimbo}.xlsx`)); await gravacao; }
    if (!completo) guardar(new Blob([ids.filter(i => !R.consultados.has(i)).join('\r\n')], { type: 'text/plain' }), `pedidos_pendentes-${carimbo}.txt`);
    status(completo && !falha ? `Concluído. ${arquivos.length} arquivo(s) baixado(s).` : `INCOMPLETO. Faltam ${n0(ids.length - R.consultados.size)} pedidos (lista no arquivo de pendentes).${falha ? ' Motivo: ' + falha : ''}`, !completo || !!falha);
  } catch (e) { status('Erro: ' + e.message, true); log(e.message); }
  clearInterval(relogio); rodando = false; ctrl = null; R.fim = true; progresso(); travar(false); $('cqBaixar').disabled = !arquivos.length; desenhar();
}

/* ---------- resultado na tela (sem nomes de pessoas: isso fica só no Excel) ---------- */
function barras(titulo, lista, total) {
  const mx = lista.length ? lista[0].n : 1;
  return `<section class="cv"><header><h3>${titulo}</h3><small>${n0(lista.length)} no total · mostrando as maiores</small></header><div class="cvc">${lista.slice(0, 10).map(x => `<button type="button" class="cbar" data-filtro="${esc(x.nome)}" title="filtrar a lista por este valor"><span>${esc(x.nome)}</span><i><b style="width:${(100 * x.n / mx).toFixed(1)}%"></b></i><strong>${n0(x.n)}</strong><em>${(100 * x.n / Math.max(1, total)).toFixed(1).replace('.', ',')}%</em></button>`).join('') || '<p class="cqmu">Sem dados.</p>'}</div></section>`;
}
function linhaDoTempo(g) {
  if (!g.passos.length) return '<p class="cqmu">Linha do tempo não guardada nesta consulta (muito grande). O Excel traz todas as bipagens.</p>';
  const L = g.passos.slice().sort((a, b) => a[0].localeCompare(b[0]));
  return `<table class="cqt interna"><thead><tr><th>Data e hora</th><th>Bipagem</th><th>Base</th><th>Próxima / anterior</th><th>Viagem</th><th>Problema</th></tr></thead><tbody>${L.map(p => `<tr><td>${dh(p[0])}</td><td>${esc(p[1])}</td><td>${esc(p[2])}</td><td>${esc(p[3])}</td><td>${esc(p[4])}</td><td>${esc(p[5])}</td></tr>`).join('')}</tbody></table>`;
}
function tabela() {
  const f = filtro.trim().toLowerCase();
  const L = Array.from(R.mapa.values()).filter(g => !f || [g.id, g.tipo, g.base, g.prox, g.viagem, dh(g.data)].join(' ').toLowerCase().indexOf(f) >= 0).sort((a, b) => a.data.localeCompare(b.data));
  return `<p class="cqmu">${n0(L.length)} pedido(s)${L.length > MOSTRAR ? ' · mostrando ' + MOSTRAR + ' (use a busca ou o Excel)' : ''} · os parados há mais tempo vêm primeiro · clique para ver o caminho</p>
    <div class="cqscroll"><table class="cqt"><thead><tr><th>Pedido</th><th>Última bipagem</th><th>Quando</th><th>Base</th><th>Próxima / anterior</th><th>Bipagens</th></tr></thead><tbody>${L.slice(0, MOSTRAR).map(g => `<tr data-ped="${esc(g.id)}" class="${g.id === aberto ? 'on' : ''}"><td><b>${esc(g.id)}</b></td><td>${esc(g.tipo)}</td><td>${dh(g.data)}</td><td>${esc(g.base)}</td><td>${esc(g.prox)}</td><td>${n0(g.n)}</td></tr>${g.id === aberto ? `<tr class="det"><td colspan="6">${linhaDoTempo(g)}</td></tr>` : ''}`).join('')}</tbody></table></div>`;
}
function desenhar() {
  const el = $('cqRes'); if (!R) { el.innerHTML = ''; return; }
  const lista = Array.from(R.mapa.values());
  const k = (rot, v, sub, cl) => `<div class="ck ${cl || ''}"><span>${rot}</span><b>${v}</b><em>${sub}</em></div>`;
  const focoBusca = document.activeElement && document.activeElement.id === 'cqBusca';
  el.innerHTML = `<h2>Resultado ${R.fim ? '' : '<small>parcial · a consulta está em andamento</small>'}</h2>
    <div class="cks">${k('Pedidos consultados', n0(R.consultados.size), 'de ' + n0(R.pedidos) + ' informados', R.fim && R.consultados.size < R.pedidos ? 'ruim' : '')}${k('Com histórico', n0(lista.length), 'têm ao menos uma bipagem', 'bom')}${k('Sem histórico', n0(R.vazios.length), 'o JMS não devolveu bipagem', R.vazios.length ? 'aviso' : '')}${k('Bipagens', n0(R.bips), 'linhas no Excel', '')}${k('Média por pedido', lista.length ? (R.bips / lista.length).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) : '—', 'bipagens', '')}</div>
    <div class="cgrid">${barras('Onde está agora (base da última bipagem)', Q.contar(lista, 'base'), lista.length)}${barras('O que foi a última bipagem', Q.contar(lista, 'tipo'), lista.length)}</div>
    ${R.vazios.length ? `<details class="cvz"><summary>${n0(R.vazios.length)} pedido(s) sem histórico</summary><textarea readonly>${esc(R.vazios.slice(0, 5000).join('\n'))}</textarea></details>` : ''}
    <section class="cv"><header><h3>Última movimentação de cada pedido</h3><input type="search" id="cqBusca" placeholder="buscar pedido, base, tipo, viagem…" value="${esc(filtro)}"></header><div class="cvc" id="cqTab">${tabela()}</div></section>`;
  const b = $('cqBusca'); if (focoBusca) { b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
}

$('cqPedidos').addEventListener('input', contagem);
$('cqIniciar').onclick = () => iniciar().catch(e => { status('Erro: ' + e.message, true); rodando = false; });
$('cqParar').onclick = () => { if (ctrl) { ctrl.abort(); log('Parando: o que já foi lido será gerado.'); } };
$('cqLimpar').onclick = () => { $('cqPedidos').value = ''; R = null; arquivos = []; $('cqBaixar').disabled = true; $('cqProg').hidden = true; $('barra').style.width = '0'; contagem(); desenhar(); status('Pronto.'); };
$('cqBaixar').onclick = async () => { for (const a of arquivos) { salvar(a); await espera(800); } };
$('cqArquivo').addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; if (f.size > 20e6) { alert('Arquivo grande demais\nUse um .txt ou .csv de até 20 MB.'); return; } const ids = Q.lerPedidos(await f.text()); $('cqPedidos').value = ids.join('\n'); contagem(); status(n0(ids.length) + ' pedido(s) lidos de ' + f.name + '.'); e.target.value = ''; });
$('cqRes').addEventListener('input', e => { if (e.target.id === 'cqBusca') { filtro = e.target.value; $('cqTab').innerHTML = tabela(); } });
$('cqRes').addEventListener('click', e => {
  const f = e.target.closest('[data-filtro]'); if (f) { filtro = f.dataset.filtro === '(sem informação)' ? '' : f.dataset.filtro; desenhar(); $('cqBusca').scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
  const p = e.target.closest('tr[data-ped]'); if (p) { aberto = aberto === p.dataset.ped ? null : p.dataset.ped; $('cqTab').innerHTML = tabela(); }
});
window.addEventListener('beforeunload', e => { if (rodando) e.preventDefault(); });
$('cqBase').value = C.CFG.SCAN_SITE; contagem();
