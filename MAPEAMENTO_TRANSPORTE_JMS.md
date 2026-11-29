# Mapeamento do transporte no JMS · Saída de veículos (MG CGE 53102)

Levantado em 25/11/2026 (17:00–17:25) nas telas do módulo Transporte e nas respostas da API, com a sessão do usuário. Somente leitura.
Amostra: 105 viagens principais (18 a 25/11) no estudo histórico e 35 viagens do dia (30 ativas, 5 canceladas).

**Fora do escopo (não mapeado):** o código-fonte do JMS e os demais menus de Transporte (Informações básicas, Planejamento de rota, Transporte aéreo, Análise de dados, GRIS, Fretes, Registro do sistema e os relatórios de secundárias).

## 1. Telas
| Tela | Menu | Consulta principal |
|---|---|---|
| Consulta de Viagens (principais) | Transporte de linha principal > Gestão de Viagens | `GET /transportation/tmsShipment/page` |
| Detalhe da principal | ícone "Operação" | `tmsShipment/traceDetail`, `trackingDeatil/loading/scan/list`, `trackingDeatil/locking/scan/page` |
| Consulta de Viagens Secundárias | Transporte de linha secundária > Gestão de viagens | `POST /transportation/tmsBranchTrackingDetail/page` |
| Detalhe da secundária | ícone "Operação" | `tmsBranchTrackingDetail/loading/scan/list`, `.../locking/scan/page`, `.../operate/record/list` |
| Bipe a bipe | link do resumo de carga | `trackingDeatil/loading/scan/page` (`routeName: monitoringSearchLoading`) |

As consultas de detalhe das **secundárias** nos endpoints das principais voltam **vazias** (bipes) ou sem paradas.

## 2. Status da viagem (`shipmentState`) — iguais nas duas telas
| Código | Tela | Texto original | Observação |
|---|---|---|---|
| 0 | Planejado | 待调度 (aguardando programação) | |
| 1 | Programado | 已调度 (programado) | **secundária carregando, ou até lacrada e já descarregando no destino, continua 1** |
| 2 | Carregando | 待执行 (aguardando execução) | a tradução da tela difere do original |
| 3 | Em Trânsito | 在途 | |
| 4 | Concluído | 已完成 | há casos sem saída e/ou sem chegada registradas |
| 5 | Cancelado | 已作废 | |

Não existe status "Carregada" nem "Lacrada" na viagem: isso vem dos campos abaixo.

## 3. Colunas da lista principal → campo
Número da tarefa `shipmentNo` · Nome `shipmentSimpleName` · Status `shipmentState` · Atributos do negócio `businessAttribute` · Sazonais `promotion` · MDF-e `mdfENum` · Placa `plateNumber` · Km Google `totalGoogleMileage` · Eixos `plateNumberTwo`, `plateNumberTwo2`, `plateNumberTwo3` (+`...VehicleType`) · Nº de pedidos `scanMainWaybillNum` (**viagem inteira**, inclui outras bases nas rotas de passagem) · Origem/Destino `startCode`/`endCode` · Turno `shifts` · Semirreboque `trailerNumber` · Atributo da rota `lineAttributes` · Motorista `driverName`/`driverContact` · Rota de referência `lineSimpleName` · Partida planejada `plannedDepartureTime` · **CHECK-IN `startSignTime`** · Saída real `actualDepartureTime` · Chegada planejada/real `plannedArrivalTime`/`actualArrivalTime` · **Lacre `actuallockTime`** · Deslacre `actualUnlockTime` · Transportadora `carrierName` · Horas extras `overtimeType`/`overtimeReasons`.

## 4. Colunas das secundárias → campo (diferenças)
CHECK-IN `startSignTime` · Bipe de carregamento p/ expedição `loadStartTime` (**início**) · Lacre `lockTime` · Check-out do condutor `appDepartureTime` · Saída real `actualDepartureTime` · Previsão de chegada `estimateArrivalTime` · Chegada para descarregamento `unloadStartTime` · Deslacre `unlockTime` · Chegada no CD `clockTime` · Check-in do motorista no destino `appArrivalTime` · Chegada real `actualArrivalTime` · Tipo de linha `distributionType` · Pedidos `scanMainWaybillNum` · Veículo usado/planejado `actualVehicleTypegroup`/`vehicleTypegroup`.
A lista **não traz** `loadEndTime` nem `optLoadEndTime`.

