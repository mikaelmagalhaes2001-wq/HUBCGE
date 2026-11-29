# Hub CGE · Análises JMS (J&T) — Como o sistema funciona e como depurar

Versão deste documento: **v2.29.3** (23/11/2026). Base: **MG CGE, código 53102**. Analista: J&T Brasil.
Pasta no PC: `C:\Users\JETBH\Documents\PainelCGE` (extensão Chrome/Edge carregada sem compactação).

---

## 1. O que é

Extensão Chrome/Edge (Manifest V3) que usa **a sessão do JMS já aberta no navegador** (token em `localStorage.YL_TOKEN` do site `jmsbr.jtjms-br.com`) para consultar a API `https://gw.jtjms-br.com` e gerar painéis e planilhas do CGE. **Somente leitura**: nenhum módulo escreve no JMS. Não guarda senha.

Regras de trabalho acordadas com o usuário:
- Responder em **português**, curto, direto, e **dizer com honestidade o que foi e o que não foi testado**.
- Dados "100% reais" = coletados agora do JMS, nunca estimados ou de planilha antiga.
- O usuário não gosta de demora: entregar primeiro o que ele pediu, explicar depois.

## 2. Mapa da pasta (arquivos principais)

| Arquivo | Papel |
|---|---|
| `manifest.json` | versão, permissões, hosts (`*.jtjms-br.com`, techis, consultadanfe) |
| `hub.html` / `hub.js` | tela inicial com os cards de cada módulo e o estado do token |
| `background.js`, `bridge.js` | service worker, mensagens, downloads, alarmes |
| `core.js` (raiz) | **Sem bipe no recebimento** (lógica pura) + montagem das linhas da Expedição |
| `painel.html/js`, `rec.js` | módulo Recebimento sem bipe (FBR) |
| `exp.html/js`, `expcore.js`, `expdet.js` | **Sem bipe na expedição**; `expdet.js` monta a planilha detalhada |
| `previsao.html`, `previsao/*` | **Previsão de recebimento** (veículos a caminho / no pátio / descarregando) |
| `previsao/collector.js` | coletor que roda **dentro da aba do JMS** (`jmsCollect`) |
| `previsao/core.js` | regras de descarga, status, turnos, planilha (`buildRows`, `analyze`, `buildWorkbook`) |
| `previsao/dash-*.js` | dashboard (UI, mapa, veículos, xlsx, Feishu, Techis) |
| `saida.html`, `saida/*`, `saidacore.js` | **Saída de veículos** (carregamento, lote, janela, lacre, atrasos) |
| `plano-docas.js` | foto da planilha DOCAS E ROTAS (294 segmentos): doca, esteira, horário de expedição, gestor |
| `registro`, `arbitragem`, `prazo`, `scsc`, `semmov*`, `falha`, `sorter`, `avaria`, `extravio`, `radar`, `enc`, `nfe`, `token` | demais módulos do Hub |
| `jmsclass.js` | classificação de anomalias de dados |
| `lib/` | ExcelJS, JSZip (builds de navegador) |
| `REGRAS_JMS.md` | regras do transporte do JMS confirmadas em 757 viagens |
| `LEIA-ME.txt` | histórico de versões (mais novo no topo) |

Padrão de cada módulo: `*.html` (tela) + `*.js` (UI e coleta) + `*core.js` (lógica pura, sem DOM e sem rede, testável em Node).

## 3. API do JMS usada

Base `https://gw.jtjms-br.com`, cabeçalhos: `authToken`, `lang: PT`, `langType: PT`, `timezone: GMT-0300`, `routeName` (muda por tela; `monitoringSearch` funciona para as consultas de viagem). Caminhos principais (prefixo `/transportation/`):

| Endpoint | Uso |
|---|---|
| `tmsShipment/page` | lista de viagens (current, size, startDateTime, endDateTime, searchType=manage, endCode) |
| `tmsShipment/traceDetail?shipmentNo=` | detalhe: `shipmentDetail.tmsShipmentStopVOList[]` (por parada: `actualArrivalTime`, `unlockTime`, `unloadStartTime`, `unloadEndTime`, `networkCode`) e `eventList` |
| `trackingDeatil/loading/scan/list?shipmentNo=` | bipes. `loadingTypeName` **'1' = carga, '2' = descarga**, `scanNetworkCode`, `scanStartTime`, `scanEndTime`, `scanWaybillNum` |
| `unloading/loading scan/page` | bipes paginados |
| `tmsBranchTrackingDetail/page` | rotas secundárias (SRTR) |
| `podTracking` (keywordList) | rastreio de remessa; **1 keyword por chamada** |

