/* falha-rel.js — análise de FALHA OPERACIONAL / CHECK-IN por período: agregação (ofensores, horários, bases...), leitura automática e planilha completa
   (Resumo com gráficos, Dia a dia com seletor de data, Check-in com nota de suspeita, Ofensores, Dia x hora, Falhas e Método). Só leitura. */
(function (root) {
  'use strict';
  var F = root.FALHA_OP;
  var p2 = function (n) { return String(n).padStart(2, '0'); };
  var dd = function (d) { return d ? d.split('-').reverse().join('/') : ''; };
  var SEVN = { critica: 'Crítica', alta: 'Alta', media: 'Média' };
  var SUSP = 30, CONF = 60;
  function xmlEsc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  // ---------- análise ----------
  // blocos: [{ dia, items }] (uma coleta do JMS por dia). Cada viagem é analisada uma vez; o "dia" dela é o da chegada (ou o planejado).
  function analisar(blocos, agoraMs, opc, de, ate) {
    var vistas = {}, viagens = [], falhas = [], checkins = [];
    blocos.forEach(function (b) {
      b.items.forEach(function (it) {
        if (it.sec || vistas[it.id]) return; vistas[it.id] = 1;
        var dia = String(it.aarr || it.arrival || '').slice(0, 10) || b.dia;
        if (de && ate && (dia < de || dia > ate)) return;
        var v = { it: it, id: it.id, dia: dia }; viagens.push(v);
        F.detectar(it, agoraMs, opc).forEach(function (a) { falhas.push(Object.assign({ it: it, id: it.id, dia: dia, quem: F.quem(it, a) }, a)); });
        var c = F.checkin(it, agoraMs, opc); if (c) { c.dia = c.dia || dia; checkins.push(c); }
      });
    });
    var ord = F.SEV_ORD;
    falhas.sort(function (x, y) { return x.dia.localeCompare(y.dia) || ord[x.sev] - ord[y.sev] || String(x.id).localeCompare(String(y.id)); });
    checkins.sort(function (x, y) { return y.score - x.score || x.dia.localeCompare(y.dia); });
    var R = { de: de, ate: ate, viagens: viagens, falhas: falhas, checkins: checkins, geradoEm: agoraMs };
    R.agg = agregar(R); return R;
  }
  function cont(arr, kf) { var m = {}; arr.forEach(function (x) { var k = kf(x); if (k == null || k === '') return; (m[k] = m[k] || []).push(x); }); return m; }
  function mediana(a) { a = a.filter(function (v) { return v != null && isFinite(v); }).sort(function (x, y) { return x - y; }); return a.length ? a[Math.floor(a.length / 2)] : null; }
  function media(a) { a = a.filter(function (v) { return v != null && isFinite(v); }); return a.length ? a.reduce(function (s, v) { return s + v; }, 0) / a.length : null; }
  function agregar(R) {
    var A = {}, fl = R.falhas, ck = R.checkins;
    var dias = []; if (R.de && R.ate) for (var d = new Date(R.de + 'T00:00:00Z'); d.toISOString().slice(0, 10) <= R.ate; d = new Date(d.getTime() + 86400e3)) dias.push(d.toISOString().slice(0, 10));
    A.dias = dias;
    var vD = cont(R.viagens, function (v) { return v.dia; }), fD = cont(fl, function (f) { return f.dia; }), cD = cont(ck, function (c) { return c.dia; });
    A.porDia = dias.map(function (dia) { var f = fD[dia] || [], c = cD[dia] || []; return { dia: dia, viagens: (vD[dia] || []).length, falhas: f.length, critica: f.filter(function (x) { return x.sev === 'critica'; }).length, alta: f.filter(function (x) { return x.sev === 'alta'; }).length, media: f.filter(function (x) { return x.sev === 'media'; }).length, viagensComFalha: new Set(f.map(function (x) { return x.id; })).size, checkins: c.length, suspeitos: c.filter(function (x) { return x.score >= SUSP; }).length, confirmados: c.filter(function (x) { return x.score >= CONF; }).length }; });
    A.totais = { viagens: R.viagens.length, falhas: fl.length, critica: fl.filter(function (x) { return x.sev === 'critica'; }).length, alta: fl.filter(function (x) { return x.sev === 'alta'; }).length, media: fl.filter(function (x) { return x.sev === 'media'; }).length, viagensComFalha: new Set(fl.map(function (x) { return x.id; })).size, checkins: ck.length, suspeitos: ck.filter(function (x) { return x.score >= SUSP; }).length, confirmados: ck.filter(function (x) { return x.score >= CONF; }).length };
    A.classes = F.CLASSES.slice().reverse().map(function (c) { return { nome: c[1], n: ck.filter(function (x) { return x.classe === c[1]; }).length }; });
    var rg = cont(fl, function (f) { return f.regra; });
    A.porRegra = Object.keys(rg).map(function (k) { var l = rg[k]; return { regra: k, nome: l[0].nome, grupo: l[0].grupo, sev: l[0].sev, n: l.length, viagens: new Set(l.map(function (x) { return x.id; })).size }; }).sort(function (a, b) { return F.SEV_ORD[a.sev] - F.SEV_ORD[b.sev] || b.n - a.n; });
    // operadores de check-in (quem registrou a chegada)
    var op = cont(ck, function (c) { return c.quem; });
    A.operadores = Object.keys(op).map(function (k) { var l = op[k]; var s = l.filter(function (x) { return x.score >= SUSP; }).length, cf = l.filter(function (x) { return x.score >= CONF; }).length; return { nome: k, checkins: l.length, suspeitos: s, confirmados: cf, pct: s / l.length, scoreMed: media(l.map(function (x) { return x.score; })), scoreMax: Math.max.apply(null, l.map(function (x) { return x.score; })), celulares: new Set(l.map(function (x) { return x.cel; }).filter(Boolean)).size, mesmoCel: l.filter(function (x) { return x.mesmoCelular; }).length, origens: new Set(l.map(function (x) { return x.origem; })).size, ultimo: l.map(function (x) { return x.dia; }).sort().pop(), app: l.filter(function (x) { return x.canal === 'App do motorista'; }).length }; }).sort(function (a, b) { return b.confirmados - a.confirmados || b.suspeitos - a.suspeitos || b.checkins - a.checkins; });
    A.operadores.forEach(function (o) { o.veredito = o.confirmados ? 'Ofensor: check-in confirmado fora de ordem' : (o.suspeitos >= 2 || (o.checkins >= 3 && o.pct >= 0.3)) ? 'Atenção: padrão de suspeita' : o.mesmoCel >= 2 ? 'Atenção: usa o celular de outra pessoa' : o.suspeitos ? 'Observar' : 'Sem suspeita'; });
    // motoristas (cadastro da viagem)
    var mo = cont(R.viagens, function (v) { return v.it.driver; });
    var fById = cont(fl, function (f) { return f.id; }), cById = {}; ck.forEach(function (c) { cById[c.id] = c; });
    A.motoristas = Object.keys(mo).map(function (k) { var l = mo[k]; var ff = []; l.forEach(function (v) { (fById[v.id] || []).forEach(function (f) { ff.push(f); }); }); var cs = l.map(function (v) { return cById[v.id]; }).filter(Boolean); return { nome: k, viagens: l.length, falhas: ff.length, criticas: ff.filter(function (x) { return x.sev === 'critica'; }).length, altas: ff.filter(function (x) { return x.sev === 'alta'; }).length, suspeitos: cs.filter(function (x) { return x.score >= SUSP; }).length, scoreMed: media(cs.map(function (x) { return x.score; })), transp: Array.from(new Set(l.map(function (v) { return v.it.carrier; }).filter(Boolean))).join(', ') }; }).sort(function (a, b) { return b.criticas - a.criticas || b.suspeitos - a.suspeitos || b.falhas - a.falhas; });
    function porChave(kf) {
      var vv = cont(R.viagens, function (v) { return kf(v.it); }), ff = cont(fl, function (f) { return kf(f.it); }), cc = cont(ck, function (c) { return kf(c); });
      return Object.keys(vv).map(function (k) { var f = ff[k] || [], c = cc[k] || [], tipos = {}; f.forEach(function (x) { tipos[x.nome] = (tipos[x.nome] || 0) + 1; }); return { nome: k, viagens: vv[k].length, checkins: c.length, suspeitos: c.filter(function (x) { return x.score >= SUSP; }).length, confirmados: c.filter(function (x) { return x.score >= CONF; }).length, falhas: f.length, criticas: f.filter(function (x) { return x.sev === 'critica'; }).length, altas: f.filter(function (x) { return x.sev === 'alta'; }).length, viagensComFalha: new Set(f.map(function (x) { return x.id; })).size, velMed: media(c.map(function (x) { return x.vel; }).filter(function (v) { return v != null && v < 300; })), pctPlanoMed: media(c.map(function (x) { return x.pctPlano; }).filter(function (v) { return v != null && v < 300; })), top: Object.keys(tipos).sort(function (a, b) { return tipos[b] - tipos[a]; }).slice(0, 3).join(' · ') }; }).sort(function (a, b) { return (b.criticas + b.altas) - (a.criticas + a.altas) || b.suspeitos - a.suspeitos || b.falhas - a.falhas; });
    }
    A.bases = porChave(function (o) { return o.origem || o.origin; });
    A.transps = porChave(function (o) { return o.transp || o.carrier; });
    // horários dos check-ins
    A.horas = []; for (var h = 0; h < 24; h++) A.horas.push({ h: h, n: 0, susp: 0 });
    A.heat = {}; dias.forEach(function (d) { A.heat[d] = { n: new Array(24).fill(0), s: new Array(24).fill(0) }; });
    ck.forEach(function (c) { var h = new Date(c.chegada).getUTCHours(); A.horas[h].n++; var s = c.score >= SUSP; if (s) A.horas[h].susp++; if (A.heat[c.dia]) { A.heat[c.dia].n[h]++; if (s) A.heat[c.dia].s[h]++; } });
    A.insights = insights(R, A);
    return A;
  }
  var pct = function (a, b) { return b ? Math.round(a / b * 100) : 0; };
  function insights(R, A) {
    var out = [], T = A.totais, ck = R.checkins;
    if (!T.viagens) return ['Nenhuma viagem no período.'];
    out.push('Foram analisadas ' + T.viagens + ' viagens e ' + T.checkins + ' check-ins de chegada: ' + T.confirmados + ' confirmados fora de ordem, ' + (T.suspeitos - T.confirmados) + ' prováveis (' + pct(T.suspeitos, T.checkins) + '% suspeitos no total).');
    var crit = R.falhas.filter(function (f) { return f.grupo === 'Check-in' && f.sev === 'critica'; });
    if (crit.length) out.push('Check-in antes da hora: ' + new Set(crit.map(function (f) { return f.id; })).size + ' viagem(ns) com check-in antes da saída, antes do lacre ou com percurso impossível. Ex.: ' + crit.slice(0, 3).map(function (f) { return f.id + ' (' + f.it.origin + ', ' + (f.quem || 'sem nome') + ')'; }).join('; ') + '.');
    else out.push('Nenhum check-in crítico (antes da saída/lacre ou percurso impossível) no período.');
    var vel = R.falhas.filter(function (f) { return f.regra === 'CHECKIN_VELOCIDADE' || f.regra === 'PERCURSO_IMPOSSIVEL'; });
    if (vel.length) out.push(new Set(vel.map(function (f) { return f.id; })).size + ' viagem(ns) exigiriam velocidade acima do real (nenhuma viagem normal passou de 72 km/h): o horário do check-in não é compatível com o percurso.');
    var o = A.operadores.filter(function (x) { return x.suspeitos > 0; })[0];
    if (o) out.push(o.nome + ' registrou ' + o.checkins + ' check-ins, ' + o.suspeitos + ' suspeitos (' + Math.round(o.pct * 100) + '%)' + (o.mesmoCel ? ', ' + o.mesmoCel + ' com o mesmo celular da saída' : '') + '. É o operador de check-in com mais suspeitas no período.');
    var cel = ck.filter(function (c) { return c.mesmoCelular; });
    if (cel.length) { var qs = {}; cel.forEach(function (c) { qs[c.quem] = 1; }); out.push(cel.length + ' check-ins foram feitos com o mesmo celular que registrou a saída, mas com nome diferente (' + Object.keys(qs).length + ' pessoa(s)): indica check-in feito por outra pessoa ou de outro lugar.'); }
    var b = A.bases.filter(function (x) { return x.criticas + x.altas > 0; })[0];
    if (b) out.push('Base mais ofensora: ' + b.nome + ' (' + b.criticas + ' críticas e ' + b.altas + ' altas em ' + b.viagens + ' viagens; principais: ' + b.top + ').');
    var tr = A.transps.filter(function (x) { return x.criticas + x.altas > 0; })[0];
    if (tr) out.push('Transportadora com mais falhas graves: ' + tr.nome + ' (' + (tr.criticas + tr.altas) + ' em ' + tr.viagens + ' viagens).');
    var dpior = A.porDia.slice().sort(function (a, b) { return (b.critica * 3 + b.alta) - (a.critica * 3 + a.alta); })[0];
    if (dpior && dpior.falhas) out.push('Pior dia: ' + dd(dpior.dia) + ' (' + dpior.critica + ' críticas, ' + dpior.alta + ' altas, ' + dpior.falhas + ' falhas em ' + dpior.viagens + ' viagens).');
    var sh = A.horas.filter(function (x) { return x.susp > 0; }).sort(function (a, b) { return b.susp - a.susp; })[0];
    if (sh) out.push('Os check-ins suspeitos se concentram por volta das ' + p2(sh.h) + 'h (' + sh.susp + ' de ' + sh.n + ' check-ins nessa hora).');
    var da = R.falhas.filter(function (f) { return f.regra === 'DESCARGA_ANTES_CHEGADA'; });
    if (da.length) out.push('Descarga bipada antes da chegada aparece em ' + pct(new Set(da.map(function (f) { return f.id; })).size, T.viagens) + '% das viagens: é um padrão estrutural da operação (itens bipados antes do veículo chegar), não de uma pessoa só. Peso baixo na nota de suspeita.');
    var pe = R.falhas.filter(function (f) { return f.regra === 'DESCARGA_PENDENTE'; });
    if (pe.length) out.push(new Set(pe.map(function (f) { return f.id; })).size + ' viagem(ns) concluídas com 5% ou mais dos itens carregados e não descarregados.');
    return out;
  }
  // ---------- gráficos (XML) ----------
  var PAL = ['C8102E', '1E2A38', '5B6B7D', '9AA7B5', 'E58A96', '2E7D5B', 'B26A00', '3F6FA8', 'C9D1DA', '7A2E3A'];
  function strCache(a) { return '<c:strCache><c:ptCount val="' + a.length + '"/>' + a.map(function (v, i) { return '<c:pt idx="' + i + '"><c:v>' + xmlEsc(v) + '</c:v></c:pt>'; }).join('') + '</c:strCache>'; }
  function numCache(a) { return '<c:numCache><c:formatCode>General</c:formatCode><c:ptCount val="' + a.length + '"/>' + a.map(function (v, i) { return '<c:pt idx="' + i + '"><c:v>' + v + '</c:v></c:pt>'; }).join('') + '</c:numCache>'; }
  function txPr(sz, color, bold) { return '<c:txPr><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="' + sz + '" b="' + (bold ? 1 : 0) + '"><a:solidFill><a:srgbClr val="' + color + '"/></a:solidFill></a:defRPr></a:pPr><a:endParaRPr lang="pt-BR"/></a:p></c:txPr>'; }
  function chartXml(ch) {
    var cat = '<c:cat><c:strRef><c:f>' + ch.sheet + '!' + ch.catRef + '</c:f>' + strCache(ch.cats) + '</c:strRef></c:cat>';
    var val = '<c:val><c:numRef><c:f>' + ch.sheet + '!' + ch.valRef + '</c:f>' + numCache(ch.vals) + '</c:numRef></c:val>';
    var dl = '<c:dLbls><c:spPr><a:noFill/></c:spPr>' + txPr(900, '1E2A38', false) + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';
    var tx = '<c:tx><c:v>' + xmlEsc(ch.serie || 'Qtd') + '</c:v></c:tx>';
    var plot, legend = '';
    if (ch.type === 'pie') {
      var dpts = ch.vals.map(function (_, i) { return '<c:dPt><c:idx val="' + i + '"/><c:bubble3D val="0"/><c:spPr><a:solidFill><a:srgbClr val="' + PAL[i % PAL.length] + '"/></a:solidFill><a:ln w="12700"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill></a:ln></c:spPr></c:dPt>'; }).join('');
      var dlp = '<c:dLbls><c:spPr><a:noFill/></c:spPr>' + txPr(900, 'FFFFFF', true) + '<c:showLegendKey val="0"/><c:showVal val="1"/><c:showCatName val="0"/><c:showSerName val="0"/><c:showPercent val="0"/><c:showBubbleSize val="0"/></c:dLbls>';
      plot = '<c:pieChart><c:varyColors val="1"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx + dpts + dlp + cat + val + '</c:ser><c:firstSliceAng val="0"/></c:pieChart>';
      legend = '<c:legend><c:legendPos val="r"/><c:overlay val="0"/>' + txPr(900, '1E2A38', false) + '</c:legend>';
    } else if (ch.type === 'line') {
      var mk = '<c:marker><c:symbol val="circle"/><c:size val="6"/><c:spPr><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill></c:spPr></c:marker>';
      plot = '<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/><c:ser><c:idx val="0"/><c:order val="0"/>' + tx +
        '<c:spPr><a:ln w="28575" cap="rnd"><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill><a:round/></a:ln></c:spPr>' + mk + dl + cat + val + '<c:smooth val="0"/></c:ser>' +
        '<c:marker val="1"/><c:axId val="111"/><c:axId val="222"/></c:lineChart>' +
        '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="b"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr>' + txPr(900, '1E2A38', false) + '<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
        '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/><c:axPos val="l"/><c:majorGridlines><c:spPr><a:ln w="6350"><a:solidFill><a:srgbClr val="E3E8ED"/></a:solidFill></a:ln></c:spPr></c:majorGridlines><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln><a:noFill/></a:ln></c:spPr>' + txPr(900, '5B6B7D', false) + '<c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
    } else {
      var horiz = ch.type === 'bar';
      plot = '<c:barChart><c:barDir val="' + (horiz ? 'bar' : 'col') + '"/><c:grouping val="clustered"/><c:varyColors val="0"/>' +
        '<c:ser><c:idx val="0"/><c:order val="0"/>' + tx + '<c:spPr><a:solidFill><a:srgbClr val="C8102E"/></a:solidFill></c:spPr><c:invertIfNegative val="0"/>' + dl + cat + val + '</c:ser>' +
        '<c:gapWidth val="50"/><c:axId val="111"/><c:axId val="222"/></c:barChart>' +
        '<c:catAx><c:axId val="111"/><c:scaling><c:orientation val="' + (horiz ? 'maxMin' : 'minMax') + '"/></c:scaling><c:delete val="0"/><c:axPos val="' + (horiz ? 'l' : 'b') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:spPr><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr>' + txPr(900, '1E2A38', false) + '<c:crossAx val="222"/><c:crosses val="autoZero"/><c:auto val="1"/><c:lblAlgn val="ctr"/><c:lblOffset val="100"/><c:noMultiLvlLbl val="0"/></c:catAx>' +
        '<c:valAx><c:axId val="222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="1"/><c:axPos val="' + (horiz ? 't' : 'l') + '"/><c:numFmt formatCode="General" sourceLinked="0"/><c:majorTickMark val="none"/><c:minorTickMark val="none"/><c:tickLblPos val="nextTo"/><c:crossAx val="111"/><c:crosses val="autoZero"/><c:crossBetween val="between"/></c:valAx>';
    }
    return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><c:roundedCorners val="0"/>' +
      '<c:chart><c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr sz="1100" b="1"><a:solidFill><a:srgbClr val="1E2A38"/></a:solidFill></a:defRPr></a:pPr><a:r><a:rPr lang="pt-BR" sz="1100" b="1"><a:solidFill><a:srgbClr val="1E2A38"/></a:solidFill></a:rPr><a:t>' + xmlEsc(ch.title) + '</a:t></a:r></a:p></c:rich></c:tx><c:overlay val="0"/></c:title>' +
      '<c:autoTitleDeleted val="0"/><c:plotArea><c:layout/>' + plot + '<c:spPr><a:noFill/></c:spPr></c:plotArea>' + legend + '<c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>' +
      '<c:spPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln w="9525"><a:solidFill><a:srgbClr val="C9D1DA"/></a:solidFill></a:ln></c:spPr></c:chartSpace>';
  }

  /** Insere os gráficos na 1ª aba (Resumo) de um .xlsx gerado pelo ExcelJS. */
  async function addCharts(JSZip, buf, charts, sheetIdx) {
    var zip = await JSZip.loadAsync(buf);
    var CT = '[Content_Types].xml', ct = await zip.file(CT).async('string');
    var si = sheetIdx || 1, sheetPath = 'xl/worksheets/sheet' + si + '.xml', relPath = 'xl/worksheets/_rels/sheet' + si + '.xml.rels';
    var drawRels = '', anchors = '', ctAdd = '<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>';
    charts.forEach(function (ch, i) {
      var k = i + 1;
      zip.file('xl/charts/chart' + k + '.xml', chartXml(ch));
      ctAdd += '<Override PartName="/xl/charts/chart' + k + '.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>';
      drawRels += '<Relationship Id="rId' + k + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart' + k + '.xml"/>';
      anchors += '<xdr:twoCellAnchor><xdr:from><xdr:col>' + ch.from.col + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + ch.from.row + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>' +
        '<xdr:to><xdr:col>' + ch.to.col + '</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>' + ch.to.row + '</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>' +
        '<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="' + (k + 1) + '" name="Gráfico ' + k + '"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr><xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>' +
        '<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" r:id="rId' + k + '"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>';
    });
    zip.file('xl/drawings/drawing1.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' + anchors + '</xdr:wsDr>');
    zip.file('xl/drawings/_rels/drawing1.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + drawRels + '</Relationships>');
    zip.file(CT, ct.replace('</Types>', ctAdd + '</Types>'));
    var rel = zip.file(relPath) ? await zip.file(relPath).async('string') : '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
    rel = rel.replace('</Relationships>', '<Relationship Id="rIdDraw1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/></Relationships>');
    zip.file(relPath, rel);
    var sx = await zip.file(sheetPath).async('string');
    if (!/xmlns:r=/.test(sx)) sx = sx.replace('<worksheet ', '<worksheet xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" ');
    var m = /<legacyDrawing|<tableParts|<extLst|<\/worksheet>/.exec(sx);
    sx = sx.slice(0, m.index) + '<drawing r:id="rIdDraw1"/>' + sx.slice(m.index);
    zip.file(sheetPath, sx);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }


  root.FALHA_REL = { analisar: analisar, agregar: agregar, SUSP: SUSP, CONF: CONF, SEVN: SEVN, dd: dd, addCharts: addCharts };
})(typeof globalThis !== 'undefined' ? globalThis : this);
