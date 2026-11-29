# Regras do transporte do JMS usadas pelo Hub (confirmadas em 757 viagens reais do CGE, 14/10–13/11/2026)

Estado da viagem (`shipmentState`): 0 Planejado · 1 Programado · 2 Carregando · 3 Em trânsito · 4 Concluído · 5 Cancelado.
- 3: 19 de 20 com saída e lacre, nenhuma com chegada. 4: 97% com chegada. 5: 97% sem nenhum horário real.
- Cancelada (5) com saída, lacre ou volume: não entra nos números, mas aparece em "Qualidade dos dados" (7 casos em 30 dias).

Tipo da viagem (`shipmentType`): 2 = Regular · 4 = Extra (hora extra). Nulo só em canceladas/rascunho.
- Regular: transportType GX, businessAttribute 1, ID DKG/DBG/WFG, sem overtimeType.
- Extra: transportType 1, businessAttribute 2, ID JBG, overtimeType preenchido (2, 9, 10, 11, 22).
- As três marcas coincidiram em 100% das viagens ativas. Uma regular e várias extras podem sair da mesma linha no mesmo horário: não é duplicidade.

Paradas (`handlingType`): 1 só carrega · 2 só descarrega · 3 descarrega e carrega (intermediária).
- Viagens que passam pelo CGE (ex.: RAO→CGE→CHV) têm tipo 3 nele: entram no Recebimento e na Expedição.

Não existe campo "primária/troncal" no módulo de transporte do JMS. O Hub usa Regular/Extra.