Estado da viagem `shipmentState`: 0 Planejado · 1 Programado · 2 Carregando · 3 Em trânsito · 4 Concluído (= chegou) · 5 Cancelado. Tipo: 2 Regular (DKG/DBG/WFG) · 4 Extra (JBG). Detalhes em `REGRAS_JMS.md`.

Horários do JMS vêm como `YYYY-MM-DD HH:mm:ss` já em horário de Brasília. O código os trata como "horário de parede" (UTC = local) via `wallDate()`/`W()`; **não converter fuso**.

## 4. Recebimento / Previsão — regras de status (v2.30.0)

**v2.30.0 (vale hoje, `DESC_MODO_JMS = true`, definida pelo usuário)**: DESCARREGADO = `shipmentState` 4 (como a Consulta de Viagens mostra), mesmo com bipe correndo (o JMS marca no check-in; medido em 24/11). Não concluída: DESCARREGANDO = há bipe de descarregamento (`scanD.ini`); NO PATIO = check-in sem bipe. `DESC_MODO_JMS=false` volta à regra v2.29.3 descrita abaixo (progresso/optUnloadEnd).

Arquivo: `previsao/core.js` → `descarga(it, now)`, `buildRows`, `analyzeTrip`. Painel e planilha usam a mesma função; as quantidades (pacotes) seguem o mesmo status.

**Indicador de descarga finalizada**: `tmsShipmentStopVOList[CGE].optUnloadEndTime` (coluna "操作卸车结束时间" da tela de detalhe do JMS, `optUnloadEnd` no coletor). Preenchido quando a operação finaliza a descarga do veículo. Em 23/11, só 6 de 103 viagens o tinham.

Regra (definida pelo usuário e conferida com o JMS):
1. **DESCARREGADO** — indicador `optUnloadEnd` preenchido (com diferença se faltou bipe); **ou** o JMS marca Concluída (`shipmentState 4`) **e** a descarga foi feita (≥ `DESC_JMS_PCT` = 90% do carregado bipado, ou nenhum bipe novo há `DESC_PARADA_MIN` = 90 min).
2. **DESCARREGANDO** — a descarga começou (check-in + deslacre e bipe depois dele; sem deslacre, ≥ 50% bipado) e ainda não terminou: JMS não concluiu, ou Concluída mas com menos de 90% bipado e ainda bipando.
3. **NO PATIO (AGUARDANDO)** — só check-in: sem deslacre e sem bipe de descarga relevante, mesmo com a viagem Concluída.
4. T1/T2/T3 — ainda não chegou.

**Concluída (estado 4) é só indício**: o JMS marca no check-in (BRE-CGE-0000-4: Concluída às 10:40 com 8 de 16.695 bipados). Só CGE (53102): check-in = parada do CGE; bipes = linhas de descarga com `scanNetworkCode` 53102; bipe antes do deslacre/check-in = antecipado. Rota secundária (sem dado de bipe) usa o deslacre. `DESC_USAR_ESTADO_JMS = false` volta à regra antiga só por bipe.

Fatos medidos no JMS (22 e 23/11): não existe evento de descarga concluída (eventos: 1 carregar, 2 descarregar, 3 lacrar, 4 deslacrar, 5 saída, 6 chegada); `stateVOS` vem vazio; a lista agregada `loading/scan/list` atrasa (BRE-CGE-1000-2: lista 29 bipes x 2.321 reais) e `unloadEndTime` pode errar (FRAN-CGE-0500-1: último bipe real 22/11 20:32, unloadEnd 23/11 17:16). Bipes individuais (hora exata): `trackingDeatil/unloading/scan/page` (GET, `shipmentNo`, `scanNetworkCode`, `size` até 5000, `countNum` nas páginas seguintes, `routeName: monitoringSearchUnLoading`; a ordem não é por hora); o equivalente de carregamento é `loading/scan/page` com `scanNetworkCode` da origem e `routeName: monitoringSearchLoading`. Caso de atenção: S10-CGE-0600-1 (23/11) foi finalizada pela operação às 18:26 com 45% bipado e bipes ainda correndo; pelo JMS ela é descarregada (aparece "com diferença").