## 5. Detalhe: paradas (`tmsShipmentStopVOList`)
`sortNum`, `networkCode`, `plannedArrivalTime`, `actualArrivalTime`, `plannedDepartureTime`, `actualDepartureTime`, `loadStartTime` (início da carga), **`loadEndTime` ("Tempo de término do carregamento")**, **`optLoadEndTime` ("Hora de término do carregamento da operação")**, `unloadStartTime`, `unloadEndTime`, `optUnloadEndTime`, `mileage`, `usetime`, `actualDrivingTime`. Também: `batchTime` (lote), `lockTime`, `unlockTime`, `appDepartureTime`, `handlingType` (1 carrega, 2 descarrega, 3 os dois).

## 6. Resumo de carga, selo e eventos
- `loading/scan/list`: `loadingTypeName` 1 = carga, 2 = descarga; `scanNetworkCode`; `scanWaybillNum` (bipes), `scanPackageNum` (sacas), `scanWaybillSingleNum` (batida), `scanStartTime`, `scanEndTime`, `scanTotalTime`, `onlyLoadCount`, `onlyUnloadCount`.
- `locking/scan/page` ("Selo info"): `scanType` **3 = lacrado**, **4 = deslacrado**; `billCode` = nº do selo; `scanTime`; `scanUser`; `networkName`.
- `eventList` / `operate/record/list`: 1 装车 carga, 2 卸车 descarga, 3 锁车 / 封发车扫描 lacre, 4 解锁 / 到解车扫描 deslacre, 5 发车打卡 saída, 6 到车打卡 chegada. **Não há evento de "carregamento concluído".**
- `loading/scan/page`: `billCode`, `packageCode`, `scanTime`, `scanUser`, `nextStation`, `scanType`. A ordem das páginas não é por hora: ler todas.

## 7. Armadilhas confirmadas
1. **`loadEndTime` NÃO é carga encerrada.** WFGX26112500205: 17:00:50 na API às 17:05, 17:09:50 na tela minutos depois, bipe ao vivo 17:07:33 (e 17:23 mais tarde), sem lacre. Era a causa de veículo carregando aparecer como concluído.
2. **O resumo de bipes atrasa.** Às 17:07: resumo 22.044 bipes / 633 sacas / último 17:04:39; bipe a bipe 23.452 linhas / 672 sacas / último 17:07:33.
3. **`optLoadEndTime` é raro e sozinho não basta.** Preenchido em 7 de 31 viagens principais com carga (histórico), em nenhuma das do dia. Na JBGX26111800019 marcou 17:55, mas houve bipe até 20:44 e o lacre saiu 21:10.
4. **Concluído com buracos.** No histórico, 10 viagens estado 4 sem saída registrada tinham atividade no destino (ex.: WFGX26112400196).
5. **Secundária deslacrada no destino ainda "Programado"** e sem saída (SRTR22607595351).
6. **Rotas de passagem** (RBP/RAO → CGE → CHV): bipes e `scanMainWaybillNum` da origem não são do CGE.
7. **Horários inconsistentes** existem (saída antes do lacre; SRTR22607558591 com saída registrada depois do deslacre no destino).
8. `lockTime` bateu com o selo/evento de lacre em todas as viagens comparadas.

## 8. Situações do painel (regra, nesta ordem)
| Situação | Regra |
|---|---|
| CANCELADA | estado 5 |
| NO DESTINO | saiu e há deslacre, descarga ou chegada no destino (ou estado 4 com saída comprovada) |
| EM TRÂNSITO | saída real / check-out do condutor / estado 3, sem registro no destino |
| CARREGADA LACRADA | lacre na base e nenhuma prova de saída |
| CARREGADA | `optLoadEndTime` preenchido e nenhum bipe mais de 2 min depois |
| CARREGANDO | carga aberta e último bipe há até 30 min |
| CARGA PARADA | carga aberta, sem bipe há mais de 30 min, sem lacre e sem fim da operação |
| AGUARDANDO | check-in e nenhum bipe (origem: `startSignTime`; passagem: chegada na parada do CGE) |
| NÃO INICIADA | sem check-in e sem bipe |

**CARGA PARADA** não foi pedida: foi criada porque, sem bipe e sem fechamento, o JMS não permite afirmar nem "carregando" nem "carregada". O limite de 30 min (`paradoMin` em `saidacore.js`) não é um dado do JMS; o usuário confirmou mantê-lo.
Secundárias: como a lista não traz o fim de carga da operação, só passam a carregadas quando lacradas.
No histórico, o check-in de origem apareceu muitas vezes **depois** do início da carga (5 de 7 casos do dia), então AGUARDANDO tende a ser raro.
O JMS não informa o volume total que o veículo vai levar: com carga aberta o painel não mostra percentual.

