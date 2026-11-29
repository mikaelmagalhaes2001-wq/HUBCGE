'use strict';
/* Monta a planilha detalhada do "Sem bipe na expedição" fora da tela: a extensão continua respondendo enquanto o Excel é gerado. */
self.window = self;
importScripts('lib/exceljs.min.js', 'lib/jszip.min.js', 'expcore.js', 'plano-docas.js', 'expdet.js');
self.onmessage = async e => {
  try {
    const { linhas, historico, opts } = e.data;
    self.postMessage({ passo: 'montando as abas' });
    const out = self.ExpDet.buildDetalhado(self.ExcelJS, linhas, historico, opts);
    self.postMessage({ passo: 'gravando o arquivo' });
    let buf = await out.wb.xlsx.writeBuffer();
    buf = await self.ExpDet.addCharts(self.JSZip, buf, out.charts);
    const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), copia = u8.slice();
    self.postMessage({ ok: true, buf: copia.buffer, count: out.count }, [copia.buffer]);
  } catch (err) { self.postMessage({ ok: false, erro: String((err && err.message) || err) }); }
};