### Carga em saca x carga batida (por viagem)
Da lista de bipes de carregamento (`loading/scan/list`, linhas `loadingTypeName = '1'`): `scanWaybillNum` = pedidos, `scanWaybillSingleNum` = **carga batida** (pedidos bipados soltos, sem saca), `scanPackageNum` = **sacas/lotes** (ID BR…). **Carga em saca** = pedidos − batida. Conferido nos bipes individuais: FEC-CGE-0235-1 = 2.283 pedidos = 262 sem pacote (batida) + 2.021 em 72 sacas BR (a lista diz 73 sacas). Campos: `it.sacas`, `it.batida` (coletor); `emSaca`, `pctBatida` (core); painel: colunas "Sacas (lotes BR)", "Carga em saca (pedidos)", "Carga batida (pedidos)", detalhe da viagem, totais por turno; planilha: aba Viagens e resumo por turno. Viagem sem dado de bipe fica fora das somas (não vira "em saca").

## 5. Saída de veículos (carregamento)

**v2.37.0:** as regras de situação e o mapeamento de campos estão em `MAPEAMENTO_TRANSPORTE_JMS.md` (`saidacore.js › situacao` e funções `aplicar*`). Nunca usar `loadEndTime`/`scanEndTime` como carga encerrada.

`saidacore.js` → `trip(it, now, o)` e `analisar(items, o)`. Usa `it.batch` (fechamento do lote "HH:mm"), `pdep`/`adep` (saída planejada/real), `lock` (lacre), `ls/le` (início/fim do carregamento), `loteDe()`. Gera as abas Janela de carregamento, Lote (fechamento) e **Viagens (detalhe)**.

**Plano de docas (v2.29.0)**: `plano-docas.js` expõe `PLANO_DOCAS` indexado pelo 2º segmento (ex.: `C187-17`). `saidacore.js` junta, por **destino da viagem = antecessor do plano**, as docas e os horários H EXPED. Novas colunas em Viagens (detalhe): *Janelas do plano (H exped)*, *Docas do plano*, *Segmentos no plano*, *Saída x janela do plano* (±30 min, passando da meia-noite; "Destino sem plano" quando não há correspondência). O plano é **foto** da planilha de 22/11; para atualizar, enviar a planilha nova e regenerar `plano-docas.js`.

## 6. Sem bipe na expedição

`expcore.js` + `expdet.js` (+ `core.js` para as linhas). Origens: D-2, Relatório de varredura, lista colada. Analisa por **viagem de saída** (carga, lacre, saída, quem fez) e pelo último bipe no CGE. `expdet.js` gera Resumo, Detalhado, Histórico de bipes, Por saca, Responsáveis, Por viagem de saída, Por viagem recebida.
v2.29.0: `enriquecerPlano()` cruza o `Segmento (3 segmentos)` (ex.: `MG,C187-17,209`; só vem na origem Relatório de varredura) com `PLANO_DOCAS` e acrescenta: 2º segmento, base, antecessor, tipo de linha, doca, linha de esteira, esteira, horário de expedição, gestor, própria/franquia, origem, rota atual e *Segmento no plano?* (`NÃO CADASTRADO` quando falta).
Observação do teste: no segmento C187-17 a coluna Doca saiu vazia; **não foi confirmado** se o plano realmente não tem doca para esse segmento.

## 7. Como depurar (roteiro)

**Passo 0 — a sessão**: abrir o JMS, logado. No console da aba do JMS: `localStorage.YL_TOKEN` deve existir. Sem token = o Hub mostra erro de sessão.

**Passo 1 — o dado do JMS está certo?** (antes de culpar o código)
- Abra a viagem na tela do JMS e compare com `traceDetail`. No console do JMS:
  ```js
  const h={authToken:localStorage.YL_TOKEN,lang:'PT',langType:'PT',timezone:'GMT-0300',routeName:'monitoringSearch'};
  await (await fetch('https://gw.jtjms-br.com/transportation/tmsShipment/traceDetail?shipmentNo=DKGX26112100003',{headers:h})).json()
  ```
- Veja as paradas do CGE (`networkCode` 53102): `actualArrivalTime`, `unlockTime`, `unloadStartTime`, `unloadEndTime`.
- Bipes: `/transportation/trackingDeatil/loading/scan/list?shipmentNo=...` (somar `scanWaybillNum`, filtrar `loadingTypeName`='2' e `scanNetworkCode`='53102').

**Passo 2 — o que o coletor entregou?** Rodar `jmsCollect({day:'AAAA-MM-DD',back:4,baseCode:'53102',baseSimple:'CGE'})` na aba do JMS (colar o conteúdo de `previsao/collector.js` e chamar). Retorna `{items, stats}`. Em `stats`: `listadas`, `canceladas`, `viaDetalhe`, `falhasDetalhe` (deve ser 0), `fantasmas`, `carry`, `porChegada`. Cada `item` tem `aarr`, `unlock`, `scanD {n, ini, fim}`, `legC {n, pend}`, `unloadEnd`, `state`.