## 9. Foto do dia · 25/11/2026 17:24:17 (30 ativas)
Gerada executando a coleta do painel sobre os horários e quantidades reais.

| ID | Tipo | Saída plan. (dia hora) | Situação real | Prova | Remessas no CGE | Status JMS |
|---|---|---|---|---|---|---|
| DBGX26112500350 | Passagem | 25 18:00 | **NÃO INICIADA** | sem check-in e sem bipe de carga na base | 0 | Programado |
| JBGX26112500009 | Passagem | 25 18:00 | **NÃO INICIADA** | sem check-in e sem bipe de carga na base | 0 | Programado |
| WFGX26112500205 | Principal | 25 18:00 | **CARREGANDO** | último bipe 17:23 (há 1min, bipe a bipe) · 5.766 bipes em 15 min | 27.396 | Carregando |
| SRTR22607565611 | Sec. | 25 20:00 | **CARGA PARADA** | sem bipe há 51min (último 16:33, bipe a bipe); sem lacre e sem fim de carga da operação | 15.073 | Programado |
| SRTR22607581071 | Sec. | 25 20:00 | **CARGA PARADA** | sem bipe há 1h47 (último 15:37, bipe a bipe); sem lacre e sem fim de carga da operação | 9.282 | Programado |
| SRTR22607581080 | Sec. | 25 22:00 | **CARGA PARADA** | sem bipe há 1h09 (último 16:14, bipe a bipe); sem lacre e sem fim de carga da operação | 6.583 | Programado |
| SRTR22607625151 | Sec. | 26 00:00 | **CARREGADA LACRADA** | lacre 16:00 | 15.911 | Programado |
| SRTR22607544431 | Sec. | 24 22:00 | **NO DESTINO** | deslacrada no destino 11-25 05:57 | 7.973 | Concluído |
| WFGX26112400196 | Principal | 24 22:00 | **NO DESTINO** | deslacrada no destino 11-24 23:46 | 21.340 | Concluído |
| SRTR22607546951 | Sec. | 24 23:00 | **NO DESTINO** | deslacrada no destino 11-25 01:13 | 11.014 | Concluído |
| SRTR22607558591 | Sec. | 24 23:30 | **NO DESTINO** | deslacrada no destino 11-24 14:29 | 3 | Concluído |
| SRTR22607565700 | Sec. | 25 00:00 | **NO DESTINO** | deslacrada no destino 11-25 07:36 | 5.475 | Concluído |
| SRTR22607574851 | Sec. | 25 00:00 | **NO DESTINO** | deslacrada no destino 11-25 07:11 | 5.376 | Concluído |
| SRTR22607583960 | Sec. | 25 00:00 | **NO DESTINO** | deslacrada no destino 11-25 02:45 | 4.953 | Concluído |
| SRTR22607584051 | Sec. | 25 00:00 | **NO DESTINO** | deslacrada no destino 11-25 02:26 | 20.080 | Concluído |
| SRTR22607594980 | Sec. | 25 00:00 | **NO DESTINO** | deslacrada no destino 11-25 05:01 | 3.034 | Concluído |
| SETR22607645291 | Sec. | 25 01:00 | **NO DESTINO** | deslacrada no destino 11-25 03:04 | 1.269 | Concluído |
| SRTR22607583140 | Sec. | 25 01:00 | **NO DESTINO** | deslacrada no destino 11-25 03:53 | 2.106 | Concluído |
| SRTR22607597300 | Sec. | 25 01:00 | **NO DESTINO** | deslacrada no destino 11-25 10:18 | 3.368 | Concluído |
| SRTR22607578311 | Sec. | 25 01:30 | **NO DESTINO** | deslacrada no destino 11-25 08:23 | 3.197 | Concluído |
| SRTR22607577111 | Sec. | 25 02:00 | **NO DESTINO** | deslacrada no destino 11-25 07:09 | 7.256 | Concluído |
| JBGX26112500025 | Principal | 25 03:00 | **NO DESTINO** | deslacrada no destino 11-25 09:03 | 3.367 | Concluído |
| SRTR22607569620 | Sec. | 25 03:00 | **NO DESTINO** | deslacrada no destino 11-25 06:01 | 5.067 | Concluído |
| SRTR22607569680 | Sec. | 25 03:00 | **NO DESTINO** | deslacrada no destino 11-25 06:43 | 7.150 | Concluído |
| SRTR22607584120 | Sec. | 25 03:00 | **NO DESTINO** | deslacrada no destino 11-25 06:29 | 9.080 | Concluído |
| SRTR22607565911 | Sec. | 25 03:30 | **NO DESTINO** | deslacrada no destino 11-25 04:45 | 4.070 | Concluído |
| SRTR22607583691 | Sec. | 25 03:30 | **NO DESTINO** | deslacrada no destino 11-25 06:05 | 5.544 | Concluído |
| DKGX26112500211 | Principal | 25 11:00 | **NO DESTINO** | deslacrada no destino 11-25 11:26 | 24.715 | Concluído |
| SRTR22607595351 | Sec. | 25 14:00 | **NO DESTINO** | deslacrada no destino 11-25 14:56 | 142 | Programado |
| JBGX26112500029 | Passagem | 25 18:00 | **NO DESTINO** | chegada no destino 11-25 16:14 | 0 | Concluído |

