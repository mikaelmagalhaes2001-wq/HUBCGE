'use strict';
/* CONSULTA EM MASSA DE PACOTES (lógica pura: sem tela). Adaptado do "Rastreio em massa" do usuário (rastreio_em_massa_jms.html):
   as 48 colunas, na mesma ordem, nomes e larguras do modelo, e o gerador de .xlsx sem biblioteca (aguenta centenas de milhares de linhas). */
(function (root) {
  const COLUNAS = [["billNo", "Número de pedido JMS", 39.4921875], ["belongNo", "Número do lote", 29.53125], ["rfid", "Chip No.", 15.8671875], ["scanType", "Tipo de bipagem", 52.67578125], ["scanDate", "Tempo de digitalização", 40.25390625], ["inputDept", "Base de escaneamento", 40.51171875], ["upOrNextStation", "Parada anterior ou próxima", 47.3046875], ["banCi", "Saída do dia", 22.2734375], ["piece", "Quantidade de volumes", 41.30078125], ["weight", "Peso", 9.6328125], ["weightType", "Tipo de peso", 44.6484375], ["goodsType", "Tipo de produto", 28.1171875], ["expreeType", "Modal", 19.48046875], ["sendSite", "Base remetente", 33.82421875], ["sendCus", "Nome do Cliente", 29.40234375], ["scanEmp", "Digitalizador", 87.6640625], ["employeeCode", "Digitalizador No.", 35.40625], ["dispatchReciper", "Correio de coleta ou entrega", 87.6640625], ["deliveryCode", "Número de correio de coleta ou entrega", 68.23828125], ["signUser", "Signatário", 34.97265625], ["dataSource", "Origem de dados", 62.73828125], ["remark", "Observações", 49.39453125], ["inputDate", "Tempo de upload", 36.91796875], ["baGunId", "Dispositivo No.", 74.9296875], ["phone", "Celular No.", 20.1015625], ["length", "Comprimento", 24.43359375], ["width", "Largura", 14.66015625], ["height", "Alto", 8.359375], ["bulkWeight", "Peso volumétrico", 30.30859375], ["senderPostalCode", "CEP de origem", 26.11328125], ["receiverPostalCode", "CEP destino", 21.47265625], ["transferCode", "Número da tarefa", 34.94921875], ["carSealingLead", "Selo de veículo", 26.8984375], ["carNumber", "Nome da linha", 25.859375], ["bookingNo", "Reserva No,", 21.8671875], ["difficultType", "Tipo problemático", 99.01953125], ["difficultDescription", "Descrição de Pacote Problemático", 83.54296875], ["stayType", "Tipos de pacote não expedido", 51.6015625], ["stayDescription", "Descrição de pacotes não expedidos", 62.5078125], ["proxyContact", "Contato da área de agência", 47.78125], ["proxyAddress", "Endereço da área de agência", 50.2578125], ["receiverCityName", "Município de Destino", 39.51953125], ["receiverProvinceName", "Estado da cidade de destino", 48.68359375], ["dispatchNetworkName", "Unidade de destino", 33.9296875], ["customerName", "Nome do cliente", 88.6484375], ["packageChargeWeight", "Peso Faturado", 25.48046875], ["productType", "Tipo de produto", 28.1171875], ["orderSourceName", "Nome da origem do pedido", 46.91796875]].map(([property, label, largura]) => ({ property, label, largura }));

  // Gerador de .xlsx sem biblioteca externa (zip sem compressão)
  const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  async function zip(arquivos) {
    const enc = new TextEncoder(), partes = [], indice = [];
    let pos = 0, tamIndice = 0;
    const bloco = (tam, campos) => { const b = new Uint8Array(tam), d = new DataView(b.buffer); campos.forEach(([o, v, n]) => n === 2 ? d.setUint16(o, v, true) : d.setUint32(o, v, true)); return b; };
    for (const [nome, conteudo] of arquivos) {
      const n = enc.encode(nome), origem = new Blob(Array.isArray(conteudo) ? conteudo : [conteudo]);
      const c = crc(new Uint8Array(await origem.arrayBuffer())), t = origem.size;
      const comp = await new Response(origem.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
      const k = comp.size;
      const local = bloco(30, [[0, 0x04034b50], [4, 20, 2], [8, 8, 2], [12, 33, 2], [14, c], [18, k], [22, t], [26, n.length, 2]]);
      const central = bloco(46, [[0, 0x02014b50], [4, 20, 2], [6, 20, 2], [10, 8, 2], [14, 33, 2], [16, c], [20, k], [24, t], [28, n.length, 2], [42, pos]]);
      partes.push(local, n, comp); indice.push(central, n);
      pos += 30 + n.length + k; tamIndice += 46 + n.length;
    }
    const fim = bloco(22, [[0, 0x06054b50], [8, arquivos.length, 2], [10, arquivos.length, 2], [12, tamIndice], [16, pos]]);
    return new Blob([...partes, ...indice, fim], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  const xml = v => String(v).replace(/[^\t\n\r -퟿-�\u{10000}-\u{10FFFF}]/gu, '').slice(0, 32000)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const letra = i => (i >= 26 ? letra(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + i % 26);
  function planilha(titulos, linhas, cols) {
    const cel = (v, c, r) => { const e = r === 1 ? ' s="1"' : ''; return typeof v === 'number'
      ? `<c r="${letra(c)}${r}" t="n"${e}><v>${v}</v></c>`
      : `<c r="${letra(c)}${r}" t="inlineStr"${e}><is><t xml:space="preserve">${xml(v == null ? '' : v)}</t></is></c>`; };
    const linhaXml = (l, i) => `<row r="${i + 1}">${l.map((v, c) => cel(v, c, i + 1)).join('')}</row>`;
    const corpo = [new Blob([linhaXml(titulos, 0)])];
    for (let i = 0; i < linhas.length; i += 2000) corpo.push(new Blob([linhas.slice(i, i + 2000).map((l, j) => linhaXml(l, i + j + 1)).join('')]));
    const larguras = (cols || COLUNAS.map(c => c.largura)).map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('');
    return [`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="15"/><cols>${larguras}</cols><sheetData>`, ...corpo, `</sheetData></worksheet>`];
  }
  function excel(abas) {
    const R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
    return zip([
      ['[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${abas.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`],
      ['_rels/.rels', `<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${R}"><sheets>${abas.map((a, i) => `<sheet name="${a.nome}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`],
      ['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${P}">${abas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${abas.length + 1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font><font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Segoe UI"/><family val="2"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1E2A38"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
      ...abas.map((a, i) => [`xl/worksheets/sheet${i + 1}.xml`, planilha(a.titulos, a.linhas, a.larguras)])
    ]);
  }

  // As linhas ficam na ordem devolvida pela API, a mesma da tela e do modelo
  const decimal = n => Number.isInteger(n) ? n.toFixed(1) : String(n);
  const valor = (r, k) => {
    const v = k === 'orderSourceName' ? r.orderSourceName || r.orderSourceCode : r[k];
    if (v == null) return '';
    if (k === 'piece') return v === '' ? '' : Number(v);
    if ((k === 'weight' || k === 'packageChargeWeight') && typeof v === 'number') return decimal(v);
    return String(v);
  };
  const converter = r => COLUNAS.map(c => valor(r, c.property));

  const TIT_RESUMO = ['Número de pedido JMS', 'Última bipagem', 'Data e hora', 'Base', 'Próxima / anterior', 'Viagem', 'Qtd de bipagens'];
  const LARG_RESUMO = [24, 36, 20, 28, 28, 20, 14];
  // número de pedido colado de qualquer jeito (linha, espaço, vírgula, ponto e vírgula, aspas); repetidos saem
  const lerPedidos = texto => Array.from(new Set(String(texto || '').split(/[\s,;"']+/).map(x => x.trim().toUpperCase()).filter(x => /^[A-Z0-9-]{6,40}$/.test(x))));
  // guarda de cada pedido só o necessário para a tela (sem nomes de pessoas): total e a bipagem mais recente
  function acumular(mapa, r) {
    const id = String(r.billNo); let g = mapa.get(id);
    if (!g) mapa.set(id, g = { id, n: 0, data: '', tipo: '', base: '', prox: '', viagem: '', passos: [] });
    const p = [String(r.scanDate || ''), String(r.scanType || ''), String(r.inputDept || ''), String(r.upOrNextStation || ''), String(r.transferCode || ''), String(r.difficultType || r.stayType || '')];
    g.n++; g.passos.push(p);
    if (p[0] >= g.data) { g.data = p[0]; g.tipo = p[1]; g.base = p[2]; g.prox = p[3]; g.viagem = p[4]; }
    return g;
  }
  const linhaResumo = g => [g.id, g.tipo, g.data, g.base, g.prox, g.viagem, g.n];
  function contar(lista, campo) {
    const m = new Map(); for (const g of lista) { const k = g[campo] || '(sem informação)'; m.set(k, (m.get(k) || 0) + 1); }
    return Array.from(m.entries()).map(e => ({ nome: e[0], n: e[1] })).sort((a, b) => b.n - a.n || a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  const API = { COLUNAS, TIT_RESUMO, LARG_RESUMO, converter, excel, lerPedidos, acumular, linhaResumo, contar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.CONSULTA = API;
})(typeof self !== 'undefined' ? self : this);