**Passo 3 — a regra** (Node, sem rede):
```js
global.self=global; const C=require('./previsao/core.js');
const now=new Date('2026-11-22T18:48:00Z');   // horário de parede: UTC = local
C.situacaoDesc(item, now);                      // DESCARREGADO | DESCARREGANDO | null
C.buildRows(items, now);                        // linhas do recebimento
```
Para gerar a planilha em Node: carregar `lib/exceljs.min.js`, usar `C.buildWorkbook`, salvar com `wb.xlsx.writeBuffer()` + `fs.writeFileSync` (o `writeFile` do build de navegador **falha**).

**Sintomas comuns**
| Sintoma | Causa provável | Onde olhar |
|---|---|---|
| Tudo vem DESCARREGADO/DESCARREGANDO, nada AGUARDANDO | regra antiga ou `aarr` ausente | `descarga()` e `PATIO` em `previsao/core.js` |
| Viagem "concluída" mas ainda bipando | lista de bipes atrasada | comparar `scanD.fim` com `unloadEndTime` (Passo 1); corrigido em v2.29.1 |
| "Sem sinal" na Previsão | GPS Techis não disponível/sem login | `previsao/techis.js` |
| Coluna de plano vazia na Expedição | origem sem `Segmento (3 segmentos)` ou segmento não cadastrado | `expdet.js › enriquecerPlano`, `plano-docas.js` |
| "Destino sem plano" na Saída | destino sem antecessor correspondente | `saidacore.js › planoDe` |
| Falha de rede / 401 | token expirou | reabrir/refazer login no JMS |
| Lista de bipes cortada | páginas grandes | `falhasDetalhe` e `routeName` |

**Limitações do ambiente do assistente (Claude)**
- `javascript_tool` do Chrome dá timeout em ~45 s: rodar em Promise de fundo e consultar variáveis `window.__x` depois.
- Saída longa é truncada; para trazer dados grandes ao sandbox: escrever em um `<pre>`, usar `get_page_text`. Mais de ~60 KB vai para arquivo em `/tmp/claude-tool-results/`; abaixo disso vem inline (gasta contexto).
- Gzip+base64 (`CompressionStream`/`DecompressionStream`) para mover código para a aba.
- O shell do sandbox **não alcança** sites fora da lista de permitidos; o JMS só é acessível pelo navegador.
- Chrome: `select_browser` deviceId `bbbbb4af-ff15-4da6-b5bf-26d14d5c331d`; se perder o grupo de abas, `tabs_context_mcp` com `createIfEmpty:true`.
- Arquivos para o PC: `device_commit_files` para `C:\Users\JETBH\Documents\PainelCGE\...` (o shell não escreve lá).

## 8. Fluxo de atualização (como entregar mudanças)
1. Editar em `/mnt/user-data/outputs/PainelCGE_v2.28.1/` (cópia de trabalho; mantém o nome da pasta).
2. Testar em Node com dados simulados e, quando possível, comparar com o JMS real.
3. Subir `manifest.json` (versão), adicionar entrada no topo de `LEIA-ME.txt`.
4. Gerar o zip `PainelCGE_vX.Y.Z.zip`.
5. Gravar os arquivos alterados no PC com `device_commit_files`; pedir ao usuário para recarregar a extensão em `chrome://extensions`.

## 9. Pendências em aberto
- **5 lotes MG CHV (remetente F MTL-MG) que chegaram errados em NSR**: BR10553124962, BR10545021881, BR10547901921, BR10552285421, BR10553690619. O JMS só mostra "inserida em lote" em F MTL-MG (21/11 15:25–15:46), sem os pacotes; falta a lista de waybills ou outro endpoint para achar o destino correto.
- Rotas secundárias (SRTR) de NSR não mapeadas.
- Validar a v2.29.1 dentro da extensão real (recarregar e gerar a planilha de recebimento).
- Confirmar se o plano tem doca para C187-17 (coluna Doca vazia no teste).
- Techis (GPS) indisponível → previsão "Sem sinal".

## 10. Arquivos entregues nesta sessão (em /mnt/user-data/outputs)
`NSR_todos_os_dados_14-21_11.xlsx` · `Previsao_de_descarregamento_22-11.xlsx` · `Recebimento_CGE_22-11_celular.png` · `Descarregando_CGE_22-11_celular.png` · `PainelCGE_v2.29.0.zip` (e o v2.29.1 gerado ao final).