## 10. Leitura de bipes: duas armadilhas que valem para QUALQUER módulo (medido em 25/11)
1. **Paginação perde bipes.** `loading/scan/page` e `unloading/scan/page` não mantêm ordem entre páginas. DKGX26112400205, 23.028 bipes: em páginas de 5.000 vieram 17.202 e 21.550 únicos; em página única (`size=50000`), 23.028. Em 380 consultas de página única não faltou nem repetiu linha.
2. **Secundária precisa de dois endpoints para a carga.** `tmsBranchTrackingDetail/loading/scan/page` x `trackingDeatil/loading/scan/page`: SRTR22607388840 18.577 x 3.756; SETR22607464540 11.782 x 0. Ler os dois e juntar por remessa.
A seção 6 e a foto da seção 9 foram feitas ANTES desta descoberta: quantidades de bipes ali podem estar menores que o real.
Outros módulos do Hub que paginam esses endpoints (ex.: `DescargaApi`, páginas de 500, no Recebimento) NÃO foram alterados nem conferidos.

## 11. Saldo de piso (`saida/pisocore.js`, `saida/pisoui.js`)
PISO = bipe de descarregamento na base e nenhum bipe de carregamento na base depois. Histórico individual: `POST /operatingplatform/scanRecordQuery/listPage` (100 linhas por página). Processado = "Encomenda inserida em lote". O sorter não é usado.

Prova (100 pacotes do saldo por dia de recebimento; 700 no total, nenhum com saída bipada na base): ainda com último registro na base: 25/11 100% · 24/11 97% · 23/11 76% · 22/11 25% · 21/11 20% · 20/11 13% · 19/11 7%. O restante aparece em outra base.
Segunda amostra pelo motor (600 antigos): 24-48h 84% na base · 2-4 dias 42% · mais de 4 dias 14% · 1 com saída.
Por isso: até 24h entra direto; mais antigo só depois de conferido.
Cobertura (carregados que tinham descarga): 92% a 94% em 24-25/11; com o que veio carregado da origem e não foi bipado, 98%. Esses sem bipe ficam FORA do total (em viagens de hoje, 85% da amostra não tinha nenhum bipe na base).
Motor x conta independente nos dados reais (~18h de 25/11): saldo 114.801 = 114.801; antigos 15.340 = 15.340; recebidos = carregados + saldo.
Rota: base de entrega -> próxima parada dos carregamentos lidos (histórico até 24/11 acertou 97,6% de 149.976 bipes de 25/11). Segmento/doca: plano de docas, comparando sem o sufixo "-MG" (sem segmento caiu de 34.014 para 5.216 pacotes).
Limites: número de registro no JMS, não contagem física; antes do período lido (6 dias, até 15) nada aparece; chegada sem viagem no JMS não aparece.

## 12. Estimativa de saída
plano + (lacre − plano) típico + (saída − lacre) típico, da mesma linha; sem 3 viagens, mesmo destino no mesmo horário; senão, sem estimativa.
Teste com cada viagem prevista pelas outras: 130 de 153 com estimativa, mediana 9 min, 86% até 30 min, 95% até 60 min. O teste usa viagens de dias antes e depois da prevista.
Reprovados: volume ÷ ritmo (mediana 41 min); somar volume ao horário (piorou); "agora + duração" para quem começou atrasado (piorou).
O volume por saída é ALOCAÇÃO do piso da rota em ordem de horário, com teto no volume alto (p80) da linha.

