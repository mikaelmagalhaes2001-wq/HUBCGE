'use strict';
/* Consulta NF-e Rápida — popup / janela */

const $ = (id) => document.getElementById(id);
const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const QTD = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 });
const params = new URLSearchParams(location.search);
const MODO_JANELA = false;

const ERROS = {
  data_fora_da_janela: 'Esta nota está fora da janela de consulta pela chave (só notas do mês corrente, e do anterior até o dia 14). Use "Enviar XML" para gerar o DANFE.',
  nao_encontrada: 'A SEFAZ não retornou esta nota. Confirme que ela foi autorizada e tente de novo em alguns minutos.',
  pendente: 'Nota em contingência (ainda não autorizada na SEFAZ). Tente novamente em algumas horas.',
  tipo_nao_suportado: 'Só NF-e (modelo 55) pode ser consultada pela chave. Para NFC-e, CT-e e outros, use "Enviar XML".',
  dv_invalido: 'Dígito verificador inválido. Confira a chave.',
  chave_invalida: 'Chave inválida. Ela deve ter 44 caracteres (letras A–Z e números).',
  chave_obrigatoria: 'Informe a chave de acesso.',
  limite: 'Limite de consultas da API atingido. Aguarde um pouco e tente de novo.',
  rede: 'Sem conexão com o serviço de consulta. Verifique a internet.',
  indisponivel: 'Serviço de consulta indisponível no momento. Tente de novo em instantes.',
  servico_indisponivel: 'Serviço de consulta indisponível no momento (a SEFAZ pode estar em manutenção).',
  xml_invalido: 'O serviço devolveu um XML que não consegui ler.',
  tipo_xml_invalido: 'Este XML não é de um documento aceito.',
  arquivo_muito_grande: 'O XML passa de 5 MB.',
};

/* ---------------- chave de acesso ---------------- */
const limpa = (s) => String(s || '').replace(/[\s.\-\/]/g, '').toUpperCase();

