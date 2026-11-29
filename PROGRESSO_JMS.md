# Estudo do JMS · andamento (para retomar de onde parou)

Só leitura no JMS. Sem baixar ou exportar arquivos.

**CONCLUÍDO em 26/11/2026.** Não verificado: extensão recarregada no navegador; coleta completa do Piso com a esteira; DWS (consulta estoura 60 s).

## Pedidos do usuário (25/11/2026), em ordem
- Consultar os dados das telas úteis, "faça tudo", sem pedir aprovação (vale só para leitura).
- "aprenda tudo sobre o sistema"; "depure cada módulo entendendo como os dados são puxados".
- "quando renovar o ciclo continue de onde parou" (agendamento CronCreate 4f1c2ddf, de hora em hora, vale só com a sessão aberta).
- "crie uma aba chamada backlog": backlog de recebimento, processamento e expedição de um turno para o outro, em MÓDULO SEPARADO só para backlogs.
- "crie um módulo chamado indicadores teste mikael": pesquisar na rede os principais indicadores de sort center, ver como obter no JMS e criar no módulo, completo, com fatos e números reais.

## Situação
- [x] Mapa das 303 telas (MAPA_MODULOS_JMS.md)
- [x] Esteira Cruzada, DWS, relatório consolidado, falta de bipe, backlog 24H, previsões
- [x] Esteira aplicada no piso (v2.42.0, backup em ..\PainelCGE1234_backup_piso_v2.41.0)
- [x] Pesquisa de indicadores (fontes quase sem metas confiáveis: não inventar metas)
- [x] Consultas das 303 telas capturadas (213 consultaram) e gravadas no fim do MAPA_MODULOS_JMS.md
- [x] Parâmetros fechados (eficiência exige `levelType:1`, `dateType:'2'`, `agencyAreaCode`, `agencyCenterCode`)
- [x] Módulo Indicadores teste Mikael (indteste.html/js/css, indtestecore.js, RelatorioApi no core.js; ViagemParaBaseApi exportado). Testado no JMS: 13 indicadores sem erro em 23 e 24/11; veículos calculam (24/11: 8 chegadas deslacradas sem horário de chegada no JMS). Tela vista com respostas simuladas.
- [x] Módulo Backlog. Código real no JMS (26/11 00:04): 8 min 25 s, 0 falhas. Viradas 25/11 06h 124.715 / 14h 148.334 / 22h 147.807 / 00:04 142.255 (receb. 46.584, proc. 11.518, exped. 84.153).
- [x] Testes com dados reais; LEIA-ME.txt (v2.42.0)

- [x] 26/11: 104 abas internas em 75 telas gravadas no mapa; 7 indicadores oficiais novos no módulo (v2.43.0), testados no JMS em 23, 24 e 25/11.

## Medições (25/11)
- **Esteira Cruzada:** POST `/businessindicator/bigdataReport/detail/sdp_ass_scan_small_upper_detail`, routeName `SortingResultsInfo`, corpo `{current,size,waybillNo:[até 500],countryId:'1'}`. **size máximo 1000** (acima disso o servidor recusa). Campos: waybillNo, networkName, sortingPlanCode, equipmentCode, weight, packageNo (saca), gridNo, cyclesNum, gridCode, scanTime, fallTime, thirdCode, bagUserName (dado pessoal: não guardar).
  Viagem (500 carregados): 424 na esteira, todos antes da carga, 406/410 mesma saca, mediana 7,6 h e p90 9,8 h até a carga.
  Esteira x histórico em 3.000 recebidos de 6 chegadas (idade até 47 h), com o código de produção: esteira confirmou 2.276, todos também no histórico (0 a mais); histórico achou 100 que a esteira não confirmou; 624 nenhum. Tempo 41 s x 138 s.
- **DWS:** `.../sdp_ass_scan_large_detail` estourou 60 s (100 pedidos pela tela e 1 pedido direto).
- **Relatório consolidado da secundária:** 38/38 viagens saídas com contagem igual à nossa (216.836), 1º e último bipe iguais (máx. 0,2 min). 5 sem saída: atraso até 4 min e 9,8%. loadingScanEndTime = último bipe. optLoadEndTime de -30 a +6 min.
- **Falta de bipe SC 24/11 (oficial):** 179.562 a bipar; 4.797 sem bipe de recebimento (2,67%); 1.970 sem expedição (1,10%); geral 1,88%. Consultas `center_missscan_next_total` e `_sum`.
- **Backlog SC 24H, data 23/11 (oficial):** processado 83.493; backlog 14.845 (17,78%). Campos inSum 8.341, ouSum 511, oprateStayTotal 5.993, rpCode 4.328 (relação campo/coluna ainda não confirmada). Consultas `.../detailDir/businessin/operate/center_stay_sum` e `_total`.
- Previsões de volume (CenterCargo, NetworkCargo), Padrão de Carregamento e multi-rota: sem linhas com os filtros padrão.
- Telas crisbi: parâmetros capturáveis envolvendo `COM_HTTP.reqList` do componente `Detail`.
- [x] 26/11: releitura das 90 telas sem consulta (47 em branco; detalhe parcial no mapa porque o filtro de saída do navegador bloqueou o restante; não contornar).