## 13. Piso atual (v2.40.0) — substitui as regras das seções 11 e 12 no que divergirem
- **Até 24h:** bipe de descarga sem bipe de carga depois. **Acima de 24h:** `POST /businessindicator/bigdataReport/detail/trajectory_monitor_detail` (routeName `TrackRealTimeMonitoringNew`, `{current,size<=1000,queryType:2,modleType:'modern',countryId:'1'}`). 25/11: 37.805 linhas = 37.805 pacotes; o mais novo na base tinha 24,7h, o mais antigo 21 dias; dos 4.938 "inserida em lote" nenhum tinha carga depois. A lista não traz próxima parada; a base de entrega é `dispatchNetworkName`.
- **Em lote x solto (até 24h):** histórico com `scanType:'建包扫描'`, 200 remessas por consulta, páginas de 100, 6 em paralelo: cerca de 160 pacotes/s.
- Janela padrão 3 dias. Rota de passagem sem bipe de carga na base não disputa o piso.
- **Estimativa de carga = carregado + piso da rota** (piso = recebido em 48h sem carga). Histórico só quando não há piso. Teste 22–25/11 com o piso no início da carga: 66 secundárias, erro mediano 10% (482 pacotes), 46 até 20%, 51 até 30%, soma 299.342 x 312.602. Histórico: 39% (segunda 139%). CHV, 12 viagens: 47% de erro mediano e soma 27% abaixo. Nenhum método testado resolve o CHV.
- **Rodada completa ao vivo (código de produção na página do JMS, 25/11 19:37):** 18 min do zero, primeiro número em ~5 min, 0 falhas. Piso 118.768 = em lote 105.921 + solto 11.886 + problemático 961. Cobertura 92%.

## 14. Indicadores de carregamento
Espera = bipe de descarga → bipe de carga na base. Sacaria = `packageCode` BR…; batido = sem lote. Tempo ativo = intervalos de até 10 min. Por colaborador = `scanUser` do bipe de carga.
25/11 (3 dias, 75 viagens, 70 lacradas): espera sacaria mediana 7h34 (90% até 22h09); batido 8h03 (90% até 25h44); duração 1h23; ativo 1h10; 3.152 pacotes/h ativa; 111 sacas/h; 6 s entre sacas; 5 s entre batidos; último bipe → lacre 6 min; 7,5% batido; 40 colaboradores.
Conferido por conta independente na SRTR22607583691: 5.544 pacotes, 5.105 em saca, 439 batidos, 140 sacas, 75 min, 4 pessoas, nenhuma diferença.

## 15. Cadastro do sorter e DWS
- Tela Dispositivo inteligente > "Manutenção da solução de triagem de correia cruzada" (`smartdevice/assSortingPlanMaintenance`, portas em `smartdevice/assSortingPort/queryPageAssSortingPort`). Plano ativo **53102-003-2**, uso misto chegada e partida. 565 linhas porta x base x próxima estação x 3 segmentos (prefixos MG, MG1, CHV). Lidas 519 únicas pela tela (a paginação repete linhas). Não foi clicado Editar/Excluir/Adicionar/Importar.
- Cruzamento: 68% dos pacotes carregados para o CHV são de bases com segmento CHV no cadastro. A rota aprendida dos bipes (97,6% de acerto) continua sendo a usada.
- **DWS/triagem automática** (amostra de 150 do piso, 143): `EQUIPAMENTOCGE`, fonte "Equipamento de triagem automática", coletor `GJ-…-1-NN`: "Chegadas ao centro" com peso, "Digitalização de descarga" e "Encomenda inserida em lote". Peso mediano 0,26 kg. (NN de 01 a 12 coincide com as 12 induções: inferência.)
- **Solto** (7 da amostra): `BALANCA CGE 01/03` ou leitura manual, sem lote. Peso mediano 4,64 kg (amostra pequena).

## 16. Alcance do mapeamento do JMS
Menu completo: 13 módulos e 716 entradas (inclui títulos de grupo): Infos Básicas 62, Operação 50, Serviços Integrados 42, Clientes 46, Gestão de Bases 61, Financeiro 81, Transporte 106, Qualidade de serviço 63, Indicadores de Negócios 77, Cabine de dados 23, Dispositivo inteligente 62, Gestão da comunidade 5, Planejamento 38.
Mapeadas em detalhe só as telas usadas pela saída: Consulta de Viagens (principal e secundária) e detalhes, bipes de carga/descarga, selo, consulta de bipagens, monitoramento de movimentação em tempo real, cadastro de triagem. As demais NÃO foram abertas; o código-fonte do JMS não foi mapeado.

## 17. Recebimento: mesma perda de bipes, corrigida (25/11)
Com `Core.DescargaApi` (páginas de 500): JBGX26112200038 585 de 2.354 pacotes não vistos; DBGX26112200242 3.630 de 11.076. O total de linhas vinha certo (linhas repetidas no lugar das perdidas). Em página única: 0 perdidos (2.354, 11.076 e 21.577).
Piso (v2.41.0): `problemático` do monitor só entra com bipe de descarga na base.