// DV módulo 11 (aceita chave alfanumérica, NT 2026.004: valor = código ASCII − 48)
function dvOk(c) {
  if (!/^[0-9A-Z]{44}$/.test(c)) return false;
  let soma = 0, peso = 2;
  for (let i = 42; i >= 0; i--) {
    soma += (c.charCodeAt(i) - 48) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const r = soma % 11;
  const dv = r === 0 || r === 1 ? 0 : 11 - r;
  return String(dv) === c[43];
}

function extrairChaves(texto) {
  const achadas = new Set();
  const t = String(texto || '');
  for (const m of t.toUpperCase().matchAll(/(?<![0-9A-Z])[0-9A-Z]{44}(?![0-9A-Z])/g)) {
    if (dvOk(m[0])) achadas.add(m[0]);
  }
  // formato impresso no DANFE: 11 grupos de 4 dígitos
  for (const m of t.matchAll(/(?<!\d)(?:\d{4}[\s.\-]?){10}\d{4}(?!\d)/g)) {
    const c = limpa(m[0]);
    if (c.length === 44 && dvOk(c)) achadas.add(c);
  }
  return [...achadas];
}

function foraDaJanela(c) {
  const aa = parseInt(c.substr(2, 2), 10), mm = parseInt(c.substr(4, 2), 10);
  if (isNaN(aa) || isNaN(mm)) return false;
  const hoje = new Date();
  const atual = (hoje.getFullYear() % 100) * 12 + hoje.getMonth();
  const nota = aa * 12 + (mm - 1);
  if (nota === atual) return false;
  if (nota === atual - 1 && hoje.getDate() < 15) return false;
  return true;
}

/* ---------------- leitura do XML ---------------- */
function kid(el, nome) {
  if (!el) return null;
  for (const c of el.children) if (c.localName === nome) return c;
  return null;
}
function kids(el, nome) {
  return el ? Array.from(el.children).filter((c) => c.localName === nome) : [];
}
function tx(el, ...caminho) {
  let e = el;
  for (const n of caminho) { e = kid(e, n); if (!e) return ''; }
  return (e.textContent || '').trim();
}
const num = (s) => { const n = parseFloat(s); return isNaN(n) ? 0 : n; };
function ender(e) {
  if (!e) return {};
  return {
    logradouro: [tx(e, 'xLgr'), tx(e, 'nro')].filter(Boolean).join(', '),
    compl: tx(e, 'xCpl'), bairro: tx(e, 'xBairro'), mun: tx(e, 'xMun'),
    uf: tx(e, 'UF'), cep: tx(e, 'CEP'), fone: tx(e, 'fone'),
  };
}
const MOD_FRETE = { 0: 'Emitente (CIF)', 1: 'Destinatário (FOB)', 2: 'Terceiros', 3: 'Próprio remetente', 4: 'Próprio destinatário', 9: 'Sem frete' };
const TPAG = { '01': 'Dinheiro', '02': 'Cheque', '03': 'Cartão de crédito', '04': 'Cartão de débito', '05': 'Crédito loja', '10': 'Vale alimentação', '11': 'Vale refeição', '12': 'Vale presente', '13': 'Vale combustível', '15': 'Boleto', '16': 'Depósito', '17': 'PIX', '18': 'Transferência', '19': 'Fidelidade', '90': 'Sem pagamento', '99': 'Outros' };
const FINALIDADE = { 1: 'Normal', 2: 'Complementar', 3: 'Ajuste', 4: 'Devolução' };

function parseNFe(texto) {
  // o serviço devolve '&' solto (ex.: "J&T EXPRESS"), que quebra o XML: escapa antes de ler
  const limpo = String(texto).replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;');
  const doc = new DOMParser().parseFromString(limpo, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) return null;
  const inf = doc.getElementsByTagName('infNFe')[0];
  if (!inf) return null;
  const ide = kid(inf, 'ide'), emit = kid(inf, 'emit'), dest = kid(inf, 'dest');
  const tot = kid(kid(inf, 'total'), 'ICMSTot');
  const transp = kid(inf, 'transp'), cobr = kid(inf, 'cobr');
  const prot = doc.getElementsByTagName('infProt')[0];
  const itens = kids(inf, 'det').map((d) => {
    const p = kid(d, 'prod');
    return {
      n: d.getAttribute('nItem') || '', cProd: tx(p, 'cProd'), xProd: tx(p, 'xProd'), ncm: tx(p, 'NCM'),
      cfop: tx(p, 'CFOP'), un: tx(p, 'uCom'), qtd: num(tx(p, 'qCom')), unit: num(tx(p, 'vUnCom')),
      total: num(tx(p, 'vProd')), desc: num(tx(p, 'vDesc')),
    };
  });
  const vols = kids(transp, 'vol');
  const pags = kids(kid(inf, 'pag'), 'detPag');
  const transporta = kid(transp, 'transporta');
  return {
    chave: (inf.getAttribute('Id') || '').replace(/^NFe/, ''),
    numero: tx(ide, 'nNF'), serie: tx(ide, 'serie'), mod: tx(ide, 'mod'), natOp: tx(ide, 'natOp'),
    emissao: tx(ide, 'dhEmi') || tx(ide, 'dEmi'), finalidade: tx(ide, 'finNFe'), tpNF: tx(ide, 'tpNF'), tpAmb: tx(ide, 'tpAmb'),
    emit: { nome: tx(emit, 'xNome'), fantasia: tx(emit, 'xFant'), doc: tx(emit, 'CNPJ') || tx(emit, 'CPF'), ie: tx(emit, 'IE'), end: ender(kid(emit, 'enderEmit')) },
    dest: { nome: tx(dest, 'xNome'), doc: tx(dest, 'CPF') || tx(dest, 'CNPJ'), ie: tx(dest, 'IE'), email: tx(dest, 'email'), end: ender(kid(dest, 'enderDest')) },
    v: { prod: num(tx(tot, 'vProd')), frete: num(tx(tot, 'vFrete')), seg: num(tx(tot, 'vSeg')), desc: num(tx(tot, 'vDesc')), outro: num(tx(tot, 'vOutro')), ipi: num(tx(tot, 'vIPI')), icms: num(tx(tot, 'vICMS')), nf: num(tx(tot, 'vNF')) },
    transp: {
      modFrete: tx(transp, 'modFrete'), nome: tx(transporta, 'xNome'), doc: tx(transporta, 'CNPJ') || tx(transporta, 'CPF'),
      vol: vols.reduce((s, v) => s + num(tx(v, 'qVol')), 0), pesoB: vols.reduce((s, v) => s + num(tx(v, 'pesoB')), 0),
    },
    pagamento: pags.map((p) => TPAG[tx(p, 'tPag')] || tx(p, 'tPag')).join(' | '),
    parcelas: kids(cobr, 'dup').length,
    protocolo: { cStat: tx(prot, 'cStat'), motivo: tx(prot, 'xMotivo'), nProt: tx(prot, 'nProt'), data: tx(prot, 'dhRecbto') },
    infCpl: tx(kid(inf, 'infAdic'), 'infCpl'),
    itens,
  };
}

/* ---------------- formatação ---------------- */
function fmtDoc(d) {
  d = String(d || '').replace(/\D/g, '');
  if (d.length === 14) return d.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5');
  if (d.length === 11) return d.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4');
  return d;
}
function fmtCep(c) { c = String(c || '').replace(/\D/g, ''); return c.length === 8 ? c.replace(/^(\d{5})(\d{3})$/, '$1-$2') : c; }
function fmtData(s) {
  const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ' ' + m[4] + ':' + m[5] : ''}` : s || '';
}
function descricaoItens(nf) {
  return nf.itens.map((i) => (i.qtd === 1 ? '' : QTD.format(i.qtd) + 'x ') + i.xProd).join(' | ');
}
function resumoTexto(nf) {
  const e = nf.emit, d = nf.dest;
  return [
    `NF ${nf.numero}/${nf.serie} — emitida em ${fmtData(nf.emissao)}`,
    `Emitente: ${e.nome} (${fmtDoc(e.doc)}) — ${e.end.mun || ''}/${e.end.uf || ''}`,
    `Destinatário: ${d.nome} (${fmtDoc(d.doc)}) — ${d.end.mun || ''}/${d.end.uf || ''}`,
    `Valor total: ${BRL.format(nf.v.nf)} (produtos ${BRL.format(nf.v.prod)})`,
    `Itens: ${descricaoItens(nf)}`,
    `Chave: ${nf.chave}`,
  ].join('\n');
}
const utf8b64 = (s) => btoa(unescape(encodeURIComponent(s)));
const b64utf8 = (b) => new TextDecoder('utf-8').decode(Uint8Array.from(atob(b), (c) => c.charCodeAt(0)));

/* ---------------- DOM ---------------- */
function el(tag, props, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  for (const f of filhos.flat()) if (f != null && f !== false) e.append(f.nodeType ? f : document.createTextNode(String(f)));
  return e;
}
function lista(pares) {
  const dl = el('dl');
  for (const [k, v] of pares) if (v !== '' && v != null) dl.append(el('dt', { text: k }), el('dd', {}, v));
  return dl;
}
function aviso(tipo, texto) {
  const a = $('aviso');
  if (!texto) { a.hidden = true; return; }
  a.className = 'aviso ' + tipo;
  a.textContent = texto;
  a.hidden = false;
}

/* ---------------- armazenamento ---------------- */
async function lerStore(chave, padrao) {
  try { const r = await chrome.storage.local.get(chave); return r[chave] ?? padrao; } catch (e) { return padrao; }
}
async function gravarStore(chave, valor) {
  try { await chrome.storage.local.set({ [chave]: valor }); } catch (e) { /* cheio ou indisponível */ }
}
async function guardarNota(entrada) {
  const cache = await lerStore('cache', {});
  cache[entrada.nf.chave] = entrada;
  const chaves = Object.keys(cache).sort((a, b) => cache[b].ts - cache[a].ts);
  chaves.slice(30).forEach((k) => delete cache[k]);
  await gravarStore('cache', cache);
  const h = (await lerStore('hist', [])).filter((x) => x.chave !== entrada.nf.chave);
  h.unshift({ chave: entrada.nf.chave, numero: entrada.nf.numero, emitente: entrada.nf.emit.nome, valor: entrada.nf.v.nf, ts: entrada.ts });
  await gravarStore('hist', h.slice(0, 15));
  await renderHist();
}
async function renderHist() {
  const h = await lerStore('hist', []);
  $('secHist').hidden = !h.length;
  const ul = $('listaHist');
  ul.replaceChildren(...h.map((x) => el('li', {}, el('button', { onclick: () => { $('chave').value = x.chave; atualizarDica(); consultar(x.chave); } },
    `NF ${x.numero} · ${BRL.format(x.valor)}`, el('small', { text: x.emitente })))));
}

/* ---------------- comunicação com o background ---------------- */
function enviar(msg) {
  return new Promise((res) => {
    try {
      chrome.runtime.sendMessage(msg, (r) => res(chrome.runtime.lastError || !r ? { ok: false, code: 'rede' } : r));
    } catch (e) { res({ ok: false, code: 'rede' }); }
  });
}

/* ---------------- tela ---------------- */
let atual = null; // { nf, xml_b64, pdf_b64, ts }

function atualizarDica() {
  const c = limpa($('chave').value);
  const d = $('dica');
  if (!c) { d.textContent = ''; d.className = 'dica'; return; }
  if (c.length < 44) { d.textContent = `${c.length}/44 caracteres`; d.className = 'dica'; }
  else if (c.length > 44) { d.textContent = `${c.length} caracteres: sobrou ${c.length - 44}`; d.className = 'dica ruim'; }
  else if (!dvOk(c)) { d.textContent = '44 caracteres, mas o dígito verificador não confere'; d.className = 'dica ruim'; }
  else { d.textContent = '✓ chave válida'; d.className = 'dica boa'; }
}

function baixar(b64, nome, mime) {
  chrome.downloads.download({ url: `data:${mime};base64,${b64}`, filename: nome, saveAs: false });
}

async function copiar(texto, rotulo, alvo) {
  try {
    await navigator.clipboard.writeText(texto);
    alvo.textContent = '✓ ' + rotulo + ' copiado';
  } catch (e) { alvo.textContent = 'Não consegui copiar'; }
  setTimeout(() => (alvo.textContent = ''), 2500);
}

function mostrar(entrada, origem) {
  atual = entrada;
  const nf = entrada.nf;
  const p = nf.protocolo;
  const autorizada = !p.cStat || p.cStat === '100' || p.cStat === '150';
  const msgCopia = el('span', { class: 'copiado' });

  const status = el('div', { class: 'status ' + (autorizada ? 'ok' : 'ruim') },
    autorizada ? '✓ Autorizada' : `⚠ cStat ${p.cStat}: ${p.motivo}`,
    el('small', { text: `NF ${nf.numero}/${nf.serie} · ${fmtData(nf.emissao)}${origem === 'cache' ? ' · do histórico' : ''}` }));
  const obs = el('small', { class: 'dica', text: 'A situação é a da autorização original. Cancelamentos posteriores não aparecem aqui; se for decisivo, confirme no portal da SEFAZ.' });

  const itensTab = el('div', { class: 'itens' }, el('table', {},
    el('thead', {}, el('tr', {}, el('th', { text: '#' }), el('th', { text: 'Descrição' }), el('th', { class: 'n', text: 'Qtd' }), el('th', { class: 'n', text: 'Unit.' }), el('th', { class: 'n', text: 'Total' }))),
    el('tbody', {}, nf.itens.map((i) => el('tr', {},
      el('td', { text: i.n }),
      el('td', {}, i.xProd, el('br'), el('small', { class: 'dica', text: `NCM ${i.ncm} · CFOP ${i.cfop}${i.cProd ? ' · cód. ' + i.cProd : ''}` })),
      el('td', { class: 'n', text: `${QTD.format(i.qtd)} ${i.un}` }),
      el('td', { class: 'n', text: BRL.format(i.unit) }),
      el('td', { class: 'n', text: BRL.format(i.total) }))))));

  const e = nf.emit, d = nf.dest, v = nf.v, t = nf.transp;
  const botoes = el('div', { class: 'botoes' },
    el('button', { class: 'pri', onclick: baixarPdf }, 'Baixar DANFE (PDF)'),
    el('button', { onclick: baixarXml }, 'Baixar XML'),
    el('button', { onclick: () => copiar(resumoTexto(nf), 'resumo', msgCopia) }, 'Copiar resumo'),
    el('button', { onclick: () => copiar(descricaoItens(nf), 'descrição', msgCopia) }, 'Copiar descrição'),
    el('button', { onclick: () => copiar(nf.chave, 'chave', msgCopia) }, 'Copiar chave'),
    msgCopia);

  $('resultado').replaceChildren(
    el('div', { class: 'card' }, status, obs,
      lista([['Natureza', nf.natOp], ['Finalidade', FINALIDADE[nf.finalidade] || nf.finalidade], ['Protocolo', p.nProt ? `${p.nProt} (${fmtData(p.data)})` : '']])),
    el('div', { class: 'card' }, el('h3', { text: 'Valor' }),
      el('div', { class: 'total', text: BRL.format(v.nf) }),
      lista([['Produtos', BRL.format(v.prod)], ['Frete', v.frete ? BRL.format(v.frete) : ''], ['Desconto', v.desc ? BRL.format(v.desc) : ''],
        ['Outras despesas', v.outro ? BRL.format(v.outro) : ''], ['ICMS', v.icms ? BRL.format(v.icms) : ''], ['Pagamento', nf.pagamento ? nf.pagamento + (nf.parcelas > 1 ? ` (${nf.parcelas}x)` : '') : '']])),
    el('div', { class: 'card' }, el('h3', { text: `Itens (${nf.itens.length})` }), itensTab),
    el('div', { class: 'card' }, el('h3', { text: 'Emitente' }),
      lista([['Nome', e.nome], ['Fantasia', e.fantasia], ['CNPJ/CPF', fmtDoc(e.doc)], ['IE', e.ie], ['Local', [e.end.mun, e.end.uf].filter(Boolean).join(' / ')]])),
    el('div', { class: 'card' }, el('h3', { text: 'Destinatário' }),
      lista([['Nome', d.nome], ['CNPJ/CPF', fmtDoc(d.doc)], ['Endereço', [d.end.logradouro, d.end.compl, d.end.bairro].filter(Boolean).join(', ')],
        ['Município', [d.end.mun, d.end.uf].filter(Boolean).join(' / ')], ['CEP', fmtCep(d.end.cep)], ['Telefone', d.end.fone], ['E-mail', d.email]])),
    (t.nome || t.modFrete) ? el('div', { class: 'card' }, el('h3', { text: 'Transporte' }),
      lista([['Frete por conta', MOD_FRETE[t.modFrete] || t.modFrete], ['Transportadora', t.nome], ['CNPJ', fmtDoc(t.doc)], ['Volumes', t.vol || ''], ['Peso bruto', t.pesoB ? QTD.format(t.pesoB) + ' kg' : '']])) : null,
    nf.infCpl ? el('div', { class: 'card' }, el('details', {}, el('summary', { text: 'Informações complementares' }), el('p', { text: nf.infCpl }))) : null,
    el('div', { class: 'card' }, el('h3', { text: 'Chave de acesso' }), el('div', { class: 'dica', text: nf.chave }), botoes));
  $('resultado').hidden = false;
}

async function baixarXml() {
  if (!atual) return;
  const b64 = atual.xml_b64 || utf8b64(atual.xml_texto || '');
  baixar(b64, `NFe_${atual.nf.chave}.xml`, 'text/xml');
}
async function baixarPdf() {
  if (!atual) return;
  if (!atual.pdf_b64 && atual.xml_texto) {
    aviso('info', 'Gerando o DANFE…');
    const r = await enviar({ type: 'danfe', xml: atual.xml_texto, nome: 'nota.xml' });
    if (r.ok && r.body && r.body.pdf_base64) atual.pdf_b64 = r.body.pdf_base64;
    aviso('', '');
  }
  if (!atual.pdf_b64) { aviso('erro', 'Não consegui gerar o PDF desta nota agora.'); return; }
  baixar(atual.pdf_b64, `DANFE_${atual.nf.chave}.pdf`, 'application/pdf');
}

function erroDaResposta(r) {
  if (r.status === 202) return ERROS.pendente;
  if (r.code === 'limite') return `${ERROS.limite}${r.retryAfter ? ` (libera em ~${r.retryAfter}s)` : ''}`;
  if (ERROS[r.code]) return ERROS[r.code];
  const extra = [r.servidor && `servidor: ${r.servidor}`, r.detalhe].filter(Boolean).join(' · ');
  return `Não foi possível consultar (${r.code || 'HTTP ' + r.status}).${extra ? ' ' + extra : ''}`;
}

let ocupado = false;
async function consultar(bruta) {
  if (ocupado) return;
  const c = limpa(bruta);
  $('resultado').hidden = true;
  aviso('', '');
  if (c.length !== 44) { aviso('erro', ERROS.chave_invalida); return; }
  if (!dvOk(c)) { aviso('erro', ERROS.dv_invalido); return; }

  const cache = await lerStore('cache', {});
  if (cache[c]) { mostrar(cache[c], 'cache'); return; }

  if (foraDaJanela(c)) aviso('alerta', 'Pela data da chave, esta nota provavelmente está fora da janela de consulta (mês corrente). Vou tentar; se falhar, use "Enviar XML".');
  ocupado = true;
  $('btnConsultar').disabled = true;
  $('carregando').hidden = false;
  const r = await enviar({ type: 'consulta', chave: c });
  $('carregando').hidden = true;
  $('btnConsultar').disabled = false;
  ocupado = false;

  if (r.ok && r.status !== 202 && r.body && r.body.xml_base64) {
    const xml = b64utf8(r.body.xml_base64);
    const nf = parseNFe(xml);
    if (!nf) { aviso('erro', ERROS.xml_invalido); return; }
    const entrada = { nf, xml_b64: r.body.xml_base64, pdf_b64: r.body.pdf_base64 || '', ts: Date.now() };
    aviso('', '');
    mostrar(entrada, 'api');
    guardarNota(entrada);
  } else {
    aviso('erro', erroDaResposta(r));
  }
}

async function lerXml(arquivo) {
  aviso('', '');
  const texto = await arquivo.text();
  const nf = parseNFe(texto);
  if (!nf) { aviso('erro', 'Este arquivo não é um XML de NF-e/NFC-e que eu consiga ler.'); return; }
  const entrada = { nf, xml_b64: '', xml_texto: texto, pdf_b64: '', ts: Date.now() };
  mostrar(entrada, 'xml');
  $('chave').value = nf.chave;
  atualizarDica();
  aviso('info', 'XML lido no seu navegador. O PDF do DANFE é gerado quando você clicar em "Baixar DANFE".');
  guardarNota({ ...entrada, xml_b64: utf8b64(texto) });
}

async function detectar(silencioso) {
  const cand = $('candidatas');
  cand.replaceChildren();
  let textos = [];
  try {
    const abas = await chrome.tabs.query({ url: 'https://jmsbr.jtjms-br.com/*' });
    if (!abas.length) throw new Error('sem aba do JMS');
    for (const aba of abas.slice(0, 5)) {
      const r = await chrome.scripting.executeScript({ target: { tabId: aba.id, allFrames: true },
        func: () => (document.body ? document.body.innerText : '') + '\n' + (window.getSelection ? String(window.getSelection()) : '') });
      textos.push(...r.map((x) => x.result || ''));
    }
  } catch (e) {
    if (!silencioso) aviso('alerta', 'Não consegui ler o JMS. Abra uma tela do JMS com a nota (ex.: Report Consolidado) e tente de novo.');
    return;
  }
  const chaves = extrairChaves(textos.join('\n'));
  if (!chaves.length) { if (!silencioso) aviso('info', 'Nenhuma chave de NF-e válida encontrada nas telas do JMS abertas.'); return; }
  aviso('', '');
  if (chaves.length === 1) {
    $('chave').value = chaves[0];
    atualizarDica();
    if (!silencioso) consultar(chaves[0]);
    else $('dica').textContent += ' · detectada na página';
  } else {
    cand.append(el('div', { class: 'dica', text: `${chaves.length} chaves encontradas na página — escolha:` }),
      ...chaves.slice(0, 12).map((c) => el('button', { onclick: () => { $('chave').value = c; atualizarDica(); consultar(c); } }, c)));
  }
}

/* ---------------- eventos / início ---------------- */
$('chave').addEventListener('input', atualizarDica);
$('chave').addEventListener('keydown', (e) => { if (e.key === 'Enter') consultar($('chave').value); });
$('chave').addEventListener('paste', () => setTimeout(() => { $('chave').value = limpa($('chave').value); atualizarDica(); }, 0));
$('btnConsultar').addEventListener('click', () => consultar($('chave').value));
$('btnDetectar').addEventListener('click', () => detectar(false));
$('btnXml').addEventListener('click', () => $('arquivoXml').click());
$('arquivoXml').addEventListener('change', (e) => { if (e.target.files[0]) lerXml(e.target.files[0]); e.target.value = ''; });
$('btnLimpar').addEventListener('click', async () => { await gravarStore('hist', []); await gravarStore('cache', {}); renderHist(); });

(async function iniciar() {
  await renderHist();
  const q = params.get('q');
  if (q) {
    const achadas = extrairChaves(q);
    const c = achadas[0] || limpa(q);
    $('chave').value = c;
    atualizarDica();
    consultar(c);
  } else if (!MODO_JANELA) {
    $('chave').focus();
    detectar(true);
  }
  if (MODO_JANELA) $('btnDetectar').hidden = true;
})();
