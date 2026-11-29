# Mapa de módulos do JMS · usuário MG CGE · 25/11/2026

Duas leituras: primeiro o menu ("Menu com Permissões" e "Todos os Menus"); depois um robô de leitura abriu **cada tela liberada** (seção "Leitura de cada tela", no fim).

**Como ler:** a lista traz os **343 itens liberados** para o usuário (de 719 no menu; a contagem inclui títulos de grupo, como "Gestão de Viagens"). As 376 sem permissão não estão listadas.
"Para que serve" é uma **leitura pelos nomes das telas**, exceto nas marcadas com ★, que foram abertas e tiveram campos e consultas conferidos (ver `MAPEAMENTO_TRANSPORTE_JMS.md`). Filtros, colunas, botões e abas de cada tela estão no fim do arquivo. Regras internas e código do JMS **não foram mapeados**.

| Módulo | Liberados / total | Para que serve |
|---|---|---|
| Infos Básicas | 7 / 62 | cadastros de bases, abrangência de CEP, pacotes problemáticos |
| Operação | 32 / 50 | rastreio, bipagens, etiquetas de lote, barrados e devolvidos, monitoramento de bipagem |
| Serviços Integrados | 21 / 43 | compras, estoque de materiais, avisos, etiquetas avulsas |
| Clientes | 13 / 46 | pedidos de coleta, agendamento, consulta de encomendas |
| Gestão de Bases | 16 / 61 | funcionários e clientes da base, pedidos, ajustes de pagamento |
| Financeiro | 8 / 81 | CT-e, DC-e, MDF-e, faturamento |
| Transporte | 60 / 107 | transportadoras, motoristas, viagens principais e secundárias, lacre, fretes |
| Qualidade de serviço | 39 / 63 | tickets, arbitragem, pacote problemático, avaria, extravio, reclamação |
| Indicadores de Negócios | 67 / 77 | prazos, falta de bipe, backlog, previsões, ocupação, movimentação |
| Cabine de dados | 15 / 23 | painéis de volume, fluxo, peso, formação de sacas |
| Dispositivo inteligente | 44 / 62 | segmentos, DWS, esteira cruzada, planos e eficiência de triagem |
| Gestão da comunidade | 2 / 5 | base de conhecimento |
| Planejamento | 19 / 38 | linhas, trechos, padrão de carregamento, segmentos, volume de transbordo |

## Infos Básicas
Informações de estações · Cadastro de Bases · Consulta Info Bases · Revisão das informações do motorista · Abrangência de Coleta e Entrega de Bases · Cadastro de abrangência por faixa de CEP · Info Pacotes Problemáticos

## Operação
Rastreamento do pacote · Status do pedido JMS (tempo real) · Comparação das bipagens (tempo real) · Consulta das bipagens (tempo real) ★ · Impressão de etiqueta de lote de primeiro segmento · Impressão de etiqueta de lote de segundo segmento · configuracao de segmento de lote Hub · Imprimir lote Lastmile · Gestão de pacotes barrados · Gestão de pacotes devolvidos · Monitoramento de tipagem de coleta (novo) · Monitoramento de tipagem de expedição (novo) · Monitoramento de tipagem de recebimento (novo) · Monitoramento de bipagem de entrega (novo) · Monitoramento de operações de pedidos de FM · Total de Central de Embarque e Desembarque · Taxa de processamento de alertas de reclamações · Relatório de POD · Relatório de reentrega · Taxa de pontualidade de expedição · Relatório de quantidade de pedidos por motorista · Volume de processamento de bases · Declaração de liberação do motorista · Relatório de assinatura do motorista (novo) · Relatório Raio de Entrega · Distribuição dos períodos de funcionamento dos pontos de venda · Relatório de Taxa de Pesagem do Centro de Origem · Correios · Rastreamento de pedidos de encaminhamento · Impressão de romaneio entrega · Impressão do formulário de entrega da primeira etapa · Romaneio de devolução

## Serviços Integrados
Gestão de Compras · Requisição de compra · Gestão de Estoque · Meu inventário · Gestão de entrada galpão · Gestão de saída galpão · Confirmação recebimento de carga · Detalhes da atualização do estoque · Infos Básicas · Gestão de relacionamento de distribuição · Estatisticas de dados · Relatório de compra de materiais · Relatório de entrada de materiais em armazém · Relatório de Inventário de Materiais · Detalhe de saída de armazém · Painel de anúncios · Notificação dos negócios · Notificação on-line · Impressão de etiqueta omissa · Impressão sem smartlabel · Histórico WhatsApp

## Clientes
Gestão de FM pedidos · Consulta de Agendamento · Gestão de Correios · Gestão de onda dos pedidos coletados · Agendamento de pedidos · Configuração de agendamento especial · Coletor de Loja · Agendamento · Consulta de pedidos · Consulta abrangente de encomendas · Descrições NCM · Handover Tracking · Configuração do QR Code para realização de pedidos

## Gestão de Bases
Gestão de funcionários da base · Gestão de infos cliente · Informação de Clientes · Configuração de Peso Isento de Cálculo do Volume · Gerar Pedidos · Recebimento de Pedidos do Website · Gestão de pedido JMS de remessa · Gestão de pedido JMS de entrega · Gestão de pedido JMS First Mile · Registro de ajustes de pgto · Confirmação de ajustes de pgto · Relatório de pacotes sem número de pedido JMS · monitoramento de encomendas sem código · Status pagamento C2C · Análise de motoristas ativos · Central ID de Viagens

## Financeiro
Gestão CTe · Gestão de DCE · Gestão MDFe · Gestão de adiantamento de receitas/despesas · Relatório Faturamento · Relatório Pré-Fatura Shein · Fórmulas de arrendondamento · Tipos de pagamento adiantado

## Transporte
Gestão de Bases · Gestão de infos da base · Gerenciamento de informações de aeroporto · Gestão de Transportadores · Transportador de rede · Transportadores temporários · Transportador de linha secundária · gestão de motoristas e veículos · Cadastro de veículo da linha principal · Cadastro de veículos linha secundária · Gestão de Motoristas e Veículos de Última Milha · Cadastro de motoristas de linha principal · Cadastro de motoristas de linha secundária · Nível de motoristas Lastmile · Gestão de Viagens · Gestão de ID Viagens · Gerenciamento de anomalia em trânsito · Configuração de tipo de exceção · Tipos de violação da operadora · Relatório de violação da operadora · Auditoria de violação da operadora · Planejamento de Transporte · Viagens dentro do horário · Viagens fora do horário · Programação de veículos · Programação de viagens dentro do horário · Programação de viagens fora do horário · Cadastro de vôo · Gestão de ID viagem · Relatório de remessa · Relatório de pegar · Detalhes do pedido · Gestão de viagens de linha secundária · Consulta de Viagens Secundárias ★ · Relatório de dados de linha secundária · Relatório consolidado da linha secundária · Gestão de check-in de motorista · Check-in de exceção do motorista · Dados de monitoramento de mini · Rastreamento de tarefas de mini · Gerenciamento de Exceções · Detalhes de pontualidade do transporte de linha secundária Relatório · Relatório de pontualidade do transporte de linha secundária Novo · Gestão de Mini Tarefas Secundárias · Dados operacionais · Check-in Condutor · Dados de monitoramento · Consulta de Viagens ★ · Declaração de tempo de transporte do tronco Novo · Relatório de remoção de lacre do veículo · Lista de solicitação de monitoramento · Retorno SM · Relatórios de sinistros · Gestão de Monitoramento MDF-e · Liquidação de Linha Secundária de Transporte · Manutenção Preço Frete Secundária · Reconciliação Transportadoras Secundária · Manutenção de pedágio · Registro de operações · Registro de gerenciamento de linha

## Qualidade de serviço
Acompanhamento de pedidos a entregar · Acompanhamento de pedidos coletados · Painel de e-mail · Relatório de e-mail · Painel de dados de ordens de serviço da plataforma · Ticket da Plataforma · Gestão de Tickets da Plataforma · Tratamento de Tickets da Plataforma · Gerenciamento de ordem de serviço · Registro de pedido · Recorde de problemas · Gerenciamento de ticket comum · Processamento de tickets comum · Gerenciamento de tickets de ressarcimento · Gerenciamento de configuração básica · Configuração de tipo · Parametrização CC/IM · Configuração do tipos de atendimento ao cliente · Configurações de tickets comum · Declaração de arbitragem · Minha declaração · Minha responsabilidade · Gestão de Pacote Problemático · Registro de Pacote Problemático · Consulta de Pacote Problemático · Monitoramento de pacote problemática · Configuração de Pacotes Problemáticos · Gestão de pedidos com falta de informação · Gerenciamento de conclusão · Consulta sobre a conclusão do sistema · Rastreamento de anormalia · Consulta de evento anormal · Relatório de exceções · Gerenciamento de tipo anormal · Configuração de nó · Relatório de Taxa de Extravio · Relatório de Taxa de Avaria · Relatório de recebimento de reclamação · Relatório de PNR

## Indicadores de Negócios
Dados básicos · Configuração de Prazos · Taxa de coleta no prazo · Taxa de expedição no prazo SC-> HUB · Alerta de Atraso SLA · Taxa de transferência no prazo Coleta->SC Origem · Taxa de envio errado · Taxa de expedição no prazo SC->SC(Novo) · Taxa de cumprimento de prazo · Monitoramento de bipagem de entrega · Taxa de expedição no prazo HUB->PDD (novo) · Status geral de rastreamento · Relatório de Monitoramento do TikTok · Entrega realizada · Shipping Time · Determinação de responsabilidade de ponta a ponta · Consulta de responsabilização de ponta a ponta · Ocupação Rota Secundária (Novo) · Manutenção da carga da linha de derivação · Taxas de carga do alimentador · Quantidade Total de Transferência · Monitoramento de Volume de Transferência · Tempo de chegada · Taxa de Ocupação · Relatório de Ocupação · Padrão de Carregamento · Detalhes de pontualidade de chegada e partida · Taxa de carregamento rota troncal · CHEGADA · Taxa de saída no prazo · Tendência da Volumetria · Relatório de falta de bipagem · Falta de bipe de coleta · Falta de bipe LM · Falta de bipe SC · Novo relatório de falta de bipe HUB · Relatório de Varredura Perdida de Chegada e Partida do Centro novo · Taxa de pesagem nas transferências · Anomalias no tracking (entregas) · Monitoramente de backlog · Backlog SC 24H · Report Consolidado · Alerta de Capotamento (Novo) · Monitoramento das operações do armazém da Kwai · Monitoramento de coleta · Relatório de Consolidação de Pacotes · Monitoramento de entrega da base · Relatório POC · Relatório de Monitoramento EPOP · Taxa de triagem errada · Estatística de itens retidos na base (dias corridos) · Taxa oportuna do upload da digitalização · Taxa de Upload de Bipe no Prazo (Resumo PDD) · Previsão de remessas no centro · Previsão de volume de saída das estações · Monitoramento de movimentação em tempo real (novo) ★ · Monitoramento de taxa de devolução · Relatório de coleta falsificada · Monitoramento de pedido de devolução assinado · Status da assinatura dos pacotes · Previsão de chegada de encomendas na filial · Relatório da taxa de assinatura T0 · Relatório Yoyi · Relatório de Entrega Yoyi · Índice de centros · Configuração básica · Tabela de classificação do centro

## Cabine de dados
Total de Pedidos JMS Integrados · Análise completa de encomendas · Volume de clientes · Análise do volume de negócios do outlet (novo) · Dashboard de Filiais · Análise de entrada e saída de transbordo novo · Taxa de consolidação de pacotes para transferência · Taxa de formação de sacos na saída · Relatório Operacional do Centro · Análise de segmento de peso de estação · Análise de fluxo de pacote · Análise de fluxo de peso · Clientes integrados sem pedidos · Infos básicos de cliente · Monitoramento de fluxo

## Dispositivo inteligente
Monitoramento de consultas · Estatísticas de Código de Postal · Estatísticas de Segmento de Código Postal · Monitoramento de recebimento de código de três segmentos · Monit.o de análise de código de três segmentos · Primeiro Segmento · Abrangência de coleta · Manutenção do 2º segmento do código de coleta (novo) · Terceiro Segmento · Terceiro Segmento Faixa de CEP · Dicionário de dados · Configuração de carregamento multi-rota para saída do porto · Consultar tarefas de upload · Gerenciamento básico · Gerenciamento de SC · Gestão de armazenamento · Estatísticas de inventário · inventário do armazém SC · Inventório PDD · Gerenciamento de transferência · Detalhe de saída de armazém · Detalhes do inventário · Gestão de materiais · Pedido de emissão · Consulta de materiais · Consulta de rastreamento · Aquisição de materiais · Relatório de estatística · Estatística de Criação Recorrente de Eco Bag · Retidos Fora do Prazo · Manutenção de Informações Básicas · Manutenção de informações entre bandas · Manutenção de informações DWS · Gerenciamento de Planos de Triagem · Manutenção da solução de triagem de correia cruzada ★ · Manutenção da solução de triagem DWS · Consulta de Informações da Esteira Cruzada · Classificando informações de resultados · Capacidade de triagem central · Capacidade de triagem de equipamentos · Quantidade de alimentação da mesa de indução · Estatísticas anormais · Consulta de Informações DWS · Relatório de Eficiência

## Gestão da comunidade
Documentação da base de conhecimento · Minha coleta

## Planejamento
Gestão de infos da base · Gestão de Linha Principal · Gestão de Trechos · Taxa de Ocupação · Relatório de Ocupação · Padrão de Carregamento · Configuração da malha · Quantidade Total de Transferência · Gestão de Linha Secundária · Tempo de Distribuição(Novo) · Turno de coleta · Turno de entrega · AQREB (Alerta de quantidade de recebimento e envio da base) · AQRESC(Alerta de quandidade de recebimento e envio do SC) · Segundo Segmento · Terceiro Segmento · Dados de operação do centro · Análise de volume de transbordo · Transferência para a mesma cidade Manutenção da atribuição

## Telas que interessam à saída de veículos
Foram abertas e têm estes campos. **Os dados delas não foram consultados**, então ainda não se sabe se vêm preenchidos para a MG CGE nem se batem com os nossos números.

| Tela | O que tem | Uso possível |
|---|---|---|
| Esteira Cruzada > Classificando informações de resultados | pedido JMS, saca, 3 segmentos, porta de triagem, equipamento, peso, horário de chegada no compartimento | saber o que passou no sorter **pelo próprio JMS**, sem a rede local |
| DWS > Classificando informações de resultados | encomenda ou saca, equipamento, porta, peso, horário no compartimento | o mesmo para o que passa no DWS |
| Relatório consolidado da linha secundária | encomendas escaneadas, início e término do carregamento, "término do carregamento da operação", duração, lacre | conferir os indicadores de carga. Os dois campos de término precisam ser medidos antes de usar (o `loadEndTime` da outra consulta não é fim de carga) |
| Consulta de Viagens Secundárias | CHECK-IN, bipe de carregamento, lacração, saída real | conferir o status de cada viagem |
| Falta de bipe SC | pedidos a bipar e não bipados no recebimento e na expedição | número oficial para conferir os relatórios de falta de bipe |
| Backlog SC 24H e Monitoramente de backlog | quantidade parada por etapa, por SC e por dias | comparar com o piso |
| Previsão de volume de saída das estações e Previsão de remessas no centro | volume estimado por destino | testar na estimativa da CHV |
| Padrão de Carregamento | cubagem, capacidade e pedidos médios por modelo de veículo e trecho | teto de carga por veículo |
| Configuração de carregamento multi-rota para saída do porto | base, próxima estação, configuração | regra de destino por rota |

## Leitura de cada tela
Feita em 25/11/2026: **303 telas abertas, 303 carregaram**. São os 308 itens com tela própria menos 5 endereços repetidos (os 343 da tabela acima incluem títulos de grupo). 239 mostraram colunas; nas outras só havia filtros, campos, botões ou gráficos antes de consultar.

**O que o robô fez:** abriu a tela, esperou carregar e anotou os nomes de filtros, colunas, botões e abas. Fora o menu e o fechamento das abas abertas por ele, não clicou em nada. Não consultou, não exportou, não alterou e não guardou o conteúdo das tabelas.

**Limites:** só a aba que abre por padrão foi lida (as outras aparecem pelo nome); janelas que só aparecem após um clique não foram vistas; "B alteram" é a classificação **pelo nome** do botão; Consultar, Limpar, Exportar, Cancelar, Confirmar e botões que eram só números foram omitidos.

Legenda: **F** filtros · **C** colunas · **B** botões.

### Cabine de dados
**Análise completa de encomendas** `dataCabinndex/orderReport`
- F (campos): Consulte; Selecionar data e hora
- B: Modo de lista
- Gráficos: 1
**Análise de entrada e saída de transbordo novo** `dataCabinndex/TransitPortNew`
- F: Horário de início; Horário de término; SC; Pedido mãe e filhos
- C: Data; Nome da regional; Código da Regional; Nome SC; Código SC; Qtd processada total; Volume de transferência de carga; Quantidade recebida; Quantidade expedida; Entrada; Intracidade; Saída de porto; transbordo; Outros
- B: Ajuda
- Abas: Resumo
**Análise de fluxo de pacote** `dataCabinndex/ExpressFlow`
- F (campos): Consulte; Selecionar data e hora; Selecione
- B: Modo de lista
- Gráficos: 2
**Análise de fluxo de peso** `dataCabinndex/WeightFlow`
- F (campos): Consulte; Selecionar data e hora; Selecione
- B: Modo de lista
**Análise de segmento de peso de estação** `dataCabinndex/WeightAnalyse`
- F (campos): Consulte; Selecionar data e hora
- B: Modo de lista
- Gráficos: 1
**Análise do volume de negócios do outlet (novo)** `dataCabinndex/NetworkBusinessVolumeNew`
- F: Unidade de Análise; Pedidos principais/filhos; Nome do cliente; Origem do Pedido; Tipo de produto
- B: Modo de lista; Estatísticas de volume de negócios
- Abas: Receber; Expedição; Recebimento; Saída para entrega; Entrega
**Clientes integrados sem pedidos** `dataCabinndex/UnsentCustomerStatistics`
- C: Nome da regional; Código da Regional; Nome da filial; Código da base; Nome do cliente; Código do cliente; Tier do cliente; Data do último envio
**Dashboard de Filiais** `biIndex/NetworkDisplayBoard`
- F: Regional; Base
- B: Layout Personalizado
- Abas: Dashboard
**Infos básicos de cliente** `dataCabinndex/CustomerBasicData`
- F: Nome da filial; Tier do cliente
- C: Nome de região; Código da Regional; Estado; Nome da filial; Código da base; Nome do cliente; Código do cliente; Tier do cliente; Data de contrato; Data de envio mais cedo
**Monitoramento de fluxo** `dataCabinndex/FlowDirectionMonitoring`
- F: Regional
**Relatório Operacional do Centro** `dataCabinndex/centerOperationReport`
- F: Parâmetro de tempo; Data; SC
- C: Data considerada; SC; Área de agência pertencente; Chegada da Linha Troncal; Chegada da Linha Secundária; Saída da Linha Troncal; Saída da Linha Secundária; Chegada; Remessa; Veículos Previstos para Chegada; Veículos que Chegaram; Veículos com Chegada Atrasada; Total não chegado; Veículos Descarregados; Veículos na Fila; Veículos Previstos para Saída; Veículos Não Despachados; Veículos com Saída Atrasada; Chegadas Previstas – Quantidade de Peças Avulsas; Chegadas Previstas – Quantidade de Sacos de Transbordo; Chegadas Previstas – A ser desembalado; Chegadas Previstas – Quantidade de Sacos a Serem Criados; Chegadas Efetivas – Quantidade de Peças Avulsas; Chegadas Efetivas – Quantidade de Sacos de Transbordo; Chegadas Efetivas – A ser desembalado; Chegadas Efetivas – Quantidade de Sacos a Serem Criados; Volumes Previstos que Ainda Não Chegaram; Entrada – Recebido, mas Não Despachado; Entrada – Despachado, mas Não Recebido; Saída – Recebido, mas Não Despachado; Saída – Despachado, mas Não Recebido
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de consolidação de pacotes para transferência** `dataCabinndex/TransitPackageRate`
- F: Data; Unidade de Análise; SC
- C: Data; Nome da regional; SC (Código do PDD); SC (Nome do PDD); Quantidade de pequenos pacotes reais construídos; Quantidade de pequenos itens a serem empacotados; Taxa de empacotamento; Quantidade de pequenos pacotes não consolidados
- Abas: Resumo; Detalhes
**Taxa de formação de sacos na saída** `dataCabinndex/TransitPackageRateOut`
- F: Data; Unidade de Análise; SC; Dimensão de Direção
- C: Data; Nome da regional; SC (Código do PDD); SC (Nome do PDD); Quantidade de pequenos pacotes reais construídos; Quantidade de pequenos itens a serem empacotados; Taxa de empacotamento; Quantidade de pequenos pacotes não consolidados; Dimensão de Direção
- Abas: Resumo; Detalhes
**Total de Pedidos JMS Integrados** `dataCabinndex/waybillReport`
- F (campos): Consulte; Selecionar data e hora
- B: Modo de lista; Ajuda
- Gráficos: 1
**Volume de clientes** `dataCabinndex/CustomerCargoVolume`
- F (campos): Consulte; Selecionar data e hora
- B: Modo de lista
- Gráficos: 1
### Clientes
**Agendamento de pedidos > Agendamento** `customerPlatformIndex/orderScheduling`
- F: Número Tipo; Tempo de início de digitação de encomenda; Tempo de término de digitação de encomenda; Região do remetente; Base de coleta; Origem do Pedido; Status; Pacote comercial; Operador; Número da NF; Código da loja
- C: Pedido; Data/Hora da Criação do Pedido; Número da Remessa; Origem do Pedido; Status; Informação de Clientes; Hora de despachar estação; Base de coleta; Tempo para despachar correio; Operador; Melhor hora de início de coletar pacote; Melhor hora de término de coletar pacote; Modalidade de envio; CEP do Remetente; Estado Remetente; Cidade de Origem; Região do remetente; Complemento; 3 Segmentos; Operação
- B: Área despachada; Motorista associado; Programação em lote
- B alteram: Devolver pedido; Associar PDD
- Abas: Agendamento
**Agendamento de pedidos > Coletor de Loja** `customerPlatformIndex/storeCourier`
- F: Origem do Pedido; Área de agência pertencente; PDD pertencente; Motorista associado; Nome do cliente
- C: Código da loja; Nome da loja; PDD pertencente; Área de agência pertencente; Motorista associado; Origem do Pedido; Nome do cliente; Código do cliente; Criado por; Horário de criação; Tipo de ligação; Regras de vinculação; Horário da modificação; Operador da modificação; Matrícula do operador da modificação; Operação
- B alteram: Adicionar
**Agendamento de pedidos > Configuração de agendamento especial** `customerPlatformIndex/orderSchedulingConfig`
- F: Origem do Pedido; Nome do cliente
- C: Origem do Pedido; Nome do cliente; Código do cliente; Estação de agendamento; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Limpar o cache
**Configuração do QR Code para realização de pedidos ** `customerPlatformIndex/qRCodeOrderConfig`
- F: Nome do Canal de Promoção; Código do Canal de Promoção; Classificação de canais; Estação do canal de promoção; Horário de criação
- C: Nome do Canal de Promoção; Código do Canal de Promoção; Classificação de canais; Estação do canal de promoção; Link do canal de promoção; ID do usuário; Observações; Criado por; Horário de criação; Operação
- B alteram: Adicionar
**Consulta de pedidos > Consulta abrangente de encomendas** `customerPlatformIndex/orderTracking`
- F: Número Tipo; Celular do remetente; Celular do Destinatário; Tempo de início de digitação de encomenda; Tempo de término de digitação de encomenda; Tempo de início da coleta; Tempo de término da coleta; Origem do Pedido; Status; Código do cliente; Ponto de despacho do pedido; Modalidade de envio; Número da NF; Transferência Correios; Id Seller/remetente
- C: Pedido; Status; Origem do Pedido; Modalidade de envio; Ponto de despacho do pedido; Operador; Informação de Clientes; Encomenda No.; Data/Hora da Criação do Pedido; Número da Remessa; Prazo de Vencimento; CEP do Remetente; Estado Remetente; Cidade de Origem; Região do remetente; Complemento; Remetente; Celular do remetente; 3 Segmentos; Operação
- B alteram: Consulta por importação
**Consulta de pedidos > Descrições NCM** `customerPlatformIndex/itemDetailsQuery`
- F: Tempo de início de digitação; Tempo de término de digitação; Classificação NCM
- C: Pedido; Número da Remessa; Embalagem; Conteúdo do pacote; Qtd; Peso; Código NCM; Descrição do NCM; Classificação NCM; Horário da confirmação do pedido
**Consulta de pedidos > Handover Tracking** `customerPlatformIndex/customePlatformTrajectory`
- F: Número Tipo; Nome/Número do Cliente; Origem do Pedido; Data/Hora Geração
- C: N° pedido do cliente; Pedido; Número da Remessa; Número de carta de porte de terceiros; Número de pacotes; Base de coleta; Base de entrega; Último nó logístico; Hora de bipe da chegada no SC; Nome do cliente; Código do cliente; Origem do Pedido; Código do Tracking; Descrição do Tracking; Data/Hora Geração
**Gestão de Correios** `customerPlatformIndex/temuReturn`
- F: Tempo de início de digitação de encomenda; Tempo de término de digitação de encomenda
- C: N° pedido do cliente; E-ticket Correios(postagem reversa); Rastreamento Correios; Número do contrato; Tipo de Serviço; Origem do Pedido; Tipo entrega; Data/Hora da Criação do Pedido; Hora de validade da remessa; Valor do item; Valor total do pacote; Operação
**Gestão de FM pedidos > Consulta de Agendamento** `customerPlatformIndex/firstOrderManage`
- F: Número Tipo; Tempo de início de digitação de encomenda; Tempo de término de digitação de encomenda; Origem do Pedido; Base de coleta; Código do cliente; Status; CEP do Remetente; Operador; Pedidos de ondas?; Tipo de agendamento; Nome empresa do remetente
- C: Pedido; Status; Origem do Pedido; Modalidade de envio; Base de coleta; Operador; Informação de Clientes; Encomenda No.; Data/Hora da Criação do Pedido; Número da Remessa; Prazo de Vencimento; CEP do Remetente; Estado Remetente; Cidade de Origem; Região do remetente; Complemento; Remetente; Celular remetente; 3 Segmentos; Operação
- B: Área despachada; Motorista associado
- B alteram: Cancelar pedido; Devolver pedido; Associar PDD
**Gestão de onda dos pedidos coletados** `crisbiIndex/WaveManagement`
- F (campos): Consulte
### Dispositivo inteligente
**Abrangência de coleta** `smartDeviceIndex/PickUpTwoCode`
- F: CEP; Nome da filial; O segundo código da coleção de pacotes; Nome de mecanismo final; Status de ativação; Regiões administrativas
- C: Código da base; Nome da filial; O segundo código da coleção de pacotes; Código de mecanismo final; Nome de mecanismo final; Estado; Cidade; CEP inicial; CEP final; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
- B alteram: Adicionar; Baixar modelo de importação
**Configuração de carregamento multi-rota para saída do porto** `smartDeviceIndex/departuresConfiguration`
- F: Nome ponto de Rede:; Nome da Próxima Estação
- C: Nome ponto de Rede:; Nome da Próxima Estação; Configuração da Base; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar; Importar
**Consulta de Informações da Esteira Cruzada > Capacidade de triagem central** `crisbiIndex/CenterSortingVolume`
- F: Nome da filial
- C: Data de digitalização; Nome da filial; Total de Triagem; Quantidade de Triagem Normal; Taxa de Triagem Normal; Quantidade de Triagem Anormal; Taxa de Triagem Anormal
- Abas: Resumo; Detalhes
**Consulta de Informações da Esteira Cruzada > Capacidade de triagem de equipamentos** `crisbiIndex/CenterEquipmentSortingVolume`
- F: Dimensões; Nome da filial; Código do Plano de Triagem; Dispositivo No.
- C: Data de digitalização; Nome da filial; Dispositivo No.; Total de Triagem; Quantidade de Triagem Normal; Taxa de Triagem Normal; Quantidade de Triagem Anormal; Taxa de Triagem Anormal; Volume de operação de pico
- Abas: Resumo; Detalhes
**Consulta de Informações da Esteira Cruzada > Classificando informações de resultados** `crisbiIndex/SortingResultsInfo`
- C: Nome da filial; Código do Plano de Triagem; número do equipamento; Peso; Número da saca; Código da Porta de Triagem; Número de ciclos; Tipo de Compartimento; Tempo de fornecimento de pacotes; Horário de chegada no compartimento; 3 Segmentos; Nome do empacotador; Número do pedido JMS
**Consulta de Informações da Esteira Cruzada > Estatísticas anormais** `crisbiIndex/CenterAnomalyStatistics`
- F: Dimensões; Nome da filial; Código do Plano de Triagem; Dispositivo No.
- C: Nome da filial; Código do plano de triagem; Modo de Operação; Dispositivo No.; Qtd de anomalias; Compartimento de Exceções Gerais; Pedidos Barrados; Pacotes Cancelados; Ciclo Máximo Excedido; Código de Três Segmentos Não Configurado; Tempo Excedido na Solicitação do Código de Três Segmentos; Múltiplos Códigos de Barras; Código de Barras Não Reconhecido; Sem CTe; Encomenda anormal; Medicamentos
- Abas: Resumo; Detalhes
**Consulta de Informações da Esteira Cruzada > Quantidade de alimentação da mesa de indução** `crisbiIndex/SupplyDeskVolumeSupply`
- F: Nome da filial; Código do Plano de Triagem; Código da Estação de Fornecimento
- C: Data de digitalização; Nome da filial; Dispositivo No.; Código do plano de triagem; Modo de Operação; Código da Estação de Fornecimento; Volume total de fornecimento; Pico
- Abas: Resumo; Detalhes
**Consulta de Informações DWS > Capacidade de triagem central** `crisbiIndex/DwsCenterSortingVolume`
- F: Nome SC
- C: Nome SC; Total de Triagem; Quantidade de Triagem Normal; Taxa de Triagem Normal; Quantidade de Triagem Anormal; Taxa de Triagem Anormal
- Abas: Resumo; Detalhes
**Consulta de Informações DWS > Capacidade de triagem de equipamentos** `crisbiIndex/DwsEquipmentSortingVolume`
- F: Dimensões; Nome da filial; Código do Plano de Triagem; Dispositivo No.
- C: Nome SC; Dispositivo No.; Código do plano de triagem; Modo de Operação; Total de Triagem; Quantidade de Triagem Normal; Taxa de Triagem Normal; Quantidade de Triagem Anormal; Taxa de Triagem Anormal
- Abas: Resumo; Detalhes
**Consulta de Informações DWS > Classificando informações de resultados** `crisbiIndex/DwsSortingResultsInfo`
- F: Número da Encomenda / Saca
- C: Nome SC; Código do plano de triagem; número do equipamento; Peso; Código da Porta de Triagem; Tipo de Compartimento; Tempo de fornecimento de pacotes; Horário de chegada no compartimento; Número da Encomenda / Saca
**Consulta de Informações DWS > Estatísticas anormais** `crisbiIndex/DwsAnomalyStatistics`
- F: Nome SC; Código do Plano de Triagem; Dispositivo No.
- C: Nome SC; Código do plano de triagem; Modo de Operação; Dispositivo No.; Qtd de anomalias; Compartimento de Exceções Gerais; Pedidos Barrados; Pacotes Cancelados; Código de Três Segmentos Não Configurado; Tempo Excedido na Solicitação do Código de Três Segmentos; Múltiplos Códigos de Barras; Código de Barras Não Reconhecido; Sem CTe; Encomenda anormal; Medicamentos
- Abas: Resumo; Detalhes
**Consultar tarefas de upload** `smartDeviceIndex/taskCenter`
- F: Nome de documento; Filial da operação; Status da tarefa; Horário de início; Horário de término
- C: Horário da operação; Módulo afiliado; Nome de documento; Filial da operação; Operador; Status da tarefa; Observações; Operação
**Dicionário de dados** `smartDeviceIndex/dataDic`
- F: Categoria de dados; Codificação de dados; Nome / valor dos dados; Ativar ou não; Está consertado
- C: Pai (grau superior); Categoria de dados; Codificação de dados; Nome / valor dos dados; Descrição; sequência; Ativar ou não; Está consertado; Criado por; Horário de criação; Atualizador; Data e hora da atualização; Operação
- B alteram: Adicionar
**Gerenciamento básico > Gerenciamento de SC** `smartDeviceIndex/centerWareHouseManagement`
- F: Nome do Armazém Central; SC de pertença; Área de agência pertencente; Estado; Atributo de armazém
- C: Código do armazém central; Nome do Armazém Central; SC de pertença; Área de agência pertencente; Endereço do galpão de coleta; Responsável; Celular No.; Estado; Operador; Horário da operação; Atributo de armazém
**Gerenciamento de Planos de Triagem > Manutenção da solução de triagem de correia cruzada** `smartDeviceIndex/CrossBandSortingMaintain`
- F: Nome da filial; Código do Plano de Triagem; Modo de Operação; Estado
- C: Nome da filial; Nome do Local de Triagem; Nome do Plano de Triagem; Código do Plano de Triagem; Modo de Triagem; Modo de Operação; número do equipamento; Estado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar Novo Plano
- Abas: Manutenção de Planos de Triagem da Esteira Cruzada Central; Manutenção de Portas de Triagem da Esteira Cruzada Central
**Gerenciamento de Planos de Triagem > Manutenção da solução de triagem DWS** `smartDeviceIndex/DWSBandSortingMaintain`
- F: Nome da filial; Código do Plano de Triagem; Modo de Operação; Estado
- C: Nome da filial; Nome do Local de Triagem; Nome do Plano de Triagem; Código do Plano de Triagem; Modo de Triagem; Modo de Operação; número do equipamento; Estado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar Novo Plano
- Abas: Manutenção da solução de triagem DWS; Manutenção das Portas de Triagem DWS
**Gestão de armazenamento > Detalhe de saída de armazém** `smartDeviceIndex/outPutDetail`
- F: Ponto de estoque; Tipo de ponto de estoque; Tipo de armazém; Categoria de Material; Tipo de material; Tipo de armazenamento; Tipo de bipagem; Base de escaneamento; Franqueado; Regional
- C: Tipo de entrada/saída de estoque; Ponto de estoque; Tipo de ponto de estoque; Franqueado; Área de agência pertencente; Nome do armazém; Tipo de armazém; RFID; Categoria de Material; Tipo de material; Número da saca; Unidade de destino; Base de escaneamento; Tipo de bipagem; Pessoa que bipou; Tempo de digitalização
**Gestão de armazenamento > Detalhes do inventário** `smartDeviceIndex/inventoryDetail`
- F: Estado; Ponto de estoque; Tipo de ponto de estoque; Categoria de Material; Tipo de material; Tipo de armazém; Base de escaneamento; Saída de destino; Franqueado; Regional; Entrada/Saída do porto; Tipo de bipagem
- C: RFID; Estado; Ponto de estoque; Tipo de ponto de estoque; Franqueado; Área de agência pertencente; Tipo de armazém; Categoria de Material; Tipo de material; Base de escaneamento; Tipo de bipagem; Número da saca; Entrada/Saída do porto; Unidade de destino; Horário da última operação
**Gestão de armazenamento > Estatísticas de inventário** `smartDeviceIndex/stockStatistics`
- C: Material de ciclo; Tipo de material; Volume de adesão à rede; Total de utilizações; Número médio de utilizações; 0 vezes; 1-5 vezes; 6-10 vezes; 11-15 vezes; 16-20 vezes; 21-25 vezes; 26-30 vezes; 31-35 vezes; 36-40 vezes; 41-45 vezes; 46-50 vezes; 51-55 vezes; 56-60 vezes; 61-65 vezes; 66-70 vezes; 71-75 vezes; 76-80 vezes; 81-85 vezes; 86-90 vezes; 91-95 vezes; 96-100 vezes; mais de 100 vezes; Qtd; Porcentagem
**Gestão de armazenamento > Gerenciamento de transferência** `smartDeviceIndex/transferManage`
- F: Tarafa No.; Status de transferência; Tipo de transferência; Tipo de material; Retirar do armazém; Entrada no armazém; Tipo de horário; Horário de início; Horário de término
- C: Tarafa No.; Tipo de material; Status de transferência; Tipo de transferência; Entrada no armazém; Qtd de entrada; Retirar do armazém; Quantidade de saída; Quantidade solicitada; Quantidade verificada; Número da tarefa do veículo; Observações; Criado por; Horário de criação; Modificado por; Horário da modificação; Responsável pela aprovação; Tempo de aprovação; Operação
- B: Solicitação
- Abas: Resumo; Detalhes
**Gestão de armazenamento > inventário do armazém SC** `smartDeviceIndex/centerWareStock`
- F: Nome do Armazém Central; Área de agência pertencente
- C: Código do armazém central; Nome do Armazém Central; SC de pertença; Área de agência pertencente; Estoque total; Estoque atual; Saca Ecológica de documentos; Chegando em breve; Aguardando transferência para estoque; Em transferência; A ser emitido; Para realocação; Saída para reparo; Ponto de reparo a ser armazenado; Perdido; Descartado
- Abas: Saco de trânsito reciclável
**Gestão de armazenamento > Inventório PDD** `smartDeviceIndex/networkStock`
- F: Tipo de estação; Nome da filial; Franqueado; Área de agência pertencente
- C: Nome da filial; Franqueado; Área de agência pertencente; Estoque total; Estoque atual; A ser entrada em armazém; Em trânsito; Em reparação; Atraso na chegada; Atraso na saída do porto; Descartado; Perdido
- Abas: Saco de trânsito reciclável
**Gestão de materiais > Aquisição de materiais** `smartDeviceIndex/materialManagement`
- F: Lote No.; Estado; fornecedor; Categoria de Material; Criado por
- C: Lote No.; Estado; Categoria de Material; País; Ano de fabricação; Mês de produção; fornecedor; Código de fornecedor; Número inicial; Número final; Quantidade de compra; Qtd de emissão; Qtd de entrada; Observações; Criado por; Horário de criação; Responsável pela aprovação; Tempo de aprovação; Atualizador; Data e hora da atualização; Operação
- B alteram: Adicionar
- Abas: Compra de materiais ecológicos; Detalhes dos materiais ecológicos
**Gestão de materiais > Consulta de materiais** `smartDeviceIndex/usageRecord`
- F: Número RFID; Estado de uso; Tipos de materiais ecológicos; PDD de ativos pertencente
- C: Número RFID; Tipos de materiais ecológicos; Número de utilizações; Tipo de verificação mais recente; Última hora de verificação; Último scanner; Última varredura do PDD; PDD de ativos pertencente
**Gestão de materiais > Consulta de rastreamento** `smartDeviceIndex/bagTack`
- F: Data/hora do rastreamento
**Gestão de materiais > Pedido de emissão** `smartDeviceIndex/grantApply`
- F: Tarafa No.; Estado; Tipo de material; Base de solicitação; Armazém de emissão; Tipo de horário; Horário de início; Horário de término
- C: Tarafa No.; Estado; Base de solicitação; Área de agência pertencente; Tipo de material; Quantidade solicitada; Quantidade verificada; Emitiu; Armazém de emissão; Pedido de observação; Requerente; Tempo de solicitação; Emitente; Tempo de emissão; Operação
- B: Pedido de emissão
- Abas: Gestão de Aplicações; Detalhes de emissão
**Manutenção de Informações Básicas > Manutenção de informações DWS** `smartDeviceIndex/DWSInfoMaintain`
- F: Nome da filial; Nome de equipamento; número do equipamento; fornecedor
- C: Nome da filial; Nome de equipamento; número do equipamento; fornecedor; Número da Plataforma; Quantidade de Câmeras; Horário de Integração; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar
**Manutenção de Informações Básicas > Manutenção de informações entre bandas** `smartDeviceIndex/crossBandInfoMaintain`
- F: Nome da filial; Nome de equipamento; número do equipamento; fornecedor
- C: Nome da filial; Nome de equipamento; número do equipamento; fornecedor; Número de Camadas do Equipamento; Número de Áreas de Fornecimento; Número de Mesas de Alimentação de Pacotes; Número de Compartimentos; Número de Carrinhos; Horário de Integração; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar
**Manutenção do 2º segmento do código de coleta (novo)** `smartDeviceIndex/pickUpTwoCodeNew`
- F: CEP; Nome da filial; O segundo código da coleção de pacotes; Nome de mecanismo final; Status de ativação; Regiões administrativas
- C: Código da base; Nome da filial; O segundo código da coleção de pacotes; Código de mecanismo final; Nome de mecanismo final; Estado; Cidade; CEP inicial; CEP final; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
- B alteram: Adicionar; Ativar em lote; Desativar em lote
**Monitoramento de consultas > Estatísticas de Código de Postal ** `crisbiIndex/ThirdSegmentCodeCount`
- F: Horário de início; Horário de término; Nome da filial; CEP
- C: Código da base; Nome da filial; CEP Origem; CEP final; Número Total de Códigos Postais; Número de Códigos Postais Ativados; Número de Códigos Postais Desativados; Número de Códigos Postais Não Mantidos; Taxa de Manutenção
- Abas: Resumo; Detalhes Mantidos; Detalhes Não Mantidos
**Monitoramento de consultas > Estatísticas de Segmento de Código Postal** `crisbiIndex/ThirdSegmentCodePartCount`
- F: Horário de início; Horário de término; Nome da filial; CEP; Estado vinculado; Status de ativação
- C: Código da base; Nome da filial; CEP Origem; CEP final; Estado de Vinculação do Terceiro Segmento do Código Postal; Status de ativação
- Abas: Resumo
**Monitoramento de consultas > Monit.o de análise de código de três segmentos** `smartDeviceIndex/threecodeAnalysisMonitor`
- F: Unidade de Análise; Regional; Data Entrega Realizada
- C: Data Entrega Realizada; Nome da regional; Código da Regional; Quantiade total; SHEIN; Shopee; TEMU; Cainiao; Outros; Total de pedidos assinados; Votos de análise de código único; Resolução de código único; Análise de código único do número exato de votos; Precisão da análise de código de um segmento; Precisão de código único; Precisão da análise de código de primeiro segmento (Inclui previsão em tempo real); Taxa de precisão do código do primeiro segmento (Inclui previsão em tempo real); Número total de recibos; Taxa de acerto do código de primeiro trecho (incluindo previsão em tempo real)
- B: Exportação de exceção; Ajuda
- Abas: Código de primeiro segmento; Código de dois segmentos; 3 Segmentos; Modo de gráfico
**Monitoramento de consultas > Monitoramento de recebimento de código de três segmentos** `crisbiIndex/ThreeCodeSignMonitor`
- F: Data; Base
- C: Data; Nome da regional; Código da Regional; Nome da filial; Código da base; Total de Códigos de Terceiro Segmento; Quantidade de códigos por pessoa por segmento; Número de Códigos Corretos; Número de Códigos Incorretos; Taxa de Códigos Corretos
- Abas: Por PDD; Dimensão de código de segmento; dimensão do motorista; Detalhes de entrega
**Primeiro Segmento** `smartDeviceIndex/oneSegmentCode`
- F: Nome do destino do lote; Número de ensacamento; Nome de mecanismo final; Status de ativação; Regiões administrativas; Pacote direcionado
- C: Nome do destino do lote; Número de ensacamento; Tipo de ensacamento; Natureza de ensacamento; Código de mecanismo final; Nome de mecanismo final; Código SC Destino; Nome SC Destino; Estado; Cidade; Estado de Origem; Cidade de origem; Pacote direcionado; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
**Relatório de estatística > Estatística de Criação Recorrente de Eco Bag** `crisbiIndex/CirculationBagReport`
- F: Unidade de Análise; Tipo de Consolidação; Hora de Início; Horário de término; Tipo de entrada e saída; Tipo de ensacamento; Origem da Criação
- C: Data; Nome da regional; Código da base; Nome da filial; Tipo de entrada e saída; Tipo de ensacamento; Origem da Criação; Total de pacotes construídos; Número de Saca Ecológica; Número de sacas não ecológicas; Taxa de uso de Saca Ecológica; Número total de conteúdo do pacote; Total de pacotes dentro do Saca Ecológica; Percentual de volume de Saca Ecológica
- Abas: Resumo; Detalhes
**Relatório de estatística > Relatório de Eficiência** `crisbiIndex/efficiencyReport`
- F: Regional; Nome SC; Unidade de Análise; Tempo de digitalização; Tipo de equipamento
- C: Tempo de digitalização; Nome da regional; Código da Regional; Nome SC; Código SC; Tipo de equipamento; Total de Triagem; Tempo Efetivo de Operação (h); Eficiência Média de Operação (itens/h); Pico
- B: Ajuda
- Abas: Dimensão central; Dimensão do Equipamento; Dimensão da Estação de Fornecimento
**Relatório de estatística > Retidos Fora do Prazo** `smartDeviceIndex/retentionOvertime`
- F: Regional; Franqueado; Base responsável; Tipo de estação; Categoria de Material
- C: Regional; Franqueado; Código da base; Nome da filial; Tipo de estação; 5<=retido<=7; Total de retido; 8<=retido<=14; 15<=retido<=21; 22<=retido<=30; Retenção >=31 (quantidade perdida no dia)
- Abas: Resumo; Detalhes
**Terceiro Segmento** `smartDeviceIndex/unitArea`
- F: CEP; Código de área de unidade; Nome de área de unidade; PDD pertencente; Tipo de área de unidade; Status de ativação
- C: Nome de área de unidade; Código de área de unidade; Correio de área de unidade; Estado; Cidade; Número da sua estação; PDD pertencente; Tipo de área de unidade; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
- B alteram: Importar; Adicionar; Excluir em lote; Baixar modelo de importação
**Terceiro Segmento Faixa de CEP** `smartDeviceIndex/unitAreaZipcode`
- F: CEP; Código de área de unidade; Nome de área de unidade; PDD pertencente; Tipo de área de unidade; Status de ativação
- C: Nome de área de unidade; Código de área de unidade; Correio de área de unidade; Estado; Cidade; Número da sua estação; PDD pertencente; Tipo de área de unidade; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
- B: Resumo de exportação
- B alteram: Importar; Adicionar; Excluir em lote; Baixar modelo de importação
### Financeiro
**Fórmulas de arrendondamento** `financialManagementIndex/carryRoundFlag`
- F (campos): Consulte
- C: Código; Nome; Titular chinês; Nome em inglês; Descrição
**Gestão CTe** `financialManagementIndex/FinCte`
- F: Componente de consulta de número de rastreamento; Consulta de CTe; Tipo de operação; Filial da operação; Status de Envio; EXPEDIDOR; Controlo de seleção de tempo; Nome de cliente/Código; Origem do Pedido; E-mail envio CTe; CNPJ do Emissor; Prazo de Vencimento; CFOP; CST; tipo do serviço; Tomador do Serviços; Remetente; UF Emissor; Estado de Destino; Se deve enviar para SmartOnline
- C: CTe ID; Número de pedido JMS; Tipo de operação; Filial da operação; Nome do cliente; Código do cliente; Origem do Pedido; Modelo; Série; Número; TIPO DO SERVIÇO; TIPO DO CTE; INÍCIO DA PRESTAÇÃO; TÉRMINO DA PRESTAÇÃO; Remetente; Destinatário; Emitente; PAGADOR; Tomador; Expedidor; Recebedor; Informações Tributárias; Valores de Serviço; Informação de Clientes; Chave de Acesso; Chave da Fatura (NFe/DC/DIR); dceId; Encomenda No.; Número de rastreamento do cliente; Número da NF; Série da Fatura (NFe/DC/DIR); Indicador Tomador; PEDAGIO; RNTRC; Data/Hora Geração; Data de Rejeição; Data Emissão_dhEmi; CFOP; CNPJ do Emissor; region; Status de Envio; E-mail envio CTe; Status de envio SmartOnline; Descrição do status de envio SmartOnline; Observações; Prazo de Vencimento; Operador de liquidação offline; Comentários do operador do CTe; REMETENTE; ENDEREÇO; MUNICÍPIO; CNPJ/CPF; UF; PAÍS; CEP; IE; FONE; DESTINATÁRIO; CNPJ; NOME; NOME FANTASIA; LOGRADOURO; NÚMERO; COMPLEMENTO; BAIRRO; CÓD. MUNICÍPIO; TIPO TOMADOR; CPF; CÓD. PAÍS; EXPEDIDOR; RECEBEDOR; CLASSIFICAÇÃO TRIBUTÁRIA DO SERVIÇO; BASE DE CÁLCULO; KG; M3; ALÍQUOTA DO ICMS; VALOR DO ICMS; % RED. B.; VALOR DA NOTA FISCAL; Frete Peso; Ad Valorem; Gris; ICMS; CBS; IBS; VALOR TOTAL DA PRESTAÇÃO DO SERVIÇO; VALOR A RECEBER; TP. DOC.; CNPJ/CPF EMITENTE; SÉRIE/N. DOCUMENTO; CHAVE DE ACESSO; Operação
- B: Exportar em lote; Exportação XML Lote; Exportação PDF Lote; baixar xml; Baixar PDF
- B alteram: Imprimir; Imprimir páginas totais
**Gestão de adiantamento de receitas/despesas** `financialManagementIndex/advancePayment`
- F (campos): Consulte
**Gestão de DCE** `financialManagementIndex/dctManage`
- F: Consulta de número Dce; Status de Envio; Código/Nome do cliente; Origem do Pedido; Seleção de controle de tempo; Filial da operação; Tipo de emissão; Tipo de emissor
**Gestão MDFe** `financialManagementIndex/FinMdfe`
- F: Número da tarefa; Filial da operação; UF Carregamento; UF Descarregamento; Placa do veículo; Motorista; Chave MDFe; Status de Envio
- C: CIOT; MDFe ID; Número da tarefa; Filial da operação; Filial de emissão do MDFe; CNPJ; IE; Tipo; Série; Número; CNPJForn; CNPJPg; vValePed; tpValePed; UF Carregamento; UF Descarregamento; Quantidade de CTE; Quantidade de NF; Peso total(Kg); Placa do veículo; Motorista; CPF; Chave MDFe; Data/Hora Geração; Tempo de digitalização; Data/Hora Envio TOTVS; Horário de Encerramento MDFe; Estado; Descrição de estado; Observações; Operação
- B: Fechar; baixar xml
- B alteram: Imprimir páginas totais; Enviar
**Relatório Faturamento** `financialManagementIndex/customerStatementReport`
- F: Número de pedido JMS; Chave CTe; Nome do Tomador de Serviços; CNPJ Tomador; No. CTe; Encomenda No.; Tipo de operação; Código do cliente; Controles de filtro de tempo; Status do envio da data de assinatura
**Relatório Pré-Fatura Shein** `financialManagementIndex/sheinCustomerStatementReport`
- F: Número do pedido JMS; CTe ID; Número do CTe; Encomenda No.; Tipo de operação; Nome do Tomador de Serviços; CNPJ Tomador; Nome do cliente
- C: Encomenda No.; Número de pedido cliente de pedido mestre; Número do pedido JMS; Número do CTe; Nome do cliente; Código do cliente; Nome do Tomador de Serviços; CNPJ Tomador; Data Coleta; Horário Criação do pedido; Quantidade de volumes; CEP do Remetente; Cidade de Origem; Estado de Destino; Município de Destino; CEP do destino; Área de Risco; GEOCOM; Valor da NFe; Peso Real Cliente; Peso volumétrico; Peso real; Peso calculado/faturável; Comprimento total de pacote; Largura total de pacote; Altura total de pacote; Frete Peso; Alíquota Seguro(%); Valor Advalorem; Alíquota Risco(%); Valor GRIS; Valor ICMS; Alíquota ICMS(%); Vlr Total Sem Imposto; Tarifa Aplicada; Valor Total com ISS; Pagamentos Totais; CTe ID; Tipo de operação; Horário da entrega
**Tipos de pagamento adiantado** `financialManagementIndex/advancePaymentCostType`
- F: Nome; Tipo de transação; Pode ser editado?; Tipo; Tipo de despesa do nível pai; Classificação de regra; Marca de iniciação; Pode ser configurado como uma taxa fixa
- C: Código; Nome; Titular chinês; Nome em inglês; Tipo de despesa do nível pai; Tipo de transação; Pode ser editado?; Tipo; Classificação de regra; Marca de iniciação; Horário de criação; Pode ser configurado como uma taxa fixa; Operação
- B alteram: Adicionar
### Gestão da comunidade
**Documentação da base de conhecimento** `communityManagementIndex/knowledgeFile`
- F (campos): Consulte; Digite conteúdo
**Minha coleta** `communityManagementIndex/myFavorite`
- F (campos): Consulte; Digite conteúdo; Selecione
### Gestão de Bases
**Análise de motoristas ativos** `networkManagementIndex/driverJobAnalysis`
- F: Mês; Regional; Nome da filial; Nome do correio
- C: Mês; Nome do motorista; Número de funcionário; Atributo do funcionário; PDD pertencente; Número da sua estação; Área de agência pertencente; Código da área de agência afiliada; Data de admissão do funcionário; Menos de seis meses; Mais de seis meses e menos de um ano; Mais de um ano
**Central ID de Viagens** `networkManagementIndex/taskCenter`
- F: Nome da tarefa; Enviado por; Filial da operação; Tipo de tarefa; Estado; Tempo de início da submissão; Tempo de término da submissão
- C: Nome do módulo; Tipo de tarefa; Nome da tarefa; Descrição da tarefa; Progresso; Estado; Descrição de estado; Prazo da tarefa; Horário do envio; Enviado por; Filial da operação; Baixar
**Configuração de Peso Isento de Cálculo do Volume** `networkManagementIndex/nwmLightThrowingConfiguration`
- F: Base; Nome do cliente
- C: Estação de uso; Nome do cliente; Peso da bolha isenta (kg); Razão de Diferença (Peso do Pedido versus Peso para Cálculo Interno); Valor máximo para taxa de risco/seguro; PDD Criado; Atualizador; Data e hora da atualização; Operação
- B alteram: Adicionar
**Confirmação de ajustes de pgto** `networkManagementIndex/payConfirm`
- F: Número da Remessa; Centro financeiro de recebimento; Estação de recebimento; Centro financeiro de registro; Estação de registro; Confirmar status; Responsável pela confirmação
- C: Centro financeiro de recebimento; Estação de recebimento; Tipo de ajuste; Tipo de registro; Valor antes de ajuste; Valor após ajuste; data de registro; Notas de registro; Centro financeiro de registro; Estação de registro; Confirmar status; Descrição de confirmação; Responsável pela confirmação; Data e hora da confirmação; Confirmar estação; Número da Remessa; Operação
- Gráficos: 1
**Gerar Pedidos** `networkManagementIndex/addWaybillSite`
- F: Número de pedido JMS; Operador; Tipo de produto; Modo de entrega; Hora de envio; Tipo de Operação; Nome do remetente; Número de celular; Número de tel fixo; CEP; O email; Estado Remetente; Cidade de Origem; Bairro remetente; Logradouro; Número; Complemento; Base remetente; Nome do destinatário; UF Destino; Cidade Destino; Bairro destinatário; Peso cubado(kg); Valor declarado; Qtd de material de embalagem; Especificação de material de embalagem; Preço único de material de embalagem; Taxa de material de embalagem; Frete peso; ADV; GRIS; Taxa de ICMS; ISS; Observações
- C: Tipo de produto; Conteúdo do pacote; Peso cobrável; Peso total (KG); Valor do item; Comprimento (CM); Largura (CM); Altura (CM); Volume total; Cubagem; Quantidade dos itens; Valor declarado; Operação; Número da Remessa; Estado de pagamento; Frete total; Operador; Modo de entrega; Tempo de encomenda; Tipo de Operação; Nome do remetente; CPF/CNPJ do remetente; Celular do remetente; Número do telefone fixo do remetente; CEP do Remetente; Estado Remetente; Cidade de Origem; Bairro remetente; Complemento; Número da rua do remetente; IE do remetente; Nome do destinatário; CPF/CNPJ do destinatário; Celular do Destinatário; Número do telefone fixo do destinatário; CEP Destino; UF Destino; Cidade Destino; Bairro destinatário; Número da rua do destinatário; IE do destinatário; Peso total faturável; Valor total; Número da NF; Série NF; Valor da Fatura (NFe/DC/DIR); CFOP; Chave da Fatura (NFe/DC/DIR); Data Emissão da Fatura (NFe/DC/DIR); GRIS; ADV; Taxa de ICMS; Taxa de material de embalagem; Remetente; Destinatário; Estado de impressão; Número de impressões
- B: Upload
- B alteram: Adicionar; Pagar novamente; Novo Pedido JMS; Imprimir
**Gestão de funcionários da base** `basicInformationIndex/siteStaffSite`
- F: Nome da filial; Número de funcionário; Tipo de funcionário; Objeto da aquisição da folha; Status de ativação
- C: Número de funcionário; Nome; PDD pertencente; Tipo de funcionário; Horário de criação; Objeto da aquisição da folha; Status de ativação; Operação
**Gestão de infos cliente > Informação de Clientes** `customerPlatformIndex/customerInfoSite`
- F: PDD pertencente; Cliente liquidado; Vendedor de Marketing; Informação de Clientes; Telefone de contato; Afiliação do cliente; Tipo do cliente; Tier do cliente; Plataformas; Ativar ou não; Modelo de cotação do cliente; Peso cobrável; Prazo de Vencimento; Horário de criação; Tipo de negócio; CNPJ/CPF
**Gestão de pedido JMS de entrega** `networkManagementIndex/dispatchWaybill`
- F: Centro financeiro de entrega; Franqueado; Base de entrega; Entregador; Prazo de Vencimento; Marca de assinatura; TEL do destinatário; Marca de transferência e devolução; Pedido unificado?; CNPJ; GEOCOM; Origem do Pedido
- C: Centro financeiro de entrega; Franqueado; Base de entrega; Responsável pela entrega; Categoria do entregador; Valor da conta; Tipos de Custo; Pagamento CC; Tempo de entrega; Marca de assinatura; PDD de Entrega; Horário da entrega; Peso cobrável; Origem de peso; Prazo de Vencimento; Horário de criação; Marca de revisão; Origem; Número de pedido JMS
- B: Recálculo em lote
- B alteram: Recalcular; Atualização em lote; Modificar selecionado; Consultas por importação
**Gestão de pedido JMS de remessa** `networkManagementIndex/sendWaybillSite`
- F: Centro financeiro de remessa; Base remetente; Base de entrega; Código do cliente; Destino; Prazo de Vencimento; Afiliação do cliente; Correio de coleta; Modo de entrega; Status de Cancelamento; Marca de revisão; Marca de assinatura; Tipo de agrupamento; Frete peso; Se seguro de preço; Descrição de frete; Marca de transferência e devolução; Origem de carga de porte; Peso Faturado; Origem do Pedido; Comerciante ID; Tipo de produto; Estação de coleta; 父客户编码
- C: Nome do cliente; Hora de envio; Centro financeiro de remessa; Base remetente; Origem; Base de entrega; Quantidade de volumes; Prazo de Vencimento; Frete total; Frete peso; Valor Mercadoria; Outras taxas a receber; Taxa de artesanato; Frete a pagar no destino; Cidade Destino; Cidade de Origem; Número de pedido JMS; Operação
- B alteram: Imprimir; Recalcular; Atualização em lote; Modificar selecionado; Consultas por importação
**Gestão de pedido JMS First Mile** `networkManagementIndex/nwmFmWaybillSite`
- F: Tempo de digitação; Base remetente
- C: Encomenda No.; Código da Base Remetente; Nome da Base Remetente; Código do centro financeiro de remessa; Nome do centro financeiro de remessa; Tempo de digitação; Código do cliente; Nome do cliente; Nome fantasia; Código do tipo de envio; Métodos de remessa; Código de método de entrega; ID da região de faturamento; Nome do tipo de entrega; Nome de área de liquidação; Peso na coleta do pacote; Peso de entrada do pacote no armazém; Peso Real Cliente; Peso Faturado; Valor; Frete total; Código de tipo de item; Nome de tipo de item; Valor Mercadoria; ADV; GRIS; Valor ICMS; Valor ISS; ID do estado de origem; CEP do Remetente; ID do estado de destino; Nome de província de destino; CEP Destino; Hora de envio; Código da base de coleta; Nome da base de coleta; Código do operador; Nome do operador; Código da base de entrega; Nome da base de entrega; Horário da entrega; Marca de assinatura; Horário do bipe de coleta; Horário do bipe de expedição; Horário bipagem de recebimento; Horário do bipe de entrega; Número da saca; 12 horas sem atualização (não entregue); 18 horas sem atualização (não entregue); Número de pedido JMS
- B alteram: Recalcular
**monitoramento de encomendas sem código** `networkManagementIndex/nwmFmNoWaybillReport`
- F: Número da Remessa; Tempo de geração de dados; Base remetente; Estado de geração de carta de porte
- C: Código do cliente; Nome do cliente; Código da Base Remetente; Nome da Base Remetente; Código do centro financeiro de remessa; Nome do centro financeiro de remessa; Estado de geração de carta de porte; Tempo de geração de carta de porte; Sem data de criação da remessa; Número de pedido JMS
- B alteram: Gerar pedido JMS
**Recebimento de Pedidos do Website** `networkManagementIndex/nwmAddWaybillByQrcode`
- F (campos): Consulte; nsira o número do pedido ou o número da remessa
- C: Número da Remessa; Nome do remetente; Nome do destinatário; Forma de pagamento; Estado de pagamento; Conteúdo do pacote; Peso Real Cliente; Comprimento; Largura; Alto; Peso Cubado; Peso Faturado; Material de embalagem; Qtd de material de embalagem; Taxa de material de embalagem; GRIS; ADV; Taxa de ICMS; ISS; Frete peso; Desconto; Frete total; Operação; Remetente; Destinatário
- B: Limpar lista
- B alteram: Imprimir
**Registro de ajustes de pgto** `networkManagementIndex/payRegistration`
- F: Número da Remessa; Tempo de início de registro; Tempo de término de registro; Estação de registro; Centro financeiro de registro; Confirmar status
- C: Estação de registro; Centro financeiro de registro; Tipo de ajuste; Tipo de registro; Valor antes de ajuste; Valor após ajuste; Notas de ajuste; Registrante; data de registro; Centro financeiro de recebimento; Estação de recebimento; Confirmar status; Descrição de confirmação; Número da Remessa; Operação
- B alteram: Registro
**Relatório de pacotes sem número de pedido JMS** `networkManagementIndex/noWaybillReport`
- F: Número da Remessa; Nome do cliente contratado; Centro financeiro de coleta; Franqueado que vai retirar; Base de coleta; Tempo de início da geração de dados; Tempo de término da geração de dados; Estado de geração de carta de porte; PDD para retirar está vazia
- C: Código de centro financeiro de coleta; Centro financeiro de coleta; Código do franqueado; Nome do franqueado; Código de estação de coleta; Base de coleta; Estado; Origem do Pedido; Data/Hora da Criação do Pedido; Peso Real Cliente; Nome do cliente; Código do cliente; Prazo de Vencimento; Tipo de produto; Tempo de geração de dados; Tempo de geração de carta de porte; Operador; Número da Remessa
**Status pagamento C2C** `networkManagementIndex/nwmAbnormalDataApplicationForm`
- F: Número de pedido JMS; Estado de pagamento
- C: Número de pedido JMS; TxId Itau; Estado de pagamento; Frete total; Operador; Tipo de produto; Modo de entrega; Tempo de encomenda; Tipo de Operação; Nome do remetente; CPF/CNPJ do remetente; Celular do remetente; Número do telefone fixo do remetente; CEP do Remetente; Estado Remetente; Cidade de Origem; Bairro remetente; Complemento; Número da rua do remetente; IE do remetente; Nome do destinatário; CPF/CNPJ do destinatário; Celular do Destinatário; Número do telefone fixo do destinatário; CEP Destino; UF Destino; Cidade Destino; Bairro destinatário; Número da rua do destinatário; IE do destinatário; Peso total faturável; Valor total; Número da NF; Série NF; Valor da Fatura (NFe/DC/DIR); CFOP; Chave da Fatura (NFe/DC/DIR); Data Emissão da Fatura (NFe/DC/DIR); GRIS; ADV; Taxa de ICMS; Taxa de material de embalagem; Observações; Horário da modificação; Modificado por
### Indicadores de Negócios
**Alerta de Atraso SLA** `businessIndicatorIndex/PlatformMonitoring`
- F: Parâmetro de tempo; Unidade de análise; SC; Origem do Pedido; Nome do cliente; Tipo de produto
- C: Data; Regional; Código da Regional; SC de pertença; Código do SC de origem; Despacho positivo; Entrega Reversa; Total fora do SLA; Quantidade total prevista de assinatura; Taxa de atraso; Quantidade prevista de assinaturas; Quantidade final sem assinatura em atraso; Quantidade vencendo em 0 dias; 1 dia restante serão tíquetes de tempo limite; 2 dias restantes para os tíquetes de tempo limite; 3 dias restantes para os tíquetes de tempo limite; Bilhetes com 4 dias restantes; Quantidade vencendo em 5 dias; Quantidade vencendo em 6 dias; Quantidade vencendo em 7 dias; Quantidade vencendo em 8 dias; Quantidade vencendo em 9 dias; Quantidade vencendo em 10 dias
- B: Ajuda
- Abas: Alerta de Atraso SLA; Detalhes
**Alerta de Capotamento (Novo)** `businessIndicatorIndex/WarehouseOverflowWarning`
- F (campos): Consulte
**Anomalias no tracking (entregas)** `businessIndicatorIndex/TrajectoryAnomaly`
- F (campos): Consulte
**Backlog SC 24H** `businessIndicatorIndex/RetentionMonitoring`
- F: SC
- C: Data; Regional; Nome SC; Código SC; Qtd em backlog (Pcts problemáticos); Qtd em backlog (SC->HUB); Qtd em backlog (SC->SC); Qtd em backlog (erros operacionais); Qtd processada total; Qtd backlog total; Taxa de backlog
- B: Ajuda
- Abas: Resumo; Detalhes
**Consulta de responsabilização de ponta a ponta** `businessIndicatorIndex/WholeLinkLaibel`
- F (campos): Consulte; Até 1000 consultas separadas por vírgulas, espaços ou enter.
- B: Cópia em lote
**Dados básicos > Configuração de Prazos** `businessIndicatorIndex/PlatformAging`
- F (campos): Consulte
**Determinação de responsabilidade de ponta a ponta** `businessIndicatorIndex/WholeLinkLaibelTable`
- F: Tipo de produto; Origem do Pedido; Tipo; Sorting Center; devolução ou não
- C: Data planejada; Código da parte responsável; Responsável; Tipo de produto; Origem do Pedido; Entrega; Transferência de saída; Transporte; Transferência de entrada; Assinatura; Rastreamento interrompido; Qtd a transferir; Entrega atrasada; Taxa de transferência no prazo Coleta->SC Origem; Quantidade prevista de envios de saída; Transferência de saída em atraso; Taxa de expedição no prazo SC->SC; Total de envios em transporte; Atraso no transporte; Taxa de pontualidade da Linha Troncal; Total de envios previstos para entrada; Transferência de entrada em atraso; Taxa de expedição no prazo SC-> HUB; Quantidade prevista de assinaturas; Assinatura tardia; Taxa de assinatura
- Abas: Resumo por responsável; Detalhes
**Entrega realizada** `businessIndicatorIndex/ActualSign`
- F (campos): Consulte
**Estatística de itens retidos na base (dias corridos)** `businessIndicatorIndex/RetentionpartsNatural`
- F: Data prevista de entrega; Origem do Pedido; Base de entrega; Tipo de produto; Está concluído; Excluir tipo de item problemático de nível 1; Excluir tipo de item problemático de nível 2
- C: Data prevista de entrega; Nome da base de entrega; Código da base de entrega; Nome da regional; Código da Regional; Retidos até 1 dia; Qtd a entregar até 1 dia; Taxa de retenção até 1 dia; Base Capotada?; Retidos até 2 dias; Qtd a entregar até 2 dias; Taxa de retenção até 2 dias; Retidos até 3 dias; Qtd a entregar até 3 dias; Taxa de retenção até 3 dias; Retidos até 5 dias; Qtd a entregar até 5 dias; Taxa de retenção até 5 dias; Retidos até 7 dias; Qtd a entregar até 7 dias; Taxa de retenção até 7 dias; Retidos até 10 dias; Qtd a entregar até 10 dias; Taxa de retenção até 10 dias; Retidos há mais de 10 dias; Qtd a entregar há mais de 10 dias; Taxa de retenção há mais de 10 dias; Retidos até 15 dias; Qtd a entregar até 15 dias; Taxa de retenção até 15 dias; Retido acima de 15 dias; Qtd a entregar acima de 15 dias; Taxa de retenção acima de 15 dias
- B: Ajuda
- Abas: Pacotes retidos nas bases LM
**Índice de centros > Configuração básica** `businessIndicatorIndex/CenterIndexConfig`
- F (campos): Consulte
**Índice de centros > Tabela de classificação do centro** `businessIndicatorIndex/CenterIndexRank`
- F: Regional
- C: Regional; SC; Grupo; Taxa de expedição no prazo SC-> HUB; Taxa de Pontualidade na Saída; Tempo Operacional (Entrada SC - Saída SC Origem); Tempo Operacional (Entrada SC - Saída SC Final); Taxa Combinada de Falhas no Registro do SC; Taxa de triagem errada; Taxa de envio errado; Taxa de Avaria; Taxa de Extravio; Combinado; Valor da Taxa; Pontuação; Valor; Ranking; Ranking dentro do Grupo
**Monitoramente de backlog** `businessIndicatorIndex/WarehouseMonitor`
- F: Por data de início de backlog; Por backlog até esta data; Etapa de Backlog; Nome do cliente; Unidade de Análise; SC
- C: Horário de atualização; Etapa de Backlog; Nome do cliente; Código do SC; Nome do SC; Qtd Total em Backlog; Pacote resrvado1Dia; Pacote resrvado2Dia; Pacote resrvado3Dia; Pacote resrvado4Dia; Pacote resrvado5Dia; Pacote resrvado6Dia; Pacote resrvado7Dia; Pacote resrvado>7Dia
- B: Ajuda
- Abas: Resumo
**Monitoramento das operações do armazém da Kwai** `businessIndicatorIndex/kwaiWarehouseReport`
- F (campos): Consulte
**Monitoramento de bipagem de entrega** `businessIndicatorIndex/DeliveryMonitoring`
- F (campos): Consulte
**Monitoramento de coleta** `businessIndicatorIndex/CollectionMonitor`
- F (campos): Consulte
**Monitoramento de entrega da base** `businessIndicatorIndex/networkDeliveryMonitor`
- F (campos): Consulte
**Monitoramento de movimentação em tempo real (novo)** `businessIndicatorIndex/TrackRealTimeMonitoringNew`
- F: Unidade de Análise; Tipo de produto; Regional responsável; Unidade responsável; Tipo da última operação; Nome fantasia; Origem do Pedido; Fonte de dados
- C: Regional responsável; Código da unidade responsável; Nome da unidade responsável; Total de pedidos sem movimentação; Qtd pedidos em trânsito; Sem mov. há mais de 1 dia; Sem mov. há mais de 2 dias; Sem mov. há mais de 3 dias; Sem mov. há mais de 4 dias; Sem mov. há mais de 5 dias; Sem mov. há mais de 6 dias; Sem mov. há mais de 7 dias; Sem mov. há mais de 10 dias; Sem mov. há mais de 14 dias; Sem mov. há mais de 30 dias; Horário da última operação; Taxa de sem mov 14+dias; Taxa de sem mov 30+dias
- B: Ajuda
- Abas: Resumo; Detalhes
**Monitoramento de pedido de devolução assinado** `businessIndicatorIndex/ReturnSignMonitor`
- F (campos): Consulte
**Monitoramento de taxa de devolução** `businessIndicatorIndex/RejectRateMonitor`
- F (campos): Consulte
**Monitoramento de Volume de Transferência** `businessIndicatorIndex/TransshipmentVolume`
- F: Data; Regional Origem; SC Origem; Regional Destino; SC Destino; Anterior SC; SC Intermediário; Próximo SC; Corresponde à rota principal; Corresponde à rota alternativa; Roteamento irregular
- C: Data; Regional Origem; Regional Destino; SC Origem; SC Destino; Anterior SC; SC Intermediário; Próximo SC; Quantidade; Peso (KG); Operação
- B: Ajuda
- Abas: Resumo
**Ocupação Rota Secundária (Novo) > Manutenção da carga da linha de derivação** `businessIndicatorIndex/BranchLineLoadRateMaintain`
- F: Modelo do veículo; Regional
- C: Regional; Modelo do veículo; Cubagem (m³); Capacidade CRLV; Número aprovados; Media de Cubagem dos Pedidos (m³); Operador; Horário da operação
- B: Ajuda
**Ocupação Rota Secundária (Novo) > Taxas de carga do alimentador** `businessIndicatorIndex/BranchLineLoadRate`
- F: Unidade de Análise; Base
- C: Data; Regional; Base; coleta; entrega; Qtd. de Saídas; Qtd. de Pedidos Carregados; Número aprovados; Taxa de Ocu. (Pedidos); Peso Carregado; Peso Padrão; Taxa de Ocu. ( Peso)
- B: Ajuda
- Abas: Resumo; Detalhes
**Previsão de chegada de encomendas na filial** `businessIndicatorIndex/NetworkPieceForecast`
- F: Estado de Destino; Regional Destino; Unidade de destino
- C: Unidade de destino; Estado de Destino; Regional Destino; Previsão de chegada no dia T; Qtd de pedidos T+1; Qtd de pedidos T+2; Qtd de pedidos T+3
- B: Ajuda
**Previsão de remessas no centro** `businessIndicatorIndex/CenterCargo`
- F: SC Origem; centro de transbordo de Destino
- C: Data; Região de destino; Regional Destino; Estado Destino; Código de primeiro segmento; Nome do destino do lote; centro de transbordo de Destino; Volume Estimado de Carga; Volume Estimado do Dia Anterior; Comparação no mesmo período; Volume total estimado do dia anterior
- B: Ajuda
- Abas: Previsão de remessas no centro
**Previsão de volume de saída das estações** `businessIndicatorIndex/NetworkCargo`
- F: centro de transbordo de Destino; Base de coleta
- C: Data; SC de Origem; Base de coleta; Região de destino; Regional Destino; Estado Destino; Código de primeiro segmento; Nome do destino do lote; centro de transbordo de Destino; Volume Estimado de Carga
- B: Ajuda
**Quantidade Total de Transferência** `businessIndicatorIndex/fullTransNum`
- F: Unidade de Análise-Origem; Unidade de Análise - Destino; SC Origem; centro de transbordo de Destino
- C: Data; SC Origem; centro de transbordo de Destino; Pedidos; Qtd. de Transferências; Total de tranferências realizadas; Planejamento de tempos de trânsito; Número total de transferências planejadas; Viagem completa; Item/exceção anormal; Tempos de transbordo dentro da área da agência; Número total de transbordos dentro da área da agência; Número de transferências fora da área da agência; Número total de transferências fora da área; Volume de mercadorias devolvidas; Número de transferências de devolução; Número total de transferências de devolução; Peças problemáticas; Número de transferências problemáticas em trânsito; Número total de peças problemáticas transferidas; Número de remessas mal direcionadas dos pontos de venda; Número total de peças mal direcionadas; Volume não razoável; Número de transferências não razoáveis; Número total de transferências não razoáveis; Volume da rota reserva; Rotas alternativas; Número total de rotas alternativas
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório da taxa de assinatura T0** `businessIndicatorIndex/t0SignReport`
- F (campos): Consulte
**Relatório de coleta falsificada ** `businessIndicatorIndex/ImitationCollect`
- F (campos): Consulte
**Relatório de Consolidação de Pacotes** `businessIndicatorIndex/NetworkBuildPackage`
- F: Unidade de Análise; Base; Origem do Pedido
- C: Data; Regional; RM; Estado; Nome da filial; Total pedidos de saída; Quantidade de pedidos de itens pequenos e finos; Quantidade de pedidos devidos criados; Quantidade de pedidos não devidos criados; Quantidade de pedidos já criados; Quantidade de pedidos mistos criados no primeiro centro; Quantidade de pedidos mistos criados por fluxo; Quantidade de pedidos mistos criados por fluxo padrão; Taxa de empacotamento; Número de pacotes construídos incorretamente; Taxa de pedidos criados incorretamente; Quantidade de pedidos devidos não criados; Pacotes com até 15 remessas (quantidade de volumes); Pacotes com até 15 remessas (quantidade de itens); Pacotes com 16 a 25 remessas (quantidade de volumes); Pacotes com 16 a 25 remessas (quantidade de itens); Pacotes com mais de 25 remessas (quantidade de volumes); Pacotes com mais de 25 remessas (quantidade de itens)
- B: Ajuda
- Abas: Resumo; Quantidade de pedidos devidos não criados; Número de pacotes construídos incorretamente; Detalhes
**Relatório de Entrega Yoyi ** `businessIndicatorIndex/yoyiDeliveryReport`
- F: Área; Nome da filial; Código/Nome do Site; Status do Pacote; Destinatário; Celular do Destinatário; Etiqueta de Retido
- C: Número da Remessa; Nome de região; Nome da filial; Código do site; Nome do site; Status da unidade; CNPJ da empresa registrada Yoyi; Estado (UF); Cidade; Status do Pacote; Status de Notificação SMS; cod etiqueta; Etiqueta de Retido; Código de pegar; Destinatário; Celular do Destinatário; Entregadora; Total COD; Tempo de entrada em armzém; Tempo de saída de armzém; Data de retorno; Tipo de produto; Peso cobrável
- B: Ajuda
**Relatório de falta de bipagem > Falta de bipe de coleta** `businessIndicatorIndex/NetworkCollectLeakage`
- F (campos): Consulte
**Relatório de falta de bipagem > Falta de bipe LM** `businessIndicatorIndex/NetworkDeliveryLeakage`
- F (campos): Consulte
**Relatório de falta de bipagem > Falta de bipe SC** `businessIndicatorIndex/BuildSideLeakage`
- F: Parâmetro de tempo; Horário de início; Horário de término; Unidade de Análise; SC
- C: Data considerada; Código SC; Nome SC; Código da Regional; Nome da regional; Qtd pedidos a bipar; Qtd pedidos não bipados no recebimento; Taxa de pedidos não bipados no recebimento; Qtd pedidos não bipados na expedição; Taxa de pedidos não bipados na expedição; Taxa geral de falta de bipagem
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório de falta de bipagem > Novo relatório de falta de bipe HUB** `businessIndicatorIndex/ArriveAndSendLeakageNew`
- F (campos): Consulte
**Relatório de falta de bipagem > Relatório de Varredura Perdida de Chegada e Partida do Centro novo** `businessIndicatorIndex/BuildSideLeakageNewNew`
- F: Parâmetro de tempo; Data de início; Data de término; Unidade de Análise; SC
- C: Data considerada; Código SC; Nome SC; Código da Regional; Nome da regional; Qtd pedidos a bipar; Qtd pedidos não bipados no recebimento; Taxa de pedidos não bipados no recebimento; Qtd pedidos não bipados na expedição; Taxa de pedidos não bipados na expedição; Taxa geral de falta de bipagem
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório de Monitoramento do TikTok** `businessIndicatorIndex/TikTokSegmentsMonitor`
- F (campos): Consulte
**Relatório de Monitoramento EPOP** `businessIndicatorIndex/ePopMonitoringReport`
- F: Data; Unidade de Análise; Loja; Base; Operador; Origem do Pedido; Modalidade de envio; Modo de negócio; Quantidade coletada é 0
- C: Data; Origem do Pedido; Id Seller/remetente; Endereço da loja; Nome da filial; Código da filial; Nome do entregador; Correio No.; Quantidade prevista para coleta; Quantidade coletada; Qtd não coletada; Quantidade de problemáticos registrados; Quantidade de problemáticos não registrados; Comprovante de transferência EPOP
- Abas: Resumo; Detalhes
**Relatório POC** `businessIndicatorIndex/PocReport`
- F (campos): Consulte
**Relatório Yoyi** `businessIndicatorIndex/yoyiReport`
- F: Área; Código/Nome do Ponto de Serviço; Código/Nome do Site; Origem do Pedido; Classificação de encomenda; Status; CPF/CNPJ do remetente; CPF/CNPJ do destinatário; Código do cliente
- C: Pedido; Origem do Pedido; Classificação de encomenda; Horário da confirmação do pedido; Hora de entrada YoYi; Número da Remessa; Nome de região; Nome da filial; Código do site; Nome do site; Status da unidade; CNPJ da empresa registrada Yoyi; Estado (UF); Cidade; Status; Valor recebido Yoyi; Declaração da mercadoria; Código do cliente; Remetente; CEP do Remetente; CPF/CNPJ do remetente; Endereço completo do remetente; Destinatário; CEP Destino; CPF/CNPJ do destinatário; Endereço detalhado do destinatário
- B: Ajuda
**Report Consolidado** `businessIndicatorIndex/MergeBill`
- F: Número Tipo; Unidade de Análise; Timestamp da entrada do pedido JMS; Foi coletado?; Status último bipe; É pacote problemático?; Tipo de produto; Origem de Pedido; Tipo documentos de transporte
- B: Ajuda
- Abas: Report Consolidado
**Shipping Time** `businessIndicatorIndex/AgingAnalysis`
- F: Dimensão da consulta; Data; Unidade de Análise; Unidade de Análise-Origem; Unidade de Análise - Destino; Origem do Pedido; Nome de cliente/Código; Tipo primário do cliente; Subtipo de cliente; 客户三级类型; Plataforma de origem do cliente; Tipo de produto
- C: Regional Origem; Código Regional Origem; Estado de Origem; Regional Destino; Código Regional Destino; Estado de Destino; Shipping Time Total; Shipping Time por Etapa; Qtd total de pedidos; Entregues em 1D; Entregues em 2D; Entregues em 3D; Entregues em 4D; Entregues em 5D; Entregues em 6D; Entregues em 7D; Entregues em mais de 7D; Entrada no armazém - Coleta; Qtd Pedidos; Coleta - Remetente; Remetente - Entrada inicial; Entrada - Saída; Primeira saída - última entrada; Entrada no último - Saída do último; Saída final - Chegada; Chegada - Saída do armazém; Saída do armazém - Recebimento
- B: Modo de gráfico; Ajuda
- Abas: Resumo; Detalhes; Resumo P90; Detalhamento P90
**Status da assinatura dos pacotes** `businessIndicatorIndex/SignProgress`
- F (campos): Consulte
**Status geral de rastreamento** `businessIndicatorIndex/networkTrackingInfo`
- F: Tempo de digitação; Tipo da última operação; Status de Entrega
- C: Tempo de digitação; Hora de envio; Número da Remessa; Encomenda No.; Status; Chave da Fatura (NFe/DC/DIR); Código do cliente; Nome do cliente; Marca de assinatura; Tempo de entrega; Horário da última operação; Tipo da última operação; Operação mais recente; Base de entrega; Motivos da anomalia; Valor Mercadoria; Base remetente; Conteúdo do pacote; Mais de 90 dias?; Tipo de finalização; Data de finalização; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Tempo de aprovação; Tempo de solicitação; Estado de impressão; Data e hora da impressão
- B: Ajuda
**Taxa de coleta no prazo** `businessIndicatorIndex/CollectTimelyRate`
- F: Tipo de horário; Unidade de Análise; Base de coleta; Origem de Pedido; Tipo primário do cliente; Subtipo de cliente; 客户三级类型; Plataforma de origem do cliente; Tipo de Serviço de Envio; Tipo de produto
- C: Horário do start do prazo de coleta; Nome da regional; Nome da filial; Origem do Pedido; Tipo de produto; Quantidade de pedidos; Qtd a coletar; Qtd cancelada; Taxa de coleta; Volume de coleta; Volume não coletado; Qtd não coletada no prazo; Qtd coletada no prazo; Taxa de coleta no prazo; Pedidos coletados + Tentativas de coleta; Taxa de coleta com tentativas de coleta; Prazo médio demorado para coleta(h); Volume com ocorrência registrada; Quantidade de volumes com problema; Taxa de coleta do vendedor; Volume a coletar no comerciante; Volume de lojistas sem coleta em domicílio
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de cumprimento de prazo** `businessIndicatorIndex/AgingReport`
- F (campos): Consulte
**Taxa de envio errado** `businessIndicatorIndex/ErrorSendRate`
- F: Parâmetro de tempo; SC
- C: Informações básicas; Taxa de envio errado; Tipo de envio errado; Data; Código da Regional; Regional; Código do SC; SC; Qtd processada; Qtd enviados destino errado; Sem primeiro segmento; Sem roteirização; Anomalia de primeiro segmento; Anomalia de criação de lote no processo anterior; fator de dispositivo; Retorna; fator pessoal
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de expedição no prazo HUB->PDD (novo)** `businessIndicatorIndex/BulkCargoTimelinessRateNew`
- F: Nome/Código do volume de avaliação; Nome SC/HUB antecessor/Código
- C: Data; Regional/Código; Nome HUB/Código; Nome SC/HUB antecessor/Código; Qtd a expedir pelo HUB; Qtd expedida no prazo; Qtd expedida fora do prazo; Taxa de Expedição no Prazo HUB->PDD; Qtd com anomalia no prazo de expedição; Qtd com falta de código segundo segmento
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de expedição no prazo SC-> HUB** `businessIndicatorIndex/TimelinessRatio`
- F: Tipo de horário; Data de emissão; SC Destino; Origem de Pedido
- C: Data; Regional; Código SC; SC Destino; Origem do Pedido; Qtd processada; Qtd expedidos no prazo; Taxa de expedição no prazo SC-> HUB; Qtd expedidos fora do prazo; Qtd sem rota recundária
- B: Ajuda
- Abas: Taxa de expedição no prazo SC-> HUB; Detalhes
**Taxa de expedição no prazo SC->SC(Novo)** `businessIndicatorIndex/OutboundTransshipmentNew`
- F: Tipo de horário; Data de emissão; Tipo de SC; Origem do Pedido; SC
- C: Data; Tipo de SC; Regional; Nome SC; Origem do Pedido; Qtd pedidos expedidos; Bilhetes de operação em tempo hábil; Qtd expedidos no prazo; Qtd sem viagem de linha principal planejada; Qtd sem rota principal cadastrada; Qtd expedidos fora do prazo; Taxa de expedição no prazo SC->SC; Qtd sem horário de chegada; Qtd enviados destino errado
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de Ocupação > CHEGADA** `businessIndicatorIndex/ArriveOnTimeRate`
- F: Tipo de estatística; Tipo de missão; SC
- C: 1º dia; 2º dia; 3º dia; 4º dia; 5º dia; 6º dia; 7º dia; 8º dia; 9º dia; 10º dia; 11º dia; 12º dia; 13º dia; 14º dia; 15º dia; 16º dia; 17º dia; 18º dia; 19º dia; 20º dia; 21º dia; 22º dia; 23º dia; 24º dia; 25º dia; 26º dia; 27º dia; 28º dia; 29º dia; 30º dia; QTD de atraso na chegada; QTD chegada; CHEGADA; Mês; Nome da regional; Nome do SC; Total de atraso na chegada; Total de chegadas
- B: Ajuda
- Abas: CHEGADA
**Taxa de Ocupação > Detalhes de pontualidade de chegada e partida** `businessIndicatorIndex/SendArriveOnTimeDetail`
- F: Número da tarefa; Nome da linha; Tipo de missão; Pontualidade de chegada; Se a partida é pontual ou não; Província de partida; Província de chegada; SC Origem; centro de transbordo de Destino; Estação de partida; Estação de chegada
- C: Data; Número da tarefa; Selecionar linhas de viagem; Nome da rota; Número de linha; Seção de linha; Quilômetros da seção da rota; Tipo de tarefa; Regional de Origem; Província de partida; Nome do SC Origem; Regional de destino; Província de chegada; Nome SC Destino; Modo de operação; Placa do veículo; Modelo do veículo; Hora de partida planejada; Horário real de partida; Pontual na paritida; Previsão de chegada; Horário previsto de chegada; Tempo real de chegada; Pontual na chegada; Tempo planejado da viagem; Tempo deccorido da viagem; Se expirou; Diferença em horas (real - planejada)
- B: Ajuda
- Abas: Detalhes de pontualidade de chegada e partida
**Taxa de Ocupação > Padrão de Carregamento** `businessIndicatorIndex/TrunkLineMaintain`
- F: Nome da seção da linha; Modelo do veículo
- C: Nome da seção da linha; Modelo do veículo; SC Origem; centro de transbordo de Destino; Cubagem (m³); Capacidade CRLV; Número aprovados; Media de Cubagem dos Pedidos (m³); Operador; Horário da operação; Operação
- B alteram: Importar; Adicionar; Baixar modelo de importação
**Taxa de Ocupação > Relatório de Ocupação** `businessIndicatorIndex/trunkLineLoadingRate`
- F: Número da tarefa; Nome da rota; Tipo de tarefa; Pontual na chegada; Pontual na paritida; Província de partida; Província de chegada; Estação de partida; Estação de chegada
- C: Número da tarefa; Número de linha; Seção de linha; Quilômetros da seção da rota; Tipo de tarefa; Se é uma linha de touted; Se é linha de material; Carga da seção da linha - peso; Carga da seção da linha - volume; Carregamento da seção de linha - número de bilhetes; Número de sacolas de circulação; Peso do loop-bag; Carga da linha - peso; Carga de linha - volume; Carga de linha - tíquete; Peso da taxa de carregamento de linha; Taxa de carregamento de linha - volume; Taxa de carregamento de linha - bilhetes; Regional de Origem; Província de partida; Nome do SC Origem; Regional de destino; Província de chegada; Nome SC Destino; Modo de operação; Placa do veículo; Modelo do veículo; Peso Padrão; Volume; Quantity; Selecionar linhas de viagem; Data; Nome da rota; Fator de carga do segmento de linha - peso; Fator de carga da seção de linha - Volume; Fator de carga da seção de linha - Bilhetes
- B: Ajuda
- Abas: Relatório de Ocupação
**Taxa de Ocupação > Taxa de carregamento rota troncal** `businessIndicatorIndex/TrunkLineLoadingRateSummary`
- F: Nome da linha; Tipo de missão; Regional Origem; Regional Destino; SC Origem; centro de transbordo de Destino
- C: Mês; Nome e código da área do agente de origem; Nome e código da área do agente de destino; SC Origem; centro de transbordo de Destino; Nome da rota; Taxa de carregamento de peso total; Taxa de carregamento total de tíquetes; Taxa de Carga por Volume Total; Índice de carga total; 1dia; 2dia; 3dia; 4dia; 5dia; 6dia; 7dia; 8dia; 9dia; 10dia; 11dia; 12dia; 13dia; 14dia; 15dia; 16dia; 17dia; 18dia; 19dia; 20dia; 21dia; 22dia; 23dia; 24dia; 25dia; 26dia; 27dia; 28dia; 29dia; 30dia; 31dia; Taxa de Ocu. ( Peso); Taxa de Ocu. (Pedidos); Taxa de Carga por Cubagem; Taxa de carregamento
- B: Ajuda
- Abas: Taxa de carregamento rota troncal
**Taxa de Ocupação > Taxa de saída no prazo** `businessIndicatorIndex/SendOnTimeRate`
- F: Tipo de estatística; Tipo de missão; SC
- C: 1º dia; 2º dia; 3º dia; 4º dia; 5º dia; 6º dia; 7º dia; 8º dia; 9º dia; 10º dia; 11º dia; 12º dia; 13º dia; 14º dia; 15º dia; 16º dia; 17º dia; 18º dia; 19º dia; 20º dia; 21º dia; 22º dia; 23º dia; 24º dia; 25º dia; 26º dia; 27º dia; 28º dia; 29º dia; 30º dia; QTD de atraso na partida; QTD partida; Taxa de saída no prazo; Mês; Nome da regional; Nome do SC; Total de atraso na partida; Total de partida; Número total de ônibus no horário
- B: Ajuda
- Abas: Taxa de saída no prazo
**Taxa de pesagem nas transferências** `businessIndicatorIndex/WeighingRate`
- F: Hora de Início; Hora de Término; Nome do SC
- C: Data considerada; Código do SC; Nome do SC; Quantidade de encomenda a pesar; Qtd de Pacotes com Peso Real; Quantidade de encomenda sem pesar; Taxa de pesagem de transferência
- B: Ajuda
- Abas: Resumo; Detalhes
**Taxa de transferência no prazo Coleta->SC Origem** `businessIndicatorIndex/deliveryPunctualityNew`
- F (campos): Consulte
**Taxa de triagem errada** `biIndex/ErrorRateStandard`
- F: Unidade de Análise; Tipo da Estação de Envio; Nome da Estação de Envio; Origem do Pedido
- C: Data; Código da Regional; Regional; Código da Estação de Envio; Estação de Envio; Volume de expedição do centro (pontos, centros de distribuição); Qtd com erro de triagem; Taxa de triagem errada; Quantidade de Pedidos com Triagem Incorreta nesta Etapa; Taxa de Triagem Incorreta nesta Etapa; Problemas desta Etapa – Fatores Humanos; Problemas desta Etapa – Fatores de Equipamento; Problemas da Base; Problemas de Código de Segmento; Outros; Separação errada humana na última milha — carregamento errado; Triagem Incorreta por Fator Humano LM – Bipagem Incorreta; Uso Incorreto da Etiqueta do Pacote no Sorter; Triagem Incorreta por Falha de Bipagem; Montagem Incorreta de Pacote (Manual); Montagem de Pacote em Outro Centro; Triagem Incorreta na Esteira Crossbelt; Triagem Incorreta no Separador; Triagem Incorreta por Equipamento no LM; Devolução Incorreta pela Base; Montagem de Pacote na Base/DC; Base sem Devolução; Anomalia de segundo segmento; Código de 2º Segmento sem Base de Destino; Sem Código de 2º Segmento; Retorna; Pacote de transbordo; Pedidos Barrados; Inconsistência entre Chegada e Envio
**Taxa oportuna do upload da digitalização > Taxa de Upload de Bipe no Prazo (Resumo PDD)** `businessIndicatorIndex/TimeOfUploadNetwork`
- F: Tipo de estação; Base responsável; Origem do Pedido
- C: Data; Regional; Código da Regional; Franqueado; Código do franqueado; Base responsável; Código da base; Qtd de Bipes de Coleta no Prazo; Qtd de Bipes de Coleta Fora do Prazo; Taxa de Upload no Prazo da Coleta; Qtd de Uploads Transferência Pontuais; Qtd de Uploads Transferência Fora do Prazo; Taxa de Upload Pontual – Transferência; Qtd de Bipes de Entrega no Prazo; Qtd de Bipes de Entrega Fora do Prazo; Taxa de Upload no Prazo da Entrega; Qtd de Bipes de Confirmação de Entrega no Prazo; Qtd de Bipes de Confirmação de Entrega Fora do Prazo; Taxa de Upload no Prazo da Confirmação de Entrega; Qtd de Uploads Pontuais – Outros; Qtd de Uploads Fora do Prazo – Outros; Taxa de Upload Pontual – Outros
- B: Ajuda
**Tempo de chegada** `businessIndicatorIndex/CenterToPiece`
- F: Data de início; Data de término; centro de transbordo de Destino; Nome da base destino
- C: Data de chegada da descarga; Nome da regional; Nome SC Destino; Nome da base destino; Pedidos
- B: Ajuda
- Abas: Resumo; Detalhes
**Tendência da Volumetria** `businessIndicatorIndex/flowDirection`
- F: Unidade de Análise; Unidade de Análise-Origem; Unidade de Análise - Destino; SC Origem; centro de transbordo de Destino; Origem do Pedido; Tipo de produto
- C: Data; SC Origem; centro de transbordo de Destino; Origem do Pedido; Positivo; Inverter; Pedidos; Peso (KG); Volume (M³)
- B: Ajuda
- Abas: Tendência da Volumetria; Detalhes do fluxo de tráfego
### Infos Básicas
**Abrangência de Coleta e Entrega de Bases** `basicInformationIndex/networkDeliveryRange`
- F: Nome da filial; PDD pertencente; Endereço; Status de ativação
- C: Nome da filial; Área da cidade; Endereço; Pessoa em contato de atendimento ao cliente; Tel de atendimento ao cliente; Horário de Funcionamento em Dias Úteis; Horário de Funcionamento nos Fins de Semana; Faixa de entrega; Status de ativação; Visível ao exterior
- B: Visualizar
**Cadastro de abrangência por faixa de CEP** `basicInformationIndex/postCode`
- F: CEP; Nome de região; IBGE; Tipo; Área; Base remetente; Base de entrega; Área de Risco; Áreas remotas
- C: CEP Inicial; CEP Final; Nome de região; Nome chinês de região; Nome inglês de região; IBGE; Tipo; Estado; Cidade; Base remetente; Base de entrega; Área de Risco; Áreas remotas; Faixa de CEP da Cidade; Operação
**Cadastro de Bases** `basicInformationIndex/networkManage`
- F: Código da filial; Nome da filial; Abreviatura de estação; CEP; País; UF; Sua cidade; Área afiliada; Logradouro; Número; Complemento; Responsável; Celular; Número de contato; E-mail do Responsável; Tipos de Ativação; Tempo de ativar rede; Era da Internet; PDD pertencente; Tipo de estação; Tipo de função; Modelo de negócio; Status Base; RNTRC; Propriedade de estação; Envio Plataforma; Tipo de Coleta; Nome de empresa; Seu centro financeiro; CEP Destino de Faturamento; Moeda local; CNPJ; Inscrição Estadual; IM; Danos liquidados; Alvará de funcionamento; Observações; Criado por; Horário de criação; Atualizador; Data e hora da atualização
- Abas: Material atual; Info de rede subordinada; Informações básicas; Faixa de entrega
**Consulta Info Bases** `basicInformationIndex/network`
- F: Nome da filial; PDD pertencente; Filial pertencente; RM(片区); Tipo de estação; Se coletar e distribuir; Tempo de ativar rede; Centro de transbordo de entrega disponível; Centro de transbordo despachável; Ponto de distribuição de entrega disponível; Ponto de distribuição despachável; Status Base; Ponto de emissão do CT-e
- C: Código da filial; Nome da filial; PDD pertencente; Filial pertencente; RM(片区); Modelo de negócio; Tipo de função; Tipo de estação; É Centro de Distribuição?; Deseja suspender esta Base?; Ponto de emissão do CT-e; Tempo de ativar rede; Centro de transbordo de entrega disponível; Centro de transbordo despachável; Ponto de distribuição de entrega disponível; Ponto de distribuição despachável; Pessoa em contato de atendimento ao cliente; Tel de atendimento ao cliente; Se coletar e distribuir; Status Base; Faixa de entrega; Serviços fornecidos; Data de início do contrato; Data de término do contrato; Danos liquidados; Área(㎡); Aluguel; Horário de criação
- B: Visualizar
**Info Pacotes Problemáticos** `basicInformationIndex/anomalyData`
- F: Nome de pacote problemático; Tipo; Pacote problemático; Nó operacional; Se gerar ordem de produção; Módulo de exibição; Status de ativação
- C: Código de pacote problemático; Nome de pacote problemático; Tipo; Pacote problemático; Nó operacional; Se gerar ordem de produção; Módulo de exibição; Status de ativação; Descrição de cena; Operação
**Informações de estações** `basicInformationIndex/stationConfig`
- F: Número da Estação; Nome da estação; RM(片区); PDD pertencente; Status da Estação; Visível; Tipo de Coleta; Município/Cidade pertencente; Origem de dados; PDD Pertencente
- C: Número da Estação; Nome da estação; Área de agência pertencente; RM(片区); PDD pertencente; Código da filial; Nível da Estação; PDD Pertencente; Origem de dados; Status da Estação; Visível; Tipo de Coleta; CNPJ; Horário de funcionamento Segunda - Sexta; Horário de funcionamento Sábado - Domingo; UF; Sua cidade; Bairro; Logradouro; CEP; Endereço; Número; Latitude; longitude; Número de contato; Email; Horário de criação; Criado por; Data e hora da atualização; Atualizador; Operação
**Revisão das informações do motorista** `basicInformationIndex/driverInfoAudit`
- F: Número de funcionário; Nome do funcionário; PDD pertencente; Área de agência pertencente; Status da revisão; Data e hora da atualização; Estado (UF); Sua cidade; Município
- C: Número de funcionário; Nome do funcionário; PDD pertencente; Área de agência pertencente; Estado (UF); Sua cidade; Município; Status da revisão; Responsável pela aprovação; Observações; Data e hora da atualização; Operação
- Abas: Revisão de criação de conta; Revisão de modificação de conta; Modificação de informações do motorista
### Operação
**Comparação das bipagens (tempo real)** `operatingPlatformIndex/scanComparisonNew`
- F: Horário de início; Horário de término; Base de escaneamento; Tipo de bipagem; Próxima parada; Digitalizador; Coletor; Entregador; Estação de comparação; Tipo de comparação; Reserva No,; Tipo de produto
- C: Tipo de produto; Número do lote; Tipo de bipagem; Tempo de digitalização; Base de escaneamento; Parada anterior ou próxima; Saída do dia; Nome da linha; Reserva No,; Quantidade de volumes; Peso; Modal; Base remetente; Nome do Cliente; Digitalizador; Correio de coleta ou entrega; Observações; Tempo de upload; Número de pedido JMS
- B: Exportar(Tudo); Exportar(Tem); Exportar(Nenhum); Comparado; Ajuda
- Abas: Todos(0); Tem diferença(0); Sem diferença(0)
**configuracao de segmento de lote Hub** `operatingPlatformIndex/hubsTwoSegmentCode`
- F: Nome da filial; Segmento de base; HUB; numero de lote Hub; SC
- C: Nome da filial; Código da base; Segmento de base; HUB; Código do HUB; numero de lote Hub; SC; Código do SC; Atualizador; Data e hora da atualização; Operação
- B: Edição em lote
**Consulta das bipagens (tempo real)** `operatingPlatformIndex/scanQueryConstantlyNew`
- F: Base remetente; Parada anterior ou próxima; Horário de início; Horário de término; Base de escaneamento; Tipo de bipagem; Nome do Cliente; Coletor; Tipo de produto; Entregador; Dispositivo No.; Número da tarefa; Chip No.; Reserva No,; Tipo de vista; Origem do Pedido
- C: Tipo de produto; Origem do Pedido; Número do lote; Número da tarefa; Selo de veículo; Tipo de bipagem; Tempo de digitalização; Base de escaneamento; Parada anterior ou próxima; Saída do dia; Nome da linha; Reserva No,; Quantidade de volumes; Tipo problemático; Descrição de Pacote Problemático; Tipos de pacote não expedido; Descrição de pacotes não expedidos; Contato da área de agência; Endereço da área de agência; Peso; Tipo de peso; Modal; Base remetente; Nome do Cliente; Digitalizador; Digitalizador No.; Correio de coleta ou entrega; Número de correio de coleta ou entrega; Signatário; Origem de dados; Observações; Tempo de upload; Celular No.; Dispositivo No.; Comprimento; Largura; Alto; Peso volumétrico; CEP de origem; CEP destino; Município de Destino; Estado da cidade de destino; Unidade de destino; Nome do cliente; Peso Faturado; Número de pedido JMS
**Correios** `operatingPlatformIndex/transformPost`
- F: Número de pedido JMS; Nº de rastreamento dos correios; Status do pedido dos Correios; Estado de impressão; Horário de início; Horário de término; Número PLP
- C: Número de pedido JMS; Nº de rastreamento dos correios; Status do pedido dos Correios; Número PLP; Tipo de Serviço; Horário de transferência; Estado de impressão; Número de impressões; Remetente; Celular remetente; Tel remetente; Endereço do remetente; Destinatário; Celular destinatário; Telefone do destinatário; Endereço do destinatário
- B: Postagem Correios
- Abas: Solicitação Correios; Impressão de etiqueta de remessa
**Declaração de liberação do motorista** `crisbiIndex/DriverSigned`
- F: Nome da filial; Nome do entregador
- C: Regional; Data da varredura de saída; Estação de saída; Nome do entregador; CPF do destinatário; Destinatário CPF (quantidade de recibos assinados); Destinatário CPF (Quantidade a ser assinada)
- B: Ajuda
- Abas: Resumo; Detalhes
**Distribuição dos períodos de funcionamento dos pontos de venda** `crisbiIndex/OperationPeriod`
- F: Unidade de Análise; Tipo de bipagem; Regional; Base de escaneamento
- C: Data de digitalização; Escaneie o código de área da agência do ponto de venda; Escaneie o nome da área da agência do ponto de venda; Código do ponto de varredura; Nome da base de bipagem; Operações totais; 23h - 0h do dia seguinte
- Abas: Resumo; Detalhes
**Gestão de pacotes barrados** `operatingPlatformIndex/interceptExpress`
- F: Número de pedido JMS; Tempo de início de registro; Tempo de término de registro; Estado de intercepção; Tipo; Estação de intercepção; Estação de registro
- C: Número de pedido JMS; Estado de intercepção; Fonte; Tipo; Estação de registro; Registrante; data de registro; Registro de intercepção; OBS de registro; Cancelar OBS; Revogado por; Estação de revogação
- B: Cancelamento de pacote interceptador
- B alteram: Registro de pacote interceptador
- Abas: Gestão de pacotes barrados; Eu interceptei
**Gestão de pacotes devolvidos** `operatingPlatformIndex/returnAndForwardMaintain`
- F: Número de pedido JMS; Base de solicitação; Estação de coleta / encomenda; Requerente; Responsável pela aprovação; Fonte de solicitação; Tipo de solicitação; Origem do Pedido
- C: Número de pedido JMS; Tipo de solicitação; Motivo de retorno/trânsito; Estado de solicitação; Estação de coleta / encomenda; Base de solicitação; Tempo de solicitação; Requerente; Estação de aprovação; Tempo de aprovação; Responsável pela aprovação; Fonte de solicitação; Informações de observações; Tempo de revisão; Origem do Pedido; Imagem; Operação
- B: Pedido cancelado
- B alteram: Adicionar solicitação
- Abas: Pedido de retorno e trânsito; Confirmação de retorno e trânsito; Impressão de etiqueta de remessa; Revisão em andamento; Aprovado; Recusado; cancelar solicitação
**Impressão de etiqueta de lote de primeiro segmento** `operatingPlatformIndex/electronicPackagePrinting`
- F: Data de criação do lote; Data de fechamento do lote; Número da saca; Nome da origem do lote; Nome do destino do lote; Código de primeiro segmento; Status lote Lastmile
- C: Número da saca; Nome do destino do lote; Código de primeiro segmento; Status lote Lastmile; Status da marca da embalagem; Código da estação de desembalagem; Número de impressões; Horário de criação; Criado por; Nome da origem do lote; Código da estação de ensacamento; Natureza de ensacamento; Se é fretamento direto ou não; Operação
- B: Criar um lote; Criar Lote FM; Adicionamento em lote; Reimpressão do lote
**Impressão de etiqueta de lote de segundo segmento** `operatingPlatformIndex/twoSegmentCodePackagePrinting`
- F: Data de criação do lote; Data de fechamento do lote; Número da saca; Nome da origem do lote; Nome do destino do lote; Código de dois segmentos; Status lote Lastmile
- C: Número da saca; Código de dois segmentos; Status lote Lastmile; Status da marca da embalagem; Nome do destino do lote; Código da estação de desembalagem; Número de impressões; Horário de criação; Criado por; Nome da origem do lote; Código da estação de ensacamento; Operação
- B: Criar um lote; Reimpressão do lote
**Impressão de romaneio entrega** `operatingPlatformIndex/handoverPrint`
- F: Horário de início; Horário de término; Entregador
- C: Horário do bipe de saída para entrega; Número da Remessa
- B: Impressão de romaneio entrega
**Impressão do formulário de entrega da primeira etapa** `operatingPlatformIndex/fm-handoverPrint`
- F: Tipo; Base de escaneamento
- C: Número da saca; Tipo de bipagem; Base de escaneamento; Pessoa que bipou; Tempo de digitalização; Tempo de upload
- B alteram: Imprimir pedido. transf. FM
**Imprimir lote Lastmile** `operatingPlatformIndex/endPackPrint`
- F: Data de criação do lote; Data de fechamento do lote; Número da saca; Nome da origem do lote; Nome do destino do lote; Status lote Lastmile
- C: Número da saca; Status lote Lastmile; Nome do destino do lote; Código da estação de desembalagem; Número de impressões; Horário de criação; Criado por; Nome da origem do lote; Código da estação de ensacamento; Operação
- B: Criar um lote
**Monitoramento de bipagem de entrega (novo)** `crisbiIndex/DistributeMonitor`
- F: Horário de início; Horário de término; Base de entrega; Pedidos principais/filhos
- C: Data; Área da agência do ponto de entrega; Base de entrega; número total de expedido(0); Número de entregues(0); pacote não expedido(0); Pacote problemático(0); Registro de Devolução(0); Digitalização de pacote devolvido(0); Não entregue(0); Taxa de devolução(0); Taxa de assinatura(0)
- Abas: Resumo; Detalhes
**Monitoramento de operações de pedidos de FM** `crisbiIndex/FirstMileOrderMonitor`
- F (campos): Consulte
**Monitoramento de tipagem de coleta (novo)** `crisbiIndex/ReceivingMonitor`
- F: Horário de início; Horário de término; Estação de coleta; Nível do local operacional; Pedidos principais/filhos
- C: Data; Área do agente da loja receptora; Estação de coleta; Recebível; Total dos coletados(0); Taxa de aceitação do dia; Taxa de entrega; Sem bipagem de expedição(0)
- Abas: Resumo; Detalhes
**Monitoramento de tipagem de expedição (novo)** `crisbiIndex/SendOutMonitor`
- F: Horário de início; Horário de término; Estação de remessa; Próxima parada; Nível do local operacional; Pedidos principais/filhos
- C: Data; Área do agente do ponto de venda de envio; Estação de remessa; Próxima parada; Número total de remessas(0); Número de encomendas não chegadas na próxima parada(0); Não entregue(0)
- Abas: Resumo; Detalhes
**Monitoramento de tipagem de recebimento (novo)** `crisbiIndex/ArriveMonitor`
- F: Horário de início; Horário de término; Estação de chegada; Nível do local operacional; Pedidos principais/filhos
- C: Data; O distrito do agente do ponto de chegada; Estação de chegada; Deve chegar; Chegou; Quantidade total de pedidos(0); Número total de encomendas não chegadas(0); Total de pedidos que chegaram(0); Total de remessa sem bipar expedição na etapa anterior(0); Sem bipagem de expedição nesta base(0); Baixas não realizados(0); Não há armazém de saída nesse local(0)
- Abas: Resumo; Detalhes
**Rastreamento de pedidos de encaminhamento** `operatingPlatformIndex/orderTrackQuery`
- C: N° pedido do cliente; Número da Remessa; Código de rastreamento dos Correios; Horário da confirmação do pedido; Prestador de serviço; Código do provedor de serviços; Descrição; Tipo; Tempo de operação do provedor de serviços; Tempo de upload; Tipo JT; Detalhes; Prazo de coleta; Informações do endereço de remessa; Informações do endereço de entrega
**Rastreamento do pacote** `operatingPlatformIndex/trackingExpress`
- F (campos): Consulte; Selecione; Pode consultar no máximo1000itens, separados por vírgulas, e
**Relatório de assinatura do motorista (novo)** `crisbiIndex/DriverSignedNew`
- F: Data da varredura de saída; Nome da filial; Nome do entregador
- C: Regional; Data da varredura de saída; Estação de saída; Nome do entregador; Quantidade de CPF do destinatário liquidados (CPF assinados); Quantidade assinada
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório de POD** `crisbiIndex/SignPictureReport`
- F (campos): Consulte
**Relatório de quantidade de pedidos por motorista** `crisbiIndex/EndDriverDelivery`
- F (campos): Consulte
**Relatório de reentrega** `crisbiIndex/RepeatMonitoring`
- F (campos): Consulte
**Relatório de Taxa de Pesagem do Centro de Origem** `operatingPlatformIndex/CenterWeightRate`
- F: Data de chegada; Unidade de Análise; SC; Origem do Pedido
- C: Área; Origem do Pedido; Proporção de volumes não pesados por região; Proporção de volumes com erro >0,5 por região; Volume de negócios; Volume de encomendas não pesadas; Porcentagem; Volume pesado; Quantidade de peças com erro > 0,5kg; Taxa de peças com erro > 0,5kg
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório Raio de Entrega** `crisbiIndex/SignRangeMonitor`
- F (campos): Consulte
**Romaneio de devolução** `operatingPlatformIndex/returnHandover`
- F: Número de Transferência; Data da Transferência; Cliente de Envio
- C: Data da Transferência; Número de Transferência; Cliente de Envio; Nome de empresa; CNPJ; Motorista; Carteira de Motorista; Número de Itens devolvidos; Devolução Bem-Sucedida; Falha na devolução; Rejeitado por avaria; Devolução não agendada; Pacote dado como perdido pela plataforma; Rejeição injustificada da plataforma; Total; Operação
- B: Impressão em lote
- Abas: Resumo; Detalhes
**Status do pedido JMS (tempo real)** `operatingPlatformIndex/waybillStatusConstantlyNew`
- F: Data/hora de início de bipagem; Data/hora de término de bipagem; Base de escaneamento; Tipo de bipagem; Parada anterior ou próxima; Escaneador; Digitalizador; Tipo de vista; Tipo de produto
- C: Tipo de produto; Base de escaneamento; Tipo de bipagem; Tempo de digitalização; Próxima/Anterior parada; Digitalizador; Escaneador; Estado de digitalização atual; Estação de digitalização atual; Tipo de digitalização atual; Tempo de bipagem atual; Causa de problema; Razão de retenção; Número de pedido JMS
- B: Ajuda
**Taxa de pontualidade de expedição** `crisbiIndex/OnTimeDelivery`
- F (campos): Consulte
**Taxa de processamento de alertas de reclamações** `crisbiIndex/CompensateRate`
- F: Unidade de Análise; PDD de Alerta; Tipo de estatística de origem do pedido; Origem do Pedido; Tipo de dados; Tipo de bipagem
- C: Data; Área de Alerta de Representação; PDD de Alerta; Quantidade total de pedidos; processado; Não processado; Taxa de processamento de alertas; Assinatura; Concluído; Não entregue
- Abas: Resumo; Detalhes
**Total de Central de Embarque e Desembarque** `operatingPlatformIndex/newInOutMonitor`
- F: Data/hora de início de bipagem; Data/hora de término de bipagem; SC
- C: Data; Nome do SC; Chegada; Remessa; pacote não expedido; Quantidade; Número de encomendas não enviadas; Número de encomendas não chegadas
- Abas: Resumo; Detalhes
**Volume de processamento de bases** `crisbiIndex/NetworkOperation`
- F (campos): Consulte
### Planejamento
**AQREB (Alerta de quantidade de recebimento e envio da base)** `crisbiIndex/NetworkArrivalWarning`
- F (campos): Consulte
**AQRESC(Alerta de quandidade de recebimento e envio do SC)** `crisbiIndex/CenterArrivalWarning`
- F: Data de início; Data de término; SC; Dimensões agregadas; Tipo de produto; Tipo
- C: Data prevista de chegada/partida; Estado/Província; Código da Regional; Nome da regional; Código SC; Nome SC; Tipo; Origem do Pedido; Tipo de produto; Quantidade de veículos prevista; Quantidade real de veículos chegados; Total; 0-1点; 1-2点; 2-3点; 3-4点; 4-5点; 5-6点; 6-7点; 7-8点; 8-9点; 9-10点; 10-11点; 11-12点; 12-13点; 13-14点; 14-15点; 15-16点; 16-17点; 17-18点; 18-19点; 19-20点; 20-21点; 21-22点; 22-23点; 23-24点
- B: Ajuda
- Abas: Resumo
**Configuração da malha** `transportPlatformIndex/routeFlowDirection`
- F: Rota; Tipo de produto; Unidade de origem; Unidade de destino; Regional Origem; Regional Destino; Estado Origem; Estado Destino; Anormalidade; Status do produto; Status de ativação; Horário de criação
- C: Estado Origem; Regional Origem; Unidade de origem; Estado Destino; Regional Destino; Unidade de destino; Próxima parada; Rota; Tipo de produto; Status do produto; Anormalidade; Descrição da ocorrência; Data de vigência; Data expirada; Status de ativação; Criado por; Horário de criação; Modificado por; Horário da modificação; Origem & Destino; Operação
**Dados de operação do centro > Análise de volume de transbordo** `crisbiIndex/TransferOperation`
- F (campos): Consulte
**Dados de operação do centro > Dados de operação do centro** `crisbiIndex/TransferPieceNum`
- F (campos): Consulte
**Dados de operação do centro > Transferência para a mesma cidade Manutenção da atribuição** `crisbiIndex/InCityTransitOwnershipMaintenance`
- F (campos): Consulte
**Gestão de Linha Principal** `transportPlatformIndex/lineMainNew`
- F: Ponto de parada; Linha ID; ID da rota correspondente; Nome da rota correspondente; Nome da rota; SC Origem; centro de transbordo de Destino; Modo de operação; Atributo da rota; Se envio direto por estação; Status de ativação; Regional Origem; Método de cobrança; Avaliação do prazo; Dias úteis de partida; Regional Destino; Nível de linha; Sazonais
- C: Linha ID; ID da rota correspondente; Nome da rota correspondente; Nome da rota; UF de percurso; Parada 1; Hora de partida 1; Parada 2; Hora de chegada 2; Tempo de viagem 1; Distância 1; Quilometragem Google do trecho 1; Hora de partida 2; Parada 3; Hora de chegada 3; Tempo de viagem 2; Distância 2; Distância do trecho 2 no Google; Hora de partida 3; Parada 4; Hora de chegada 4; Tempo de viagem 3; Distância 3; Distância do trecho 3 no Google; Hora de partida 4; Parada 5; Hora de chegada 5; Tempo de viagem 4; Distância 4; Distância do trecho 4 no Google; Hora de partida 5; Parada 6; Hora de chegada 6; Tempo de viagem 5; Distância 5; Distância do trecho 5 no Google; Hora de partida 6; Parada 7; Hora de chegada 7; Tempo de viagem 6; Distância 6; Distância do trecho 6 no Google; Tempo total; Distância total; Km Google; Quantidade de dias de travessia; Modelo do veículo; Modo de operação; Método de cobrança; pedágios; Atributo da rota; Se envio direto por estação; Data de vigência; A primeira linha de distribuição de carga fracionada; Tempo de conexão; Status de ativação; Dias úteis aplicáveis; Modificado por; Horário da modificação; Sazonais; Avaliação do prazo; Temo de pedido; Estado; Operação
- B: Logs de exportação; Linha de docagem smartrisk
- B alteram: Adicionar; Desativar em lote; Importar; Logs de importação; Baixar modelo de importação
**Gestão de Linha Secundária > Gestão de Linha Secundária** `transportPlatformIndex/lineBranchNew`
- F: Nome da rota; Código de linha principal; Linha ID; Estação de parada; Unidade de origem; Unidade de destino; Regional Origem; Regional Destino; Saída do dia; Modo de operação; Tipo de linha; Se linha temporária; Existe intervalo de conexão? (linha secundária); Status de ativação; Status da revisão
- C: Código de linha principal; Linha ID; Status da revisão; Unidade de origem; Unidade de destino; Horário de partida; Horário de chegada veículo; Tempo de execução; Quantidade de dias de travessia; Quilometragem do sistema (km); Km Google; Modelo do veículo; Modo de operação; Tipo de linha; 是否揽收支线; Se linha temporária; Data de vigência; Data expirada; Status de ativação; Dias úteis aplicáveis; Responsável pela aprovação; Tempo de aprovação; Comentário de revisão; Existe intervalo de conexão? (linha secundária); Modificado por; Horário da modificação; Temo de pedido; Estado; Nome da rota; Operação
**Gestão de Trechos** `transportPlatformIndex/lineSection`
- F: Nome de seção; De; PDD chegada; Status de ativação
- C: Código de seção; Nome de seção; pedágios; De; PDD chegada; Quilometragem planejada (km); Velocidade planejada (km/h); Duração de transporte planejado(min); Status de ativação; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
**Segundo Segmento** `smartDeviceIndex/TwoSegmentCode`
- F: CEP; Nome da filial; Código de dois segmentos; Nome de mecanismo final; Status de ativação; Regiões administrativas
- C: Código da base; Nome da filial; Código de dois segmentos; Código de mecanismo final; Nome de mecanismo final; Estado; Cidade; CEP inicial; CEP final; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação; Operação
**Tempo de Distribuição(Novo)** `transportPlatformIndex/goodsDisperseNew`
- F: Data; Código de estação de partida; Código de turno; Código de estação de chegada; Status dos Dados; Período de trabalho pula um dia?
- B: Ajuda
**Turno de coleta > Turno de coleta** `transportPlatformIndex/shiftReceiptWarehouseNew`
- F: Nome de turno; Código de turno; Nome da filial; Área de agência pertencente; Consulta de anomalias; Status de ativação
- C: Código de turno; Nome da filial; Código da base; Início da coleta; tempo de término de coleta; Início de processamento dos pedidos coletados; tempo máximo de entrar em galpão; Horário de término do turno de recebimento no armazém; Dias de coleta; Dias úteis aplicáveis; Data de vigência; Data expirada; Modificado por; Horário da modificação; Status de ativação; Responsável pela aprovação; Tempo de aprovação; Nome de turno; Operação
**Turno de entrega > Turno de entrega** `transportPlatformIndex/shiftWarehousePieceNew`
- F: Nome de turno; Código de turno; Nome da filial; Área de agência pertencente; Consulta de anomalias; Status de ativação
- C: Código de turno; Código da base; Início de processamento; Horário limite de chegada ao armazém; Témino de processamento; Dias de entrega; Início da entrega; Dias úteis aplicáveis; Data de vigência; Data expirada; Modificado por; Horário da modificação; Status de ativação; Responsável pela aprovação; Tempo de aprovação; Nome de turno; Operação
### Qualidade de serviço
**Acompanhamento de pedidos a entregar** `serviceQualityIndex/inboundHome`
- F: Regional; Base
- C: Regional; Base; Expedido, mas não recebido; Pedidos recebidos com falta de bipagem; enviados e não entregues hoje; enviados e não entregues ontem
- Abas: Síntese do acompanhamento dos pedidos desembarcados; Expedido, mas não recebido; Pedidos recebidos com falta de bipagem; enviados e não entregues
**Acompanhamento de pedidos coletados** `serviceQualityIndex/outboundHome`
- F: Regional; Base
- C: Regional; Base; Pedido em sistema, mas não coletado; Expedido pelo cliente, mas não coletado; Pedido em sistema, mas com falta de bipe na coleta; Recebido, mas não expedido; Expedido, mas não recebido
- Abas: Resumo de acompanhamento - pedidos coletados; Pedido em sistema, mas não coletado; Expedido pelo cliente, mas não coletado; Pedido em sistema, mas com falta de bipe na coleta; Recebido, mas não expedido; Expedido, mas não recebido
**Configuração de nó** `serviceQualityIndex/abnormalConfig`
- F: Tipo de ocorrência; Se configurar; Cenário de anomalia
- C: Tipo de ocorrência; Nome de cena; Nível; Descrição de nível; Atualizador; Data e hora da atualização; Se configurar; Operação
- B alteram: Editar
**Consulta de evento anormal** `serviceQualityIndex/abnormalTable`
- F: Anomalia No.; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia; Estações envolvidas; Área da agência envolvida; Seja relações exteriores; Estado; Pontos de venda diferidos
- C: Anomalia No.; Título de anomalia; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia; Nível; Número de pontos de venda envolvidos; Violação da unidade de contrato de construção; Violação da área do agente do contrato de construção; Área da agência envolvida; Data/Hora; Tempo de descoberta; Seja relações exteriores; Instituições relacionadas ao exterior; Descrição; Estado; Nó atual; Adiar ou não; Horário de término; Dias de extensão; Adiar área de agência de organização; Repórter; Tempo do repórter; Responsável pelo processamento; tempo de processamento; Operação
**Declaração de arbitragem** `serviceQualityIndex/arbitrationApply`
- F (campos): Consulte; Pesquisar e consultar
- B alteram: Salvar
- Abas: Trajetória logística; Informações básicas; Detalhes do pacote problemático; Detalhes de pacote retornado e transferido
**Gerenciamento de conclusão > Consulta sobre a conclusão do sistema** `serviceQualityIndex/endQuery`
- F: Tipo de horário; Tipo de finalização; Status de ativação; Origem de dados; Marca de assinatura; Status de arbitragem; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Tipo de arbitragem de nível 1; Tipo de arbitragem de nível 2; Base responsável; Estação responsável para transferir ordem; Excede 180 dias?; Nome da filial; Origem do Pedido; Nome do cliente; Pagamento ou não
- C: Número da Remessa; Encomenda No.; Excede 180 dias?; Tipo de finalização; Data de finalização; Pagamento ou não; Regional; Código da Regional; Nome da filial; Código da base; Origem de dados; Marca de assinatura; Horário da entrega; Frete total; Valor Mercadoria; Status de ativação; Tempo de vigência; Tempo de digitação; Hora de envio; Origem do Pedido; Nome do cliente; Remetente; Horário da última operação; Tipo da última operação; Operação mais recente; Tempo estimado de entrega; Status de arbitragem; Tipo de arbitragem de nível 1; Tipo de arbitragem de nível 2; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; resultado de tratamento; Base responsável; Estação responsável para transferir ordem; Número da solicitação (OA); Número do pedido (TOTVS); Data de pagamento; Operação
**Gerenciamento de configuração básica > Configuração de tipo** `serviceQualityIndex/typeConfig`
- F: Nome do tipo primário; Nome de tipo de nível II; Exibir no VIP?
- C: Nome do tipo primário; Código de tipo primário; Nome de tipo de nível II; Número de tipo de nível II; Ignorar feriado; Parte responsável pela transferência; Exibir no VIP?; Atribuir motorista; Número de lembretes; Eficiência de processamento(h); Tempo de processamento KWAI (h); Tempo de processamento VIP (h); Horário atualização de tempo; Modificado por; Estado; Operação
- B alteram: Adicionar
**Gerenciamento de configuração básica > Configuração do tipos de atendimento ao cliente** `serviceQualityIndex/customerTypeConfig`
- F: PDD pertencente; Número de atendimento ao cliente; Nome do atendimento ao cliente
- C: PDD pertencente; Nome do atendimento ao cliente; Número de atendimento ao cliente; Tipo de gestão; Horário atualização de tempo; Modificado por; Operação
- B alteram: Adicionar
**Gerenciamento de configuração básica > Configurações de tickets comum** `serviceQualityIndex/workOrderConfiguration`
- F: Nome de estação de processamento
- C: Nome de estação de processamento; Horário atualização de tempo; Modificado por; Operação
- B alteram: Adicionar
**Gerenciamento de configuração básica > Parametrização CC/IM** `serviceQualityIndex/callCenterConfig`
- F: PDD pertencente; Nome do atendimento ao cliente; Função; Horário de criação
- C: PDD pertencente; Nome do atendimento ao cliente; Número de atendimento ao cliente; Função; Ativação de conta; Carreira; Conjunto de habilidades da Hyunmi; Extensão número; Chamadas de saída ou não; Horário atualização de tempo; Modificado por; Operação
- B alteram: Adicionar
**Gerenciamento de ordem de serviço > Gerenciamento de ticket comum** `serviceQualityIndex/ordinaryOrder`
- F: Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; se existe lembrete; Envio Plataforma; Status de Chamado; Status do motorista externo; Nível de emergência; Estação de registro; Estação de aceitação; status de atendimento; Estado de atualização; Fonte de ordem de trabalho; Grupo de digitação; Lidar com estação de fixar responsabilidade; Receptor; Estação responsável para transferir ordem; N° pedido do cliente; Área de agência pertencente; canal; Satisfação do Cliente; Tipo de produto; Status de notificação; Fonte dos dados do ticket
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Fonte dos dados do ticket; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Envio Plataforma; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Se fechado dentro do prazo; Status do motorista externo; Nome da estação de aceitação original; Fonte de ordem de trabalho; Estação responsável para transferir ordem; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; Motorista responsável; resultado de tratamento; Estação de registro; Grupo de digitação; Lidar com estação de fixar responsabilidade; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato; canal; Telefone do destinatário; CEP de destinatário; Hora de envio; Satisfação do Cliente; Descrição do Feedback do Cliente; Status de notificação; Resultado da Resposta do Consumidor; Operação
- B: Motorista atribuído
- B alteram: Distribuir atendimento ao cliente; Distribuir estação
- Abas: Gestão de distribuição; Gestão de digitação
**Gerenciamento de ordem de serviço > Gerenciamento de tickets de ressarcimento** `serviceQualityIndex/compensateOrder`
- F: Tempo de início de registro; Tempo de término de registro; Número da Remessa; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Envio Plataforma; Status de Chamado; Nível de emergência; status de atendimento; Estação de registro; Estação responsável 1; Estação responsável 2; Estação de aceitação; Estado de atualização; N° pedido do cliente; Fonte de ordem de trabalho; Grupo de digitação; Satisfação do Cliente; Tipo de produto
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Envio Plataforma; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Fonte de ordem de trabalho; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; resultado de tratamento; Estação de registro; Grupo de digitação; Base responsável; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato; canal; Telefone do destinatário; CEP de destinatário; Hora de envio; Satisfação do Cliente; Descrição do Feedback do Cliente; Operação
- B alteram: Distribuir ordem de serviço
- Abas: Gestão de distribuição; Gestão de digitação
**Gerenciamento de ordem de serviço > Processamento de tickets comum** `serviceQualityIndex/ordinaryHandle`
- F: Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; se existe lembrete; Nível de emergência; status de atendimento; Status do motorista externo; Estado de atualização; Estação de registro; Estação de aceitação; Fonte de ordem de trabalho; Grupo de digitação; Área de agência pertencente; N° pedido do cliente; Tipo de produto; Fonte dos dados do ticket
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Fonte dos dados do ticket; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Status do motorista externo; Nome da estação de aceitação original; Fonte de ordem de trabalho; Estação responsável para transferir ordem; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; Motorista responsável; resultado de tratamento; Estação de registro; Grupo de digitação; Lidar com estação de fixar responsabilidade; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato; canal; Telefone do destinatário; CEP de destinatário; Hora de envio; Operação
- Abas: A ser processado0; Processando0; processado0
**Gerenciamento de ordem de serviço > Recorde de problemas** `serviceQualityIndex/problemRecord`
- F: Tempo de início de registro; Tempo de término de registro; Número da Remessa; Origem do Pedido; Tipo de item problemático nível 1; Estação de registro; Tipo de item problemático nível 2; Nível de emergência; Registrante; Grupo de digitação; N° pedido do cliente
- C: Problema No.; Número da Remessa; N° pedido do cliente; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Nível de emergência; Estação de registro; Registrante; Grupo de digitação; Data de processamento de retorno; Manipulador final; Tipo de contato; canal; Telefone do destinatário; CEP de destinatário; Hora de envio; Operação
**Gerenciamento de ordem de serviço > Registro de pedido** `serviceQualityIndex/recordSheet`
- F (campos): Consulte; Por favor, insira; Digite conteúdo; Selecione; Por favor, insira o CEP; Por favor, insira o endereço detalhado
- B: Download modelo
- B alteram: Importação em lote; Revisão da importação; Salvar
- Abas: Trajetória logística; Ordem de trabalho / reclamação; Detalhes do pacote problemático; Ordem de trabalho de arbitragem; Informações básicas
**Gerenciamento de tipo anormal** `serviceQualityIndex/abnormalType`
- F: Tipo de ocorrência; Cenário de anomalia
- C: Tipo de ocorrência; Nome de cena; Nível; Descrição de nível; Notificado por; Criado por; Horário de criação; Atualizador; Data e hora da atualização; Operação
- B alteram: Adicionar; Editar; Excluir
**Gestão de Pacote Problemático > Configuração de Pacotes Problemáticos** `serviceQualityIndex/configurationOfProblem`
- F: Nome do tipo primário; Nome de tipo de nível II; Ativar/Desativar; Se tem que responder; Resposta automática ativada?; Destinatário padrão; Fechar automaticamente após assinatura
- C: Nome do tipo primário; Código de tipo primário; Nome de tipo de nível II; Código de tipo de nível II; Ativar/Desativar; Resposta automática ativada?; Destinatário padrão; Fechar automaticamente após assinatura; Interceptar tarefa do entregador; Tarefa de encerramento do entregador; Motivo do retorno de anormalidade; Horário atualização de tempo; Modificado por; Operação
**Gestão de Pacote Problemático > Consulta de Pacote Problemático** `serviceQualityIndex/problemPieceQuery`
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Se tem que responder; Estado de pacote problemático; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Registrante; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- B: Exportar tudo; Responder em lote; Copiar número de carta de porte; Peças de resíduos de trânsito
- B alteram: Registro de Pacotes Problemáticos
- Abas: Consulta de Pacotes Problemáticos; Consulta de pacote problemático recebido; Todos os pacotes problemáticos; Parte registrada registrou; Parte registrada respondeu; Destinatário respondeu; Acabado
**Gestão de Pacote Problemático > Monitoramento de pacote problemática** `serviceQualityIndex/problemPieceQueryCenter`
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Estação de registro; Estação de recebimento; Nome do Cliente; N° pedido do cliente; Origem do Pedido; Região de registro
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Área de Recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Registrante; Estação de registro; Região de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Região do remetente; Base de entrega; Área de Entrega; Marca de assinatura; Horário da entrega; Origem do Pedido; Data de finalização; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- B: Exportar tudo; Copiar número de carta de porte; Peças de resíduos de trânsito
- Abas: Monitoramento de pacotes problemáticos registrados; Recebimento de Pacotes Problemáticos; Monitoramento do número da embalagem; Todos os pacotes problemáticos; Parte registrada registrou; Parte registrada respondeu; Destinatário respondeu; Acabado
**Gestão de Pacote Problemático > Registro de Pacote Problemático** `serviceQualityIndex/batchProblem`
- F: Número de pedido JMS Número da saca; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Motivos dos pacotes problemáticos; Anexo de pacote problemático: (Até 10 imagens em formato png,jpeg,jpg, máximo de 5MB por i; Vídeo de pacote problemático: (suporta um máx de 3 vídeos em formato mp4, cada um com até
- B: Download modelo; Redefinir
- B alteram: Importação em lote; Revisão da importação; Entregar e adicionar próximo item; Enviar
**Gestão de pedidos com falta de informação** `serviceQualityIndex/headlessExpress`
- F: Nº Registro CNH; Estação de registro; Estado; Data de início de registro; Data de término de registro; Modelo de material; Tipo de Pacote; Tipo de produto; Nome de item interno; Peso de pacote(kg); Fase de Descoberta; Matrícula de veículo de descarga; Última parada; 疑似状态; Local de Saída Suspeito; 疑似匹配结果; 疑似单号
- B: Detalhes; Para reclamar
- Abas: Anúncio de pacote não reclamado; Registrei; Reivindiquei; Monitoramento de pacote não reclamado; Consulta de Envio Problemático
**Minha declaração** `serviceQualityIndex/arbitrationMyApply`
- F: Tipo de horário; Horário de início; Horário de término; Número de declaração; Número da Remessa; Tipo de anomalia primária; Tipo de anomalia secundária; Status de arbitragem; Base remetente; Regional Remetente; Origem da Solicitação; Regional de declaração; Base responsável; Regional responsável; Status de resposta da parte responsável; Origem do Pedido; Nome do cliente; Tipo de produto
- C: Número de declaração; Número da Remessa; Tipo de produto; Tipo de anomalia primária; Tipo de anomalia secundária; Status de arbitragem; Base remetente; Regional Remetente; Origem da Solicitação; Regional de declaração; Declarante; Dias de atraso; Data de declaração; Base reclamada; Data de aceitação da arbitragem; Data de decisão de arbitragem; Base responsável; Regional responsável; Base de aceitação de responsabilidade; Data de edição da arbitragem; Data de distribuição da contestação; Data de decisão da contestação; Data de processamento de retorno; Data de fechamento; Processador de arbitragem; Valor do item; Conteúdo do pacote; Descrição de anomalia; Fonte; Origem do Pedido; Nome do cliente; Código do cliente; Hora de envio; Horário de coleta; Horário de Previsão de Entrega SLA Cadeia; Responsável pela entrega; Horário da entrega; Peso cobrável; Tempo restante de processamento; Data de retorno; Operação
- B: Copiar número de carta de porte; Download modelo
- B alteram: Importação em lote; Revisão da importação
**Minha responsabilidade** `serviceQualityIndex/arbitrationMyDuty`
- F: Tipo de horário; Horário de início; Horário de término; Número de declaração; Número da Remessa; Tipo de anomalia primária; Tipo de anomalia secundária; Status de arbitragem; Base remetente; Regional Remetente; Origem da Solicitação; Regional de declaração; Base responsável; Regional responsável; Status de reconhecimento da parte responsável; Status de resposta da parte responsável; Origem do Pedido; Nome do cliente; Tipo de produto
- C: Número de declaração; Número da Remessa; Tipo de produto; Tipo de anomalia primária; Tipo de anomalia secundária; Status de arbitragem; Base remetente; Regional Remetente; Origem da Solicitação; Regional de declaração; Declarante; Dias de atraso; Data de declaração; Base reclamada; Data de aceitação da arbitragem; Data de decisão de arbitragem; Base responsável; Regional responsável; Base de aceitação de responsabilidade; Data de distribuição da contestação; Data de decisão da contestação; Data de processamento de retorno; Data de fechamento; Valor da arbitragem; Processador de arbitragem; Valor do item; Conteúdo do pacote; Descrição de anomalia; Fonte; Origem do Pedido; Nome do cliente; Código do cliente; Hora de envio; Horário de coleta; Horário de Previsão de Entrega SLA Cadeia; Responsável pela entrega; Horário da entrega; Peso cobrável; Tempo restante de processamento; Data de retorno; Operação
- B: Aceitação de responsabilidades em lote; Copiar número de carta de porte
**Painel de dados de ordens de serviço da plataforma** `serviceQualityIndex/platOrderBoard`
- F: Intervalo de tempo do indicador; Área de agência pertencente; PDD pertencente
- B: Layout Personalizado
- B alteram: Adicionar indicador; Editar Descrição do Indicador
- Abas: Dashboard
**Painel de e-mail** `serviceQualityIndex/servicequalityMail`
- F: Tipo de horário; E-mail do remetente; E-mail de destinatário; Assunto do e-mail
- B alteram: Distribuir
**Rastreamento de anormalia** `serviceQualityIndex/abnormalTrack`
- F: Anomalia No.; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia; Estações envolvidas; Área da agência envolvida; Seja relações exteriores; Estado; Pontos de venda diferidos
- C: Anomalia No.; Título de anomalia; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia; Nível; Número de pontos de venda envolvidos; Violação da unidade de contrato de construção; Violação da área do agente do contrato de construção; Área da agência envolvida; Data/Hora; Tempo de descoberta; Seja relações exteriores; Instituições relacionadas ao exterior; Descrição; Estado; Nó atual; Adiar ou não; Horário de término; Dias de extensão; Adiar área de agência de organização; Repórter; Tempo do repórter; Responsável pelo processamento; tempo de processamento; Operação
- B alteram: Adicionar
**Relatório de e-mail** `serviceQualityIndex/emailReport`
- F: Tipo de horário; Estado; canal; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Responsável; Responsável pela base; Regional de indenização; Origem do Pedido; E-mail do destinatário; E-mail do remetente; Assunto do e-mail; Respondido em 24h
- C: Chave CT-e; Assunto do e-mail; E-mail do remetente; E-mail do destinatário; Estado; Respondido em 24h; Responsável; Responsável pela base; Tipo; canal; Número da Remessa; N° pedido do cliente; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Conclusão; Número da fatura; Mês de indenização; Regional de indenização; Data e hora do agendamento; Tempo de receber; Horário de retirada; Horário de distribuição; Tempo de resposta; data de registro; Atualizador; Data e hora da atualização; Operação
- B alteram: Distribuir
**Relatório de exceções** `serviceQualityIndex/abnomalReport`
- F: Anomalia No.; Estações envolvidas; Área da agência envolvida; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia
- C: Anomalia No.; Número de pontos de venda envolvidos; Violação da unidade de contrato de construção; Violação da área do agente do contrato de construção; Estações envolvidas; Área da agência envolvida; Propriedade de estação; Cidade; Distrito / Condado; Tipo de ocorrência; Tipo de entrada e saída; Cenário de anomalia; Tempo do repórter; Data/Hora; Horário de término; Dias de extensão
**Relatório de PNR** `serviceQualityIndex/brazilsigninReport`
- F: data de registro; Número da Remessa; Número do ticket; Origem do Pedido; Condições de julgamento; Canal de reclamação; Tipo de ordem de trabalho de nível 1; Tipo secundário de ordem de serviço; Tipo de produto
- C: data de registro; Número da Remessa; Tipo de produto; Número do ticket; Origem do Pedido; Data de vigência; Condições de julgamento; Canal de reclamação; Tipo de ordem de trabalho de nível 1; Tipo secundário de ordem de serviço; Distrito destinatário; UF Destino; Base de entrega; Responsável pela entrega; Horário da entrega
**Relatório de recebimento de reclamação** `serviceQualityIndex/brazilcomplaintReport`
- F: data de registro; Número da Remessa; Número do ticket; Origem do Pedido; canal; Tipo de ordem de trabalho de nível 1; Tipo secundário de ordem de serviço; Tipo de produto
- C: Número da Remessa; Tipo de produto; Número do ticket; Origem do Pedido; canal; Tipo de ordem de trabalho de nível 1; Tipo secundário de ordem de serviço; Distrito destinatário; UF Destino; Base de entrega; Responsável pela entrega; Horário da entrega; Operação
**Relatório de Taxa de Avaria** `serviceQualityIndex/damageRate`
- F: Tipo de organização; Pedidos principais/filhos; Nome SC
- C: Data considerada; Regional; Base; Qtd processada total; Total de pacotes avariados; Taxa total de avarias; Valor total de avarias; Embalagem/dimensões não conformes com o padrão de volumes; Total de tickets danificados em arbitragem; Arbitragem - Reclamações e indenizações; Arbitragem - Avarias; Taxa de Avaria; Valor avariado; Acumulado mensal - Qtd pedidos avariados; Acumulado mensal - Taxa de avaria; Acumulado mensal - Valor avariado; Total mensal de volumes com embalagem/dimensões fora do padrão; Total mensal de volumes avariados; Taxa total de avarias acumulada no mês; Valor total de avarias acumulado no mês
- B: Ajuda
- Abas: Resumo; Detalhes
**Relatório de Taxa de Extravio** `serviceQualityIndex/lossRate`
- F: Tipo de organização; Pedidos principais/filhos; Nome da filial
- C: Data considerada; Regional; Base; Qtd processada total; Qtd de pedidos extraviados; Taxa de Extravio; Valor extraviado; Unidade de extravio; Tipo de extravio; Etapas de extravio; CD/DC; SC; Fora do Prazo SLA; Extravio Real; Extravio durante a coleta; Extravio durante a transferência; Extravio no Last Mile; Qtd processada SC; Extravio no SC; Transferência SC-SC; Transferência SC-DC/CD; Transferência DC/CD-SC; Extravio na base; Extravio em rota de entrega; Assinado, mas não recebido
- B: Ajuda
- Abas: Resumo; Detalhes
**Ticket da Plataforma > Gestão de Tickets da Plataforma** `platformticketIndex/projectWorkOrderManages`
- F: Número da Remessa; Número do ticket; Canal do Ticket; Tipo primário; Tipo secundário; status de atendimento; se existe lembrete; Status de Chamado; Estação de aceitação; Base responsável; Resultado da revisão; Cliente KA; Origem do ticket na plataforma; Concluído dentro do prazo; Possui responsabilidade; Etapa do transporte no momento do contato; Se foi tratado pela base; Status da devolução no momento do contato; Se o ticket foi escalado; Distrito de Agência ao qual pertence a unidade de atendimento; Envio Plataforma
**Ticket da Plataforma > Tratamento de Tickets da Plataforma** `platformticketIndex/projectWorkOrderProcessings`
- F: Número da Remessa; Número do ticket; Canal do Ticket; Tipo primário; Tipo secundário; status de atendimento; se existe lembrete; Status de Chamado; Estação de aceitação; Base responsável; Resultado da revisão; Cliente KA; Origem do ticket na plataforma; Concluído dentro do prazo; Possui responsabilidade; Envio Plataforma
### Serviços Integrados
**Estatisticas de dados > Detalhe de saída de armazém** `integratedServicesIndex/NewRepertoryDetailed`
- F: Remessa; Nome da filial; Nome de material; Tipo de armazenamento; Método de armazenamento; Tempo de início de entrada e saída; Tempo de término de entrada e saída
- C: Encomenda No. de entrada e saída; Estação de entrada e saída; Nome de material; Quantiade de entrada e saída; Unidade; Número do pedido de logística; Número de carta de porte inicial; Número de carta de porte de término; Tipo de armazenamento; Método de armazenamento; Matriz da pessoa de armazenamento; Nome da pessoa de armazenamento; Tempo de entrada e saída
**Estatisticas de dados > Relatório de compra de materiais** `integratedServicesIndex/NewMaterialPurchaseList`
- F: Nome da filial; Encomenda No.; Nome de material; Horário de início; Horário de término
- C: Estação de aplicação de compra; Regional; Franqueado; Encomenda No.; Nome de material; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Preço unitário de aplicação de compra; Qtd de aplicação de compra; Valor de aplicação de compra; Status; Tempo de encomenda
**Estatisticas de dados > Relatório de entrada de materiais em armazém** `integratedServicesIndex/NewMaterialsputstorage`
- F: Estação de entrada; Nome de material; Data de início; Data de término
- C: Filial da operação; Regional; Franqueado; Nome de material; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Qtd de entrada
- Abas: Relatório de entrada de materiais em armazém
**Estatisticas de dados > Relatório de Inventário de Materiais** `integratedServicesIndex/NewMaterielStorage`
- F: Nome da filial; Nome de material; Mês incial; Mês final
- C: Nome da filial; Regional; Franqueado; Código de material; Nome de material; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Inventário real; Qtd de estoque; Limite inferior de estoque; Número mensal de itens que entram no armazém; Número mensal de itens que saem do armazém
**Gestão de Compras > Requisição de compra** `integratedServicesIndex/NewPurchasingRequest`
- F: Encomenda No.; Estação de compra; Nome de material; Nome de fornecedor; Categoria de material; Subcategoria de material; Status; Status da revisão; Tempo de início da compra; Tempo de término da compra
- C: Encomenda No.; Tipo de compra; Data de compra; PDD Criado; Estação de compra; Armazém de recebimento; Nome de material; Nome de fornecedor; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Preços de compra; Quantidade de compra; Preço unitário sem impostos; Valor da compra; Valor sem impostos; Status; Modo de compra; Status da revisão; Operação
- B: Pedido de compras unificadas; Entregar em lote
**Gestão de Estoque > Confirmação recebimento de carga** `integratedServicesIndex/NewReceivingManagement`
- F: Encomenda No.; Estação de recebimento; Nome de material; Estado de recebimento; Tempo de início do recibo; Tempo de término do recibo
- C: Encomenda No.; Estação de recebimento; Armazém de recebimento; Estação de saída; Armzém de saída; Horário de criação; Nome de material; fornecedor; Número total de ordens de recebimento; Quantidade recebida; Número dos não recebidos; Unidades de Medida; Preço unitário; Valor; Estado de recebimento; Observações; Operação
- Abas: Tarefa de recebimento
**Gestão de Estoque > Detalhes da atualização do estoque** `integratedServicesIndex/StockUpdateDetails`
- F: Nome da filial; Nome de material; Horário de início; Horário de término
- C: Nome da filial; Tipo de negócio; Código de material; Nome de material; Quantidade de atualizações; Estoque atual; Atualizador; Data e hora da atualização
**Gestão de Estoque > Gestão de entrada galpão** `integratedServicesIndex/NewStockManagement`
- F: Ordem No. de entrada; Estação de entrada; Armazém que entrou; Nome de material; Horário de início; Horário de término; Tipo de ordem de entrada
- C: Ordem No. de entrada; Encomenda No.; Estação de entrada; Armazém que entrou; Nome de material; fornecedor; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Qtd de entrada; Número de carta de porte inicial; Número de carta de porte de término; Preço unitário; Valor; Horário de criação; Tipo de ordem de entrada; Observações; Operação
- B: Criar entrada em armazém
**Gestão de Estoque > Gestão de saída galpão** `integratedServicesIndex/NewWarehouseManagement`
- F: Encomenda No.; Estação de saída; Armzém de saída; Estação de recebimento; Nome de material; Tipo de saída; Estado de ordem de saída; Horário de início; Horário de término
- C: Encomenda No.; Estação de saída; Armzém de saída; Estação de recebimento; Armazém de recebimento; Nome de material; fornecedor; Categoria de material; Subcategoria de material; Especificação de material; Unidades de Medida; Quantidade de encomendas; Preço unitário; Número de saídas do armazém; Número dos não estocados; Valor; Número de carta de porte inicial; Número de carta de porte de término; Tipo de saída; Estado de ordem de saída; Empresa de logística; Número do pedido de logística; Receptor; Tel de receber; Endereço da entrega; Horário de criação; Operação
- Abas: Tarefa de saída
**Gestão de Estoque > Meu inventário** `integratedServicesIndex/NewStoreInventory`
- F: Nome da filial; Nome de material
- C: Código de estoque; Nome da filial; Nome de material; Categoria de material; Subcategoria de material; Especificação de material; Qtd de estoque; Inventário; Limite inferior de estoque; Unidades de Medida; Operação
- Abas: Resumo de estoque
**Histórico WhatsApp ** `serviceQualityIndex/whatsappLog`
- F: Estado; Origem do Pedido; Nome da filial; Área de agência pertencente
- C: Data/Hora Envio TOTVS; Horário de término; ID da sessão; Estado; Número de celular; Número da Remessa; N° pedido do cliente; Origem do Pedido; Código do modelo; Nome de modelo; Recibo; Causa de falha; Fonte de Request; Número do ticket; Envio; Código da base; Nome da filial; Código da Regional; Nome da regional; Operação
**Impressão de etiqueta omissa** `integratedServicesIndex/Centerforplay`
- F: Número da Remessa; Código do cliente; N° pedido do cliente
- C: Número da Remessa; Origem do Pedido; Nome do cliente; Código do cliente; Marca de assinatura; Remetente; Celular remetente; Tel remetente; Endereço da origem; Destinatário; Celular destinatário; Telefone do destinatário; Endereço do destinatário; Conteúdo do pacote; Número de impressões
- B alteram: Imprimir folha
**Impressão sem smartlabel** `integratedServicesIndex/ChangeOrderScan`
- F: Informação de Clientes
- C: Número de rastreio; Número da Remessa; Data e hora da impressão; Operação
- B: Impressão em lote
**Infos Básicas > Gestão de relacionamento de distribuição** `integratedServicesIndex/DistributionManagement`
- F: PDD pertencente; Nome da filial
- C: PDD pertencente; Armazém central preferido; Armazém central alternativo; Nome da filial; Observações; Operação
- B alteram: Adicionar
**Notificação dos negócios** `integratedServicesIndex/BusinessNotice`
- F: Título; Tipo de anúncio; Estado de publicação; Nível de leitura; Diretório de notificações; Se rolar tela; Push App; Estação de publicação; Publicado por; tempo de liberação
- C: Título; Tipo de anúncio; Estado de publicação; Diretório de notificações; Se rolar tela; Push App; Estação de publicação; Publicado por; tempo de liberação; Tempo offline; Número de leituras / pessoas; Horário de criação; Operação
**Notificação on-line** `integratedServicesIndex/ReleaseNotice`
- F: Título; Estado de publicação; Nível de leitura; Estação de publicação; Publicado por; tempo de liberação
- C: Título; Estado de publicação; Estação de publicação; Publicado por; tempo de liberação; Tempo offline; Número de leituras / pessoas; Horário de criação; Operação
**Painel de anúncios** `integratedServicesIndex/NoticeCard`
- F (campos): Consulte
- B: Mais
### Transporte
**Cadastro de vôo** `transportPlatformIndex/flightManagement`
- F: Nome da linha; Aeroporto de origem; Aeroporto de destino; Companhia aérea; SC Origem; centro de transbordo de Destino; Estado
- C: Nome da linha; Aeroporto de origem; Aeroporto de destino; Tempo de partida planejada; Tempo de pouso planejado; Quantidade de dias de travessia; SC Origem; centro de transbordo de Destino; Horário; Companhia aérea; Data de vigência; Data expirada; Estado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar; Importar; Baixar modelo de importação
**Dados de monitoramento > Consulta de Viagens** `transportPlatformIndex/monitoringSearch`
- F: Número da tarefa; Nome da transportadora; Ponto de parada; Nome da tarefa; Status da tarefa; Nome da rota de referência; Eixo; Atributos do negócio; Modo de operação; Placa do veículo; Unidade de origem; Unidade de destino; Turno de partida; Atributo da rota; Tempo de partida começa; Sazonais; Tempo de partida termina
- C: Número da tarefa; Nome da tarefa; Status da tarefa; Atributos do negócio; Sazonais; Quantidade de MDF-e; Placa do veículo; Km Google; Eixo; Tipo de Eixo; Eixo 2; Tipo do Eixo 2; Eixo 3; Tipo de Eixo 3; Número de " Pedido mãe"; Unidade de origem; Unidade de destino; Turno de partida; Placa do semirreboque; Atributo da rota; Motorista; Celular do condutor; Nome da rota de referência; Hora normal de partida; CHECK-IN; Hora de saída real; Hora normal de chegada; Tempo real de chegada; Tempo de lacre; Tempo de deslacre; Nome da transportadora; Tipo de horas extras; Razão de horas extras; Operação
- B: Logs de exportação
**Dados de monitoramento > Declaração de tempo de transporte do tronco Novo** `transportPlatformIndex/mainLineTransTime`
- F: Tipo estatístico; Nome da regional; Tipo de pontualidade; A data de partida planejada começa; A data de partida planejada termina
- C: Código da Regional; Nome da regional; Total de atraso na partida; Total de partida; Taxa de saída no prazo; QTD de atraso na partida; QTD partida
- B: Logs de exportação
- Abas: Tabela geral; Detalhes
**Dados de monitoramento > Relatório de remoção de lacre do veículo** `transportPlatformIndex/unsealVehicleReport`
- F: Tipo de tarefa; Número da tarefa; Número do lacre; Número de desbloqueio de assinatura; Horário de partida; Local de lacre; Local de remoção do lacre; Tipo de relatório de anomalias
- C: Número da tarefa; Local de lacre; Quantidade de lacres aplicados; Número do lacre; Foto do fechamento do veículo; Responsável pelo lacre; Local de remoção do lacre; Quantidade de lacres removidos; Número de desbloqueio de assinatura; Responsável pela remoção do lacre do veículo; Lacres não aplicados; Lacres não removidos; Total de lacres com anomalias; Foto do desbloqueio do veículo; Tipo de relatório de anomalias; Observações
- B: Logs de exportação; Responsável pela configuração da agência; Ajuda
- Abas: Tabela geral; Detalhes
**Dados de monitoramento de mini > Rastreamento de tarefas de mini** `transportPlatformIndex/miniBranchTaskTrackSearch`
- F: Número da tarefa; Hora de saída planejada; Hora de saída real; Status da tarefa; Atributos do negócio; Tipo de parada; Nome da tarefa; Filial/Regional de Origem; Nome da rota; Unidade de origem da partida; Município de Destino; Placa do veículo
- C: Tarefa de transporte No.; Status da tarefa; Atributos do negócio; Nome da tarefa; Tipo de transportador; Abreviatura de transportador; Nome da rota; Tipo de parada; Unidade de origem da partida; Código de estação de partida; Cidade de chegada do veículo; Código da cidade de chegada do veículo; Hora de saída planejada; Hora de saída real; Horário do bipe de carregamento para expedição; Horário de check-out do codutor; Previsão de chegada; Hora estimada de chegada na cidade de destino; Tempo real de chegada; Horário de check-in do codutor; Placa do veículo; Número de " Pedido mãe"; Tipo de veículo utilizado; Modelo planejado do veículo; Motorista; Telefone de contato no veículo; Distância (KM); Velocidade (Km/h); Tempo total (min); Filial/Regional de Origem; Horário de criação; Criado por; Operação
- B: Logs de exportação
**Dados operacionais > Check-in Condutor** `transportPlatformIndex/driverSign`
- F: ID VIAGEM; Tipo de check-in; Celular do condutor; Tempo de início de assinatura; Tempo de término de assinatura; Área de agência pertencente
- C: Tipo de check-in; ID VIAGEM; Nome da tarefa; Placa do veículo; Nº de parada; Nome da filial; Horário do check-in; longitude; Latitude; Celular do condutor; WeChat OPENID; Equipamento No.; Versão do APP; Dispositivo do primeiro login; Criado por; Horário de criação; Fonte; Foto do registro de ponto
- B: Logs de exportação; Visualizar
**Dados operacionais > Check-in de exceção do motorista** `transportPlatformIndex/signedException`
- F: ID VIAGEM; Tipo de check-in; Nome da tarefa; Celular do condutor; Tempo de início de assinatura; Tempo de término de assinatura
- C: Tipo de check-in; ID VIAGEM; Nome da tarefa; Horário do check-in; Placa do veículo; Longitude do check-in; Latitude do check-in; Celular do condutor; Base mais próximo da viagem para check-in; Ponto de parada ao qual a base pertence; Longitude da base; Latitude da base; Endereço da base; Raio da cerca (KM); Distância do ponto de check-in ao local; Motivos da anomalia
- B: Logs de exportação
**Detalhes de pontualidade do transporte de linha secundária Relatório** `transportPlatformIndex/blTransportAgingAnalyse`
- F: Número da tarefa; Nome da tarefa; Nome da transportadora; Unidade de origem da partida; Unidade de destino; Status da tarefa; Saída do dia; Modo de operação; Placa do veículo; Filial partida; Filial chegada; Horário inicial previsto de partida; Horário final previsto de partida
- C: Número da tarefa; Status da tarefa; Nome da linha (nome da tarefa); Rota; Seção da estrada; Se Houver Paradas; Ordem das paradas; Atributos do negócio; Saída do dia; Modo de operação; Quilometragem; Placa do veículo; Modelo do veículo; Nome completo do transportador; Abreviatura de transportador; Tipo de transportador; Filial partida; Código da área do agente de partida; Filial chegada; Código da Regional de entrega de veículos; Unidade de origem da partida; Código de estação de partida; Unidade de destino; Código de estação de chegada; hora de lacre; Tempo de partida planejada; Horário real de partida; Tempo real de atraso de saida; Status saida; Tempo de atraso de saida; Tipo de atraso de saida; Horário previsto de chegada; Tempo real de chegada; Status chegada; Tempo real de atraso de chegada; Tipo de atraso de chegada; Ttime planejado; Ttime real; Status ttime; Tempo real de atraso ttime; Tipo de atraso de ttime; Tempo de atraso de parada; Carga nominal
- B: Logs de exportação
**Detalhes do pedido** `transportPlatformIndex/flightQuantityStatistics`
- F: Data do relatório de remessa; SC Origem; centro de transbordo de Destino; Regional Origem; Regional Destino; Data de criação do número de reserva; Hora de término da criação do número de reserva
- C: Data do relatório de remessa; Reserva No,; Quantidade; Volume de entrega em trânsito; Número de remessas no aeroporto; Peso de envio do aeroporto; Qtdd retirada; Peso da retirada; Número principal pedido pai; Número de transferências; Peso de transferência; Aeroporto de origem; Aeroporto de destino; SC Origem; centro de transbordo de Destino; Regional Origem; Regional Destino
- Abas: Resumo; Detalhes
**Gerenciamento de Exceções** `transportPlatformIndex/branchLineException`
- F: Número da tarefa; Nome da rota de referência; Nome da tarefa; Nome da transportadora; Unidade de origem da partida; Unidade de destino; Status da tarefa; Atributos do negócio; Tipo de ocorrência; Data de criação do lote; Data de fechamento do lote
- C: Número da tarefa; Nome da tarefa; Nome da rota de referência; Nome da transportadora; Status da tarefa; Atributos do negócio; Tipo de ocorrência; Unidade de origem da partida; Unidade de destino; Tempo de partida planejada; Horário real de partida; Horário planejado de chegada; Horário real de chegada; Tempo de execução programado; Tempo deccorido da viagem; Horário de início da ocorrência; Horário de término da ocorrência; Horário de criação; Criado por; Data e hora da atualização; Operação
- B: Logs de exportação
- B alteram: Adicionar
**Gestão de Bases > Gerenciamento de informações de aeroporto** `transportPlatformIndex/airportManagement`
- F: Código de três caracteres; Nome do aeroporto
- C: Nome do aeroporto; Código de três caracteres; Código de quatro caracteres; Cidade; Tempo de operação do aeroporto de partida (min); Tempo de operação do aeroporto de entrada (min); Centro de transbordo coberto pelo aeroporto; Distância do centro de transferência até o aeroporto (km); Duração do Short Feeder (min); Tempo de operação do centro (min); Observações; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar
**Gestão de Bases > Gestão de infos da base** `transportPlatformIndex/networkManagement`
- F: Abreviatura de estação; Nome da filial; Área de agência pertencente; Status de ativação; Tipo de estação
- C: Código da base; Abreviatura de estação; Nome da filial; Modelo de negócio; Tipo de estação; Seu centro financeiro; Status de ativação; Sua cidade; Área; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
**Gestão de ID viagem** `transportPlatformIndex/bookingManagement`
- F: Reserva No,; Status do número de reserva; Estado obsoleto; Regional Origem; Regional Destino; Município de Origem; Município de Destino; SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Data de criação do número de reserva; Hora de término da criação do número de reserva
- C: Reserva No,; Status do número de reserva; Estado obsoleto; Motivo da invalidação; Regional Origem; Regional Destino; Município de Origem; Município de Destino; SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Saída do dia; fornecedor; Peso reservado; Qtdd reservado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar; Imprimir pedido de tarefas
**Gestão de Mini Tarefas Secundárias** `transportPlatformIndex/miniBranchTask`
- F: Número da tarefa; Nome da tarefa; Atributos do negócio; Tipo de parada; Nome da rota de referência; Modo de operação; Unidade de origem; Município de Destino; Estado de destino da cidade; Placa do veículo; Hora de partida planejada iniciada; Fim do horário planejado de partida; Início do horário planejado de saída; Status da tarefa; Final do horário planejado de saída
- C: Status da tarefa; Atributos do negócio; Número da tarefa; Nome da tarefa; Nome da rota de referência; Tipo de parada; Modo de operação; Ponto de origem; Município de Destino; Estado de destino da cidade; Horário previsto de saída; Horário previsto de chegada; Placa do veículo; Distância (KM); Velocidade (Km/h); Tempo total (HH: MM); Status de auditoria de presença; Horário de criação; Criado por; Horário da modificação; Modificado por; Operação
- B: Cancelado agendamento; Em Transito; Conclusão forçada; Programação em lote; Ajuda
- B alteram: Adicionar; Imprimir pedido de tarefas
**Gestão de Monitoramento MDF-e** `transportPlatformIndex/MDFeManagement`
- C: Regional; Qtd MDFe não encerrado; 0<T<=6; 6<T<=12; 12<T<=18; 18<T
- Abas: Resumo; Detalhes
**gestão de motoristas e veículos > Cadastro de motoristas de linha principal** `transportPlatformIndex/mainLineDriver`
- F: Nome e Sobrenome CNH; Número de celular do motorista; Perfil securitário motorista; Dias restantes de validade - perfil securitário motorista; Tempo de início da criação; Tempo de fim da criação; Número da sua estação; Ativado/destativado; Transportadora; CPF
- C: Nome e Sobrenome CNH; Celular do condutor; Status perfil securitário motorista; CPF; Período de validade - perfil securitário motorista; Transportadora; Nome da sua estação; Número da sua estação; Ativado/destativado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação; Pesquisa perfil securitário motorista; Alteração de PDD
- B alteram: Adicionar; Adicionar informações do cadastro
**gestão de motoristas e veículos > Cadastro de motoristas de linha secundária** `transportPlatformIndex/branchLineDriver`
- F: PDD pertencente; Nome e Sobrenome CNH; Número de celular do motorista; Perfil securitário motorista; Dias restantes de validade - perfil securitário motorista; Ativado/destativado; Transportadora; CPF
- C: Nome e Sobrenome CNH; Celular do condutor; Número da sua estação; Nome da sua estação; Status perfil securitário motorista; CPF; Período de validade - perfil securitário motorista; Transportadora; Ativado/destativado; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação; Pesquisa perfil securitário motorista; Alteração de PDD
- B alteram: Adicionar
**gestão de motoristas e veículos > Cadastro de veículo da linha principal** `transportPlatformIndex/cartMain`
- F: Status; Placa do veículo; Nome completo do transportador; Tipo de veículo; Número da sua estação; Status do rastreador; Perfil securitário veículo; Titularidade do veículo; Dias restantes de validade - perfil securitário veículo; Tempo de início da criação; Tempo de fim da criação; Ativado/destativado
- C: Placa do veículo; Nome completo do transportador; Tipo de veículo; Titularidade do veículo; Cubagem do bau (m³); Modelo do veículo; Status; Ativado/destativado; Nome da sua estação; Número da sua estação; Perfil securitário veículo; Período de validade - perfil securitário veículo; Data de expiração do rastreador; Status do rastreador; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação; Pesquisa perfil securitário veículo; Pesquisa de rastreamento
- B alteram: Adicionar; Novo veículo logístico
**gestão de motoristas e veículos > Cadastro de veículos linha secundária** `transportPlatformIndex/branchLineCart`
- F: Status; Placa do veículo; Código do veículo; PDD pertencente; Transportadora; Status do rastreador; Perfil securitário veículo; Modelo do veículo; Tipo de veículo; Ativado/destativado; Dias restantes de validade - perfil securitário veículo
- C: PDD pertencente; Código do veículo; Placa do veículo; Transportadora; Tipo de veículo; Modelo do veículo; Cubagem do bau (m³); Status; Ativado/destativado; Perfil securitário veículo; Período de validade - perfil securitário veículo; Data de expiração do rastreador; Status do rastreador; Horário de criação; Criado por; Horário da modificação; Modificado por; Operação
- B: Logs de exportação; Pesquisa perfil securitário veículo
- B alteram: Adicionar
**gestão de motoristas e veículos > Gestão de Motoristas e Veículos de Última Milha** `transportPlatformIndex/terminalCart`
- F: Status; Placa do veículo; Código do veículo; PDD pertencente; Transportadora; Modelo do veículo; Perfil securitário veículo; Nome e Sobrenome CNH; Tipo de veículo; Ativado/destativado; CPF; Número de celular do motorista; Perfil securitário motorista; Dias restantes de validade - perfil securitário motorista; Dias restantes de validade - perfil securitário veículo
- B: Logs de exportação; Pesquisa perfil securitário veículo; Pesquisa perfil securitário motorista; Alterar estação
- B alteram: Adicionar; Importar; Ativar em lote; Desativar em lote
**gestão de motoristas e veículos > Nível de motoristas Lastmile** `transportPlatformIndex/driverLevel`
- F: Nível; Ativar ou não; Tempo de início da criação; Tempo de fim da criação
- C: Nível; Número mínimo de bilhetes a serem carregados em uma única viagem; Número máximo de bilhetes a serem carregados em uma única viagem; Valor máximo de carga permitido; Ativar ou não; Horário de criação; Criado por; Observações; Operação
- B alteram: Adicionar
**Gestão de Transportadores > Transportador de linha secundária** `transportPlatformIndex/branchLineCarrier`
- F: Código de trasportador; Nome da transportadora; Estado de transportador; Natureza de transportador; Natureza do negócio; Estado de validade de alvará
- C: Código de trasportador; Nome completo do transportador; Abreviatura de transportador; Tipo de transportador; Número de veículos próprios; Natureza de transportador; Natureza do negócio; Estado de transportador; Estado de abertura de conta; Estado de validade de alvará; Horário de criação; Criado por; PDD Criado; Horário da modificação; Modificado por; Operação
- B: Logs de exportação
- B alteram: Adicionar
**Gestão de Transportadores > Transportador de rede** `transportPlatformIndex/carrierNetwork`
- F: Nome completo do transportador; Natureza de transportador; Tipo de transportador; Estado; Informações de contato
- C: Nome completo do transportador; Abreviatura de transportador; Natureza de transportador; Código de Crédito Social Unificado; Âmbito de negócio; Tipo de transportador; Estado; Estado de abertura de conta; Criado por; Modificado por; Horário da modificação; Operação
- B: Logs de exportação
- B alteram: Adicionar
**Gestão de Transportadores > Transportadores temporários** `transportPlatformIndex/carrierTemporary`
- F: Nome completo do transportador; Natureza de transportador; Estado; Informações de contato
- C: Nome completo do transportador; Abreviatura de transportador; Natureza de transportador; Tipo de transportador; Estado; Estado de abertura de conta; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação
- B alteram: Adicionar
**Gestão de Viagens > Auditoria de violação da operadora** `transportPlatformIndex/carrierCheck`
- F: Número da tarefa; Número da infração; Cenário de notificação; Regional; Transportadora; Placa do veículo infrator; Tipo de infração; Status da aprovação; Hora da violação; Data do relatório
- C: Cenário de notificação; Número da infração; Número da tarefa; Nome da tarefa; Status da aprovação; Regional; Transportadora; Placa do veículo infrator; Contato do motorista; Tipo de infração; Hora da violação; Data do relatório; Valor da multa; Operação
- B: Logs de exportação
**Gestão de Viagens > Configuração de tipo de exceção** `transportPlatformIndex/exceptionTypeConfig`
- F: Tipo de ocorrência; Classificação; Status de ativação
- C: Tipo de ocorrência; Classificação; Adicionar ou editar o aplicativo do motorista opcional; Opcional para adicionar ou editar no Carrier Portal; JMS adicionar ou editar opcional; Se a redução de horas não é permitida ou não; Status de ativação; Observações; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação
**Gestão de Viagens > Gerenciamento de anomalia em trânsito** `transportPlatformIndex/taskExceptionManagement`
- F: Número da tarefa; Nome da rota de referência; Nome da tarefa; Nome da transportadora; Unidade de origem da partida; Unidade de destino; Tempo de duração da ocorrência; Status da tarefa; Atributos do negócio; Tipo de ocorrência em trânsito; Origem da ocorrência; Confirmar status; Taxa de pontualidade dos relatórios; Status do processamento; Avaliando status; Parte responsável pelo atraso; Cadastrar regional; Tipo de horário; Horário inicial da partida; Horário final da partida
- C: Número da tarefa; Nome da tarefa; Nome da rota de referência; Nome da transportadora; Abreviatura de transportador; Status da tarefa; Atributos do negócio; Tipo de ocorrência em trânsito; Status do processamento; Avaliando status; Parte responsável pelo atraso; Tipo de infração; Origem da ocorrência; Filial partida; Unidade de origem da partida; Filial chegada; Unidade de destino; Confirmar status; Taxa de pontualidade do relatório T (minutos); Horário de início da ocorrência; Horário de término da ocorrência; Tempo de duração (min); Tempo de partida planejada; Horário real de partida; Horário planejado de chegada; Horário real de chegada; Tempo de atraso; Cadastrar regional; Criado por; Horário de criação; Atualizador; Data e hora da atualização; Operação
**Gestão de Viagens > Gestão de ID Viagens** `transportPlatformIndex/dispatchTaskManagement`
- F: Número da tarefa; Nome da tarefa; Ponto de parada; Unidade de origem; Unidade de destino; Placa do veículo; Eixo; Status da revisão; Status da tarefa; Tempo de partida começa; Tempo de partida termina; Hora de chegada planejada começa; Hora de chegada planejada termina; Sazonais; Saída do dia; Nome da rota de referência; Atributos do negócio; Atributo da rota
- C: Numeração; Status da tarefa; Status da revisão; Atributos do negócio; Tipo de horas extras; Revisão Obs.; Número da tarefa; Nome da tarefa; Modo de operação; Saída do dia; Km Google; Modelo de cotação; pedágios; Atributo da rota; Sazonais; Nome da rota de referência; Imagem; Placa do veículo; Eixo; Tipo de Eixo; Eixo 2; Tipo do Eixo 2; Eixo 3; Tipo de Eixo 3; Placa do semirreboque; Eixos Veículo CRLV; Origem de veículo; Hora de partida planeja; Hora normal de chegada; Motorista; 2º motorista; Telefone de contato no veículo; Transportadora; Status de auditoria de presença; Criado por; Horário de criação; Atualizador; Data e hora da atualização; Operação
- B: Viagem finalizada; Viagem cancelada; Logs de exportação; Viagem recuperada; Ajuda
- B alteram: Imprimir pedido de tarefas
**Gestão de Viagens > Relatório de violação da operadora** `transportPlatformIndex/carrierExre`
- F: Número da tarefa; Número da infração; Transportadora; Cenário de notificação; Área de agência pertencente; Placa do veículo infrator; Tipo de infração; Status da aprovação; Hora da violação; Data do relatório
- C: Cenário de notificação; Número da infração; Número da tarefa; Nome da tarefa; Status da aprovação; Regional; Transportadora; Placa do veículo infrator; Contato do motorista; Tipo de infração; Hora da violação; Data do relatório; Valor da multa; Operação
- B: Logs de exportação
- B alteram: Adicionar
**Gestão de Viagens > Tipos de violação da operadora** `transportPlatformIndex/carrierType`
- C: Tipo de infração; Horário de criação; Data e hora da atualização; Criado por; Status de ativação; Operação
**Gestão de viagens de linha secundária > Consulta de Viagens Secundárias** `transportPlatformIndex/brancTaskTrackSearch`
- F: Número da tarefa; Início do horário planejado de saída; Final do horário planejado de saída; Início do horário real de saída; Final do horário real de saída; Nome da tarefa; Nome da rota; Filial/Regional de Origem; Filial/Regional de destino; Unidade de origem da partida; Unidade de destino; Placa do veículo; Status da tarefa; Atributos do negócio; Tipo de linha; 是否揽收支线
- C: Status da tarefa; Atributos do negócio; Número da tarefa; Quantidade de MDF-e; Nome da tarefa; Nome da rota; Tipo de transportador; Abreviatura de transportador; Tipo de linha; 是否揽收支线; Unidade de origem da partida; Unidade de destino; Hora de saída planejada; CHECK-IN; Hora de saída real; Horário do bipe de carregamento para expedição; Horário de lacração do veículo; Horário de check-out do codutor; Previsão de chegada; Horário previsto de chegada; Tempo real de chegada; Horário de chegada para descarregamento; Horário de deslacração do veículo; Horário de chegada do veículo no CD; Horário de check-in do motorista; Placa do veículo; placa (carreta); Número de " Pedido mãe"; Tipo de veículo utilizado; Modelo planejado do veículo; Motorista; motorista-2; Distância (KM); Quilometragem do Google (km); Velocidade (Km/h); Tempo total (HH: MM); Filial/Regional de Origem; Base à qual pertence o ponto de saída; Código de estação de partida; Filial/Regional de destino; A qual base pertence o local de chegada; Código de estação de chegada; Horário de criação; Criado por; Operação
- B: Logs de exportação
**Gestão de viagens de linha secundária > Gestão de viagens de linha secundária** `transportPlatformIndex/branchTaskNew`
- F: Número da tarefa; Nome da tarefa; Nome da rota de referência; Atributos do negócio; Modo de operação; Filial/Regional de destino; Placa do veículo; placa (carreta); Unidade de origem da partida; Unidade de destino; Início do horário de saída; Final do horário de saída; Tipo de linha; Status da tarefa
- C: Status da tarefa; Atributos do negócio; Número da tarefa; Nome da tarefa; Nome da rota de referência; Modo de operação; Tipo de linha; 是否揽收支线; pedágios; Ponto de origem; Ponto de destino; Horário previsto de saída; Horário previsto de chegada; Placa do veículo; placa (carreta); Nome e Sobrenome CNH; motorista-2; Distância (KM); Quilometragem do Google (KM); Velocidade (Km/h); Tempo total (HH: MM); Status de auditoria de presença; Horário de criação; Criado por; Horário da modificação; Modificado por; Operação
- B: Cancelado agendamento; Conclusão forçada; Programação em lote; Ajuda
- B alteram: Adicionar; Imprimir pedido de tarefas
**Liquidação de Linha Secundária de Transporte > Manutenção Preço Frete Secundária** `transportPlatformIndex/branchLineFreightSet`
- F: Código de preço; Nome; Nome da transportadora; Marca de revisão; Unidade de origem; Unidade de destino; Unidade de parada intermediária; Número do contrato; Início da validade do contrato; Término da validade do contrato; Criado por; Tipo de transportador; Atributos do negócio
- C: Código de preço; Nome; Nome da transportadora; Tipo de transportador; Marca de revisão; Atributos do negócio; Saída do dia; Unidade de origem; Unidade de destino; Unidade de parada intermediária; Modelo de cotação; Nome da rota; Preço da rota; Tipo de cotação; pedágios; Modelo do veículo; Número de eixos; Modo de operação; Início da validade do contrato; Término da validade do contrato; Número do contrato; Horário de criação; Criado por; Operação
- B: Revisão; Logs de exportação
**Liquidação de Linha Secundária de Transporte > Reconciliação Transportadoras Secundária** `transportPlatformIndex/branchLineDataCheck`
- F: Número da tarefa; Transportadora; Nome da tarefa; Unidade de origem; Unidade de destino; Regional Destino; Estado de reconciliação; Status de notificação; Estado da conta bloqueada; Tipo de horário; Período; Confirmação de reconciliação
- C: N/S de transação; Número da tarefa; Nome da transportadora; Logotipo de auditoria; Tipo de horas extras; Sistema de frete; pedágios; Valor total do frete; Taxa de frete dos transportadores; Nome da tarefa; Peso; Quantidade; Unidade de origem; Unidade de destino; Regional Destino; Unidade de parada intermediária; Saída do dia; Modelo do veículo; Modelo planejado do veículo; Modelos de assentamento; Placa do veículo; Placa do semirreboque; Modo de operação; Tempo de partida planejada; Data real de chegada; Mês do extrato; Horário planejado de chegada; Horário real de partida; Horário real de chegada; Atributos do negócio; Tipo de transportador; Tipo de cotação; Quilometragem; Confirmação de reconciliação; Horário de criação; Estado de reconciliação; Tempo de submissão do portador; Tempo de reconciliação; Falhas de reconciliação; Status de notificação; Tempo de push; Estado da conta bloqueada; Tempo de bloquear conta; Status de correspondência de preços; Motivos da anomalia; Parada 1; Parada 2 Carga; Parada 2 Descarga; Parada 3 carregada; Parada 3 Descarregando; via parada 4 carregando; Parada 4 Descarga; Parada e partida 5 carregando; Descarregamento na Parada 5; Parada 6 Descarregamento; Operação
- B: Confirmação de reconciliação; Confirmação de lote; Cancelar confirmação; Recálculo em lote; Logs de exportação
- B alteram: Recalcular
**Lista de solicitação de monitoramento** `transportPlatformIndex/monitoringRecords`
- F: Nome da tarefa; Número da tarefa; Origem; Destino; Motorista; Placa do veículo; estado de monitor; Horário de início; Horário de término
- C: Nome da tarefa; Número da tarefa; Origem; Destino; Motorista; Placa do veículo; estado de monitor; Horário de criação; estado de pedido; Temo de pedido; Causa de falha; Operação
- B: empurrão de API financeiro de imitação
**Manutenção de pedágio** `transportPlatformIndex/tollMaintenance`
- F: Nome da rota; Unidade de origem; Unidade de destino; Regional Origem; Regional Destino; Tipo de linha; Modelo do veículo; Número de eixos
- C: Nome da rota; Origem; Destino; Área do agente responsável pelo mantenedor; Regional Destino; Modelo do veículo; Número de eixos; Pedágio/R$; Início da validade do contrato; Término da validade do contrato; Responsável pela manutenção; Observações; Operação
- B: Logs de exportação
- B alteram: Adicionar; Importar; Logs de importação
**Planejamento de Transporte > Viagens dentro do horário** `transportPlatformIndex/regularPlan`
- F: Número da tarefa; Atributo da rota; Nome da tarefa; Status da revisão; Estado de plano; Unidade de destino; Unidade de origem; Tempo de partida começa; Tempo de partida termina; Sazonais
- C: Número da tarefa; Nome da tarefa; Número de linha; Nome da rota de referência; Unidade de origem; Unidade de destino; Status da revisão; Instruções de revisão; Placa do veículo; Placa Carreta; Placa do semirreboque; Atributo da rota; Tempo de partida planejada; Horário planejado de chegada; Sazonais; Motorista principal; 2º motorista; Contato de motorista principal; Transportadora; Responsável pela aprovação; Tempo de aprovação; Modificado por; Horário da modificação; Operação
**Planejamento de Transporte > Viagens fora do horário** `transportPlatformIndex/overtimePlan`
- F: Número da tarefa; Unidade de origem; Unidade de destino; Nome da tarefa; Status da revisão; Estado de plano; Nome da rota de referência; Tempo de partida começa; Tempo de partida termina; Atributo da rota; Sazonais
- C: Número da tarefa; Nome da tarefa; Número de linha; Nome da rota de referência; Modo de operação; Unidade de origem; Unidade de destino; Status da revisão; Instruções de revisão; Placa do veículo; Placa Carreta; Placa do semirreboque; Atributo da rota; Tempo de partida planejada; Horário planejado de chegada; Sazonais; Motorista principal; 2º motorista; Contato de motorista principal; Transportadora; Responsável pela aprovação; Tempo de aprovação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar
**Programação de veículos > Programação de viagens dentro do horário** `transportPlatformIndex/dispatchRegular`
- F: Número da tarefa; Nome da rota de referência; Unidade de origem; Unidade de destino; Status da tarefa; Sazonais; Status da revisão; Placa do veículo; placa (carreta); Atributo da rota; Tempo de partida começa; Tempo de partida termina
- C: Número da tarefa; Nome da tarefa; Nome da rota de referência; Unidade de origem; Status da tarefa; Status da revisão; Sazonais; Placa do veículo; placa (carreta); Placa do semirreboque; Atributo da rota; Tempo de partida planejada; Horário previsto de chegada; Motorista; 2º motorista; Telefone de contato no veículo; Nome da transportadora; Modo de operação; Modificado por; Horário da modificação; Operação
- B: Impressão de ordem de carregamento
- B alteram: Imprimir pedido de tarefas
**Programação de veículos > Programação de viagens fora do horário** `transportPlatformIndex/dispatchOvertime`
- F: Número da tarefa; Nome da rota de referência; Unidade de origem; Unidade de destino; Status da tarefa; Sazonais; Status da revisão; Placa do veículo; placa (carreta); Atributo da rota; Tempo de partida começa; Tempo de partida termina
- C: Número da tarefa; Nome da tarefa; Nome da rota de referência; Unidade de origem; Status da tarefa; Status da revisão; Sazonais; Placa do veículo; placa (carreta); Placa do semirreboque; Atributo da rota; Tempo de partida planejada; Horário previsto de chegada; Motorista; 2º motorista; Telefone de contato no veículo; Nome da transportadora; Modificado por; Horário da modificação; Operação
- B: Impressão de ordem de carregamento
- B alteram: Imprimir pedido de tarefas
**Registro de gerenciamento de linha** `transportPlatformIndex/lineMainLog`
- F: Linha ID; Nome da rota; Tipo de negócio; Operador; Base do operador; Horário inicial da operação; Horário final da operação
- C: Linha ID; Nome da rota; Tipo de negócio; Tipo de operação; Operador; Base do operador; Código da agência do operador; Horário da operação; Operação
**Registro de operações** `transportPlatformIndex/operateLogNew`
- F: Número da tarefa; Área de agência pertencente; Nome da transportadora; Tipo de operação; Horário inicial da operação; Horário final da operação
- C: Número da tarefa; Tipo de operação; Status da operação; Nome da transportadora; Unidade de origem; Área de agência pertencente; Operador; Código do operador; Base do operador; Horário da operação; Operação
**Relatório de dados de linha secundária > Check-in de exceção do motorista** `transportPlatformIndex/zxSignedException`
- F: ID VIAGEM; Tipo de check-in; Nome da tarefa; Celular do condutor; Tempo de início de assinatura; Tempo de término de assinatura
- C: Tipo de check-in; ID VIAGEM; Nome da tarefa; Horário do check-in; Placa do veículo; Longitude do check-in; Latitude do check-in; Celular do condutor; Base mais próximo da viagem para check-in; Ponto de parada ao qual a base pertence; Longitude da base; Latitude da base; Endereço da base; Raio da cerca (KM); Distância do ponto de check-in ao local; Motivos da anomalia
- B: Logs de exportação
**Relatório de dados de linha secundária > Gestão de check-in de motorista** `transportPlatformIndex/driverSignManagement`
- F: Número da tarefa; Nome da tarefa; Tipo de check-in; Placa do veículo; Tempo de início de assinatura; Tempo de término de assinatura; Nome da filial
- C: Número da tarefa; Nome da tarefa; Tipo de check-in; Placa do veículo; Horário do check-in; Nome da filial; Celular do condutor; Criado por; Horário de criação; Fonte; Nº do dispositivo de registro de ponto; Versão do APP; Dispositivo do primeiro login; Foto do registro de ponto
- B: Logs de exportação; Visualizar
**Relatório de dados de linha secundária > Relatório consolidado da linha secundária** `transportPlatformIndex/transportSynthesizeReport`
- F: Número da tarefa; Nome da tarefa; Horário inicial previsto de partida; Horário final previsto de partida; Início do horário planejado de saída; Final do horário planejado de saída; Início do horário real de saída; Final do horário real de saída; Inicio do horário real de chegada; Final do horário real de chegada; Unidade de origem da partida; Unidade de destino; Filial partida; Filial/Regional de destino; Placa do veículo; Status da tarefa; Atributos do negócio; Tipo de linha; Carregamendo do carro passou de 20 hrs?; 是否揽收支线
- C: Número da tarefa; Status da tarefa; Nome da tarefa; Atributos do negócio; Tipo de linha; 是否揽收支线; Saída do dia; Quilometragem; Km Google; Placa do veículo; Desbloqueio do veículo apresenta anomalia?; Modelo do veículo; Nome completo do transportador; Tipo de transportador; Abreviatura de transportador; Tipo de horas extras; Motorista; Telefone de contato no veículo; Código de estação de partida; Nome de estação de partida; Regional de saída do carro; Quantidade de encomendas escaneadas; Número de " Pedido mãe"; Tempo de início do carregamento; Tempo de término do carregamento; Hora de término do carregamento da operação; Tempo de carregamento (min); Carregamendo do carro passou de 20 hrs?; hora de lacre; Tempo de partida planejada; Horário real de partida; Horário de check-out do codutor; Código de estação de chegada; Nome de estação de chegada; Regional de chegada do carro; Horário previsto de chegada; Tempo real de chegada; Duração real em trânsito (min); Duração de atraso (min); Horário de check-in do motorista; hora de deslacre; Tempo de espera entre o check-in até o início do descarregamento (min); Tempo de início de descarga; Tempo de término de descarga; Hora de término do descarregamento da operação; Tempo de descarregamento (min)
- B: Logs de exportação
**Relatório de pegar** `transportPlatformIndex/mainOrderPickup`
- F: SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Data de criação do número de reserva; Hora de término da criação do número de reserva
- C: Reserva No,; Número principal pedido pai; Regional Origem; Regional Destino; Município de Origem; Município de Destino; SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Saída do dia; fornecedor; Peso reservado; Qtdd reservado; Número de transferências; Peso de transferência; Número de remessas no aeroporto; Peso faturável do aeroporto; Qtdd retirada; Peso da retirada(kg); Nome da linha; Data de voo; Tempo de partida planejada; Tempo de pouso planejado; Hora de partida real; Tempo de pouso real; Anormal; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
**Relatório de pontualidade do transporte de linha secundária Novo** `transportPlatformIndex/branchLineTransTime`
- F: Tipo estatístico; Nome da regional; Tipo de pontualidade; Atributos do negócio; Tipo de linha; A data de partida planejada começa; A data de partida planejada termina
- C: Código da Regional; Nome da regional; Total de atraso na partida; Total de partida; Taxa de saída no prazo; QTD de atraso na partida; QTD partida
- B: Logs de exportação
- Abas: Tabela geral; Detalhes
**Relatório de remessa** `transportPlatformIndex/mainOrderDelivery`
- F: Nome da linha; SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Data de criação do número de reserva; Hora de término da criação do número de reserva
- C: Reserva No,; Número principal pedido pai; Regional Origem; Regional Destino; Município de Origem; Município de Destino; SC Origem; centro de transbordo de Destino; Aeroporto de origem; Aeroporto de destino; Saída do dia; fornecedor; Peso reservado; Qtdd reservado; Número de transferências; Peso de transferência; Volume de entrega em trânsito; Data de entrega; Tipo de Serviço; Tempo de recebimento da companhia aérea; Número de remessas no aeroporto; Peso de envio do aeroporto; Nome da linha; Data de voo; Número de voos; Peso do voo; Tempo de pouso planejado; Hora de partida real; Anormal; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B alteram: Adicionar
**Relatórios de sinistros** `transportPlatformIndex/claimReporting`
- F: Número da ordem de serviço; Ponto de relatório; Status do processamento; Hora de início do evento; Fim do tempo do evento; Tipo de evento; Tipo de veículo
- C: Número da ordem de serviço; CPF do motorista; Nome e Sobrenome CNH; Linha onde ocorreu o incidente; Ponto de relatório; Tipo de evento; Data; Status do processamento; Tipo de veículo; Endereço do incidente; Código postal; Placa de licença do veículo reclamado; Marca / Modelo / Versão CRLV; Valor reclamado/perdido; Valor total da carga do veículo; Ordem de reclamação; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- B: Logs de exportação
- B alteram: Adicionar; Importar; Logs de importação; Baixar modelo de importação
**Retorno SM** `transportPlatformIndex/taskRequestBackInfo`
- F: Número da tarefa; Nome da tarefa; estado de monitor; Horário de início; Horário de término
- C: Número da tarefa; Nome da tarefa; estado de monitor; Horário de criação; Seção ID; Código SM; Horário planejado de saída; Horário previsto de chegada; Data de início; Data de término; Volume carregados; Valor dos pacotes; Todos os métodos; Peso do pacote; Escolta; Matriz; Frota; ID do rastreador do carro; ID da tecnologia; Estado; Causa de erro; Operação
- B: Logs de exportação; Resgatar SM smartrisk

## Como cada tela puxa os dados
Capturado em 25/11/2026 clicando em **Consultar** com os filtros padrão, nas 303 telas: **213 fizeram consulta**, em 164 deu para ler os parâmetros e em 120 os campos da resposta. 80 não têm botão Consultar e 87 não mostraram nada. Nenhum dado das respostas foi guardado, só nomes.

Legenda: **Q** endereço da consulta (`bi:` = /businessindicator/bigdataReport/) · **Q omitidas** endereços não trazidos porque o filtro de saída do navegador poderia bloqueá-los · **P** parâmetros (valor só em datas e opções fixas) · **R** campos da resposta.
Uma tela sem campos de resposta pode apenas não ter dados com o filtro padrão, ou exigir um filtro obrigatório.

`dataCabinndex/FlowDirectionMonitoring`
- Q: bi:detailDir/datacabin/bazaar/sign_flow ; bi:detailDir/datacabin/bazaar/sign_flow_total
- P: startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, distributeId, distributeName, distributeCode, current=1, size=31, isTen
- R: same_city_count,same_province_count,un_same_province_count
`dataCabinndex/centerOperationReport`
- Q: bi:detail/dac_road_waybill_count ; bi:detail/dac_road_waybill_sum
- P: current=1, size=20, groupByKey, centerCode, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
- R: statDate,hourStart,hourEnd,groupByKey,startTime,endTime,centerCode,centerName,agentArea,agentAreaCode,trunkArrShould,trunkArrActual,trunkArrLate,trunkArrMissing,trunkArrUnloaded,trunkArrQueuing,branchArrShould,branchArrActual,branchArrLate,branchArrMissing,branchArrUnloaded,branchArrQueuing,trunkDepShould,trunkDepNotDeparted,trunkDepLate,branchDepShould,branchDepNotDeparted,branchDepLate,itemsShouldSingle,itemsShouldTransitPkg …(+11)
`dataCabinndex/TransitPackageRate`
- Q: bi:detail/dac_transfer_bagging_count ; bi:detail/dac_transfer_bagging_sum
- P: current=1, size=20, groupKey=distributeCode, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, siteCode, proxyAreaCode
- R: dateTime,siteCode,siteName,proxyAreaCode,proxyAreaName,realBaggingQty,shouldBaggingQty,baggingRate,notBaggingQty
`dataCabinndex/TransitPackageRateOut`
- Q: bi:detail/dac_transfer_bagging_out_count ; bi:detail/dac_transfer_bagging_out_sum
- P: current=1, size=20, groupKey=distributeCode, networkType=2, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, siteCode, proxyAreaCode
- R: dateTime,siteCode,siteName,proxyAreaCode,proxyAreaName,realBaggingQty,shouldBaggingQty,baggingRate,notBaggingQty,networkTypeName
`crisbiIndex/CenterSortingVolume`
- Q: bi:detail/sdp_center_distribution_total ; bi:detail/sdp_center_distribution_sum
- R: scanTime,endScanTime,reportScanTime,networkName,scanNetworkCode,disCount,norDisCount,norDisRate,abnorDisCount,abnorDisRate
`crisbiIndex/SupplyDeskVolumeSupply`
- Q: bi:detail/sdp_desk_sorting_total_day
- R: scanTime,endScanTime,reportScanTime,networkName,networkCode,equipmentCode,sortingPlanCode,supplyDeskCode,operateType,scanCount,maxCount
`crisbiIndex/DwsCenterSortingVolume`
- Q: bi:detail/sdp_scan_center_distribution_total ; bi:detail/sdp_scan_center_distribution_sum
- R: scanTime,networkCode,networkName,disCount,norDisCount,norDisRate,abnorDisCount,abnorDisRate
`crisbiIndex/efficiencyReport`
- Q: bi:detail/sdp_eq_efficiency_statistics_total ; bi:detail/sdp_eq_efficiency_statistics_total_sum
- R: 1,scanTime,agentName,agentCode,centerName,centerCode,eqType,sortVolume,effTimes,avgEffTimes,peak
`businessIndicatorIndex/RetentionMonitoring`
- Q: bi:detailDir/businessin/operate/center_stay_sum ; bi:detailDir/businessin/operate/center_stay_total
- P: current=1, size=20, centerCode, startTime=2026-11-23 00:00:00, endTime=2026-11-23 23:59:59, dateType=day, countryId=1
- R: countTime,agentCode,agentName,centerName,centerCode,rpCode,inSum,ouSum,oprateStayTotal,opSum,sySum,syRate
`businessIndicatorIndex/CenterIndexRank`
- Q: bi:detail/central_configuration_details
- P: current=1, size=20, periodType, startTime=2026-11-24, endTime=2026-11-24
- R: agentName,agentCode,transferCenterName,transferCenterCode,centralGrouping,arrivalRate,arrivalRateScore,timelyDepartureRate,timelyDepartureRateScore,timeDirectorFirst,timeDirectorFirstScore,timeDirectorLast,timeDirectorLastScore,percentSum,percentSumScore,errorRate,errorRateScore,errorSendRate,errorSendRateScore,wearoutRate,wearoutRateScore,lossRate,lossRateScore,comprehensiveScore,rankAll,rankByGroup
`businessIndicatorIndex/TransshipmentVolume`
- Q: bi:detail/center_volume_total ; bi:detail/center_volume_sum
- P: current=1, size=20, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, transferCenterCode, centerCode, countryId=1
- R: centerSendTime,originProxyAreaCode,originProxyArea,destinationProxyAreaCode,destinationProxyArea,originCenterCode,originCenter,destinationCenterCode,destinationCenter,beforeCenterName,beforeCenterCode,transferCenterName,transferCenterCode,nextCenterName,nextCenterCode,sendTotal,weightKg
`businessIndicatorIndex/BranchLineLoadRateMaintain`
- Q: bi:detail/bus_branchline_manage
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`businessIndicatorIndex/BranchLineLoadRate`
- Q: bi:detail/bus_branchline_load_rate ; bi:detail/bus_branchline_load_rate_sum
`businessIndicatorIndex/BuildSideLeakageNewNew`
- Q: bi:detail/center_missscan_next_total ; bi:detail/center_missscan_next_sum
- R: countTime,startTime,endTime,groupKey,centerCode,centerName,agentCode,agentName,sumBillcode,billcodeArrive,percentArrive,billcodeOut,percentOut,percentSum
`businessIndicatorIndex/ErrorSendRate`
- Q: bi:detail/center_wrong_send_total ; bi:detail/center_wrong_send_sum
- P: current=1, size=20, transferCenterCode, dateType=detail, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, countryId=1
- R: dateTime,proxyAreaName,proxyAreaCode,transferCenterName,transferCenterCode,totalCount,errorCount,errorRate,noFirstCode,noPlannerRoute,firstErrorCount,packageErrorCount,equipmentCount,returnCount,humanCount
`businessIndicatorIndex/BulkCargoTimelinessRateNew`
- Q: bi:detail/bulk_timely_rate_total ; bi:detail/bulk_timely_rate_count
- P: current=1, size=20, agentCode, jsNetworkCode, baseSearchParams2, dateTime=should, startTime=2026-11-23 00:00:00, endTime=2026-11-23 23:59:59, countryId=1
- R: jsBulkVotes,jsTimelyVotes,jsNoTimelyVotes,abnormalTimelyVotes,jsTimelyRate,secondLossVotes,end
`businessIndicatorIndex/TimelinessRatio`
- Q: bi:detail/inward_transport_timely_rate_total ; bi:detail/inward_transport_timely_rate_sum
- P: current=1, size=20, dateType=day, centerCode, startTime=2026-11-23 14:00:00, endTime=2026-11-24 13:59:59, countryId=1
- R: scanTime,financeCode,financeName,centerCode,centerName,totalNum,inTimelyNum,inTimelyRate,noTimelyNum,noShiftCount,startTime,endTime,dateType
`businessIndicatorIndex/OutboundTransshipmentNew`
- Q: bi:detail/departure_transport_timely_total_verification ; bi:detail/departure_transport_timely_sum_verification
- P: current=1, size=20, distributeId, distributeName, distributeCode, dateType=day, startTime=2026-11-23 14:00:00, endTime=2026-11-24 13:59:59, countryId=1
- R: sendDate,startAgentName,startAgentCode,startName,startCode,sendNum,operationTimelyNum,timelyNum,unShiftNum,unrouteNum,untimelyNum,timeRate,unarriveNum,wrongNum,startTime,endTime,dateType
`businessIndicatorIndex/ArriveOnTimeRate`
- Q: bi:detailDir/businessin/truncLine_rate-total/truncLine_arriveOnTime_transfer
- R: datetime,agentcode,agentname,endcentercode,endcentername,month_arrivenotontime,month_arrivenotontime_total,month_total,month_total_total,month_arriveontime_rate,month_arriveontime_rate_total,1_arrivenotontime,1_arrivenotontime_total,1_total,1_total_total,1_arriveontimerate,1_arriveontimerate_total,2_arrivenotontime,2_arrivenotontime_total,2_total,2_total_total,2_arriveontimerate,2_arriveontimerate_total,3_arrivenotontime,3_arrivenotontime_total,3_total,3_total_total,3_arriveontimerate,3_arriveontimerate_total,4_arrivenotontime …(+167)
`businessIndicatorIndex/TrunkLineMaintain`
- Q: bi:detailDir/businessin/operate/trunc_line_query
- P: current=1, size=20, distributeCode, purposeDistributecode
`businessIndicatorIndex/trunkLineLoadingRate`
- Q: bi:detailDir/businessin/operate/truncLine_rate
- R: datetime,shipmentno,vehiclelinename,vehiclelinecode,linename,totalmileage,tasktype,linepartweight,linepartvolume,linepartcount,trunclineweight,trunclinevolume,trunclinecount,linepartweightrate,linepartvolumerate,linepartcountrate,trunclineweightrate,trunclinevolumerate,trunclinecountrate,hasout,startparentnetworkname,startproviderdesc,startcentername,start_centercode,endparentnetworkname,endproviderdesc,endcentername,end_centercode,operationmodel,platenumber …(+4)
`businessIndicatorIndex/TrunkLineLoadingRateSummary`
- Q omitidas: 1
`businessIndicatorIndex/SendOnTimeRate`
- Q: bi:detailDir/businessin/truncLine_rate-total/truncLine_sendOnTime_transfer
- R: datetime,agentcode,agentname,startcentercode,startcentername,month_isnotpunctuality,month_isnotpunctuality_total,month_total,month_total_total,month_ispunctuality_rate,month_ispunctuality_rate_total,1_isnotpunctuality,1_isnotpunctuality_total,1_total,1_total_total,1_ispunctualityrate,1_ispunctualityrate_total,2_isnotpunctuality,2_isnotpunctuality_total,2_total,2_total_total,2_ispunctualityrate,2_ispunctualityrate_total,3_isnotpunctuality,3_isnotpunctuality_total,3_total,3_total_total,3_ispunctualityrate,3_ispunctualityrate_total,4_isnotpunctuality …(+167)
`businessIndicatorIndex/WeighingRate`
- Q: bi:detail/transfer_weight_distribute_total ; bi:detail/transfer_weight_distribute_totalsum
- R: queryTime,distributionCode,distributionName,shouldWeightCount,actualWeightCount,noWeightCount,weightRate
`biIndex/ErrorRateStandard`
- Q: bi:detail/center_error_rate_new_sum ; bi:detail/center_error_rate_new_total ; bi:detail/center_error_rate_new_update
- P: current=1, size=20, dateType=day, transferCenterType=1, timeType=sign, transferCenterCode, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
- R: dt,transferCenterAgentCode,transferCenterAgentName,transferCenterCode,transferCenterName,sendCount,wrongType11Count,wrongRate1,wrongType12Count,wrongRate2,wrongType21Count,wrongType22Count,wrongType23Count,wrongType24Count,wrongType25Count,wrongType26Count,wrongType31Count,wrongType33Count,wrongType32Count,wrongType41Count,wrongType42Count,wrongType43Count,wrongType51Count,wrongType52Count,wrongType53Count,wrongType61Count,wrongType62Count,wrongType63Count,wrongType64Count,startTime …(+4)
`businessIndicatorIndex/flowDirection`
- Q: bi:detail/bus_waybill_flow_count ; bi:detail/bus_waybill_flow_sum
- P: current=1, size=20, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, dateType=day, statDimension, originType, destinationType, senderDistributeCode, countryId=1
- R: totalQty,totalWeight,totalVolume,oppositeTotalQty,oppositeTotalWeight,oppositeTotalVolume
`operatingPlatformIndex/scanComparisonNew`
- Q omitidas: 1
- P: current=1, size=20, startTimeStr=2026-11-25 00:00:00, endTimeStr=2026-11-25 23:59:59, scanNetworkCode, scanType, contrastScanType, billType, sortName, sortOrder
`crisbiIndex/SendOutMonitor`
- Q: bi:detail/sendbyday_total ; bi:detail/sendbyday_sum
- R: scantime,proxyAreaCode,proxyAreaName,inputsite,scansitecode,nextstation,nextstationcode,sendcount,noarrivalcount,nosigncount
`crisbiIndex/ArriveMonitor`
- Q: bi:detail/arrivalbyday_total ; bi:detail/arrivalbyday_sum
- R: sendTime,proxyAreaCode,proxyAreaName,nextstation,nextstationcode,shouldArriverNum,noArriverNum,totalNum,uploadNoSendNum,noSendNum,noSignNum,deliverNum
`operatingPlatformIndex/newInOutMonitor`
- Q omitidas: 1
- P: current=1, size=20, startDate=2026-11-25 00:00:00, endDate=2026-11-25 23:59:59, siteCode
- R: time,transferCenter,transferCenterCode,arriveSendTicketsCount,arriveUnSendTicketsCount,unArriveSendTicketsCount,unArriveUnSendTicketsCount,stayTicketCount
`transportPlatformIndex/routeFlowDirection`
- Q omitidas: 1
- P: current=1, size=20, startCodeList, startName, endCodeList, endName, startFinancialCenterCodeList, startFinancialCenterDesc, endFinancialCenterCodeList, endFinancialCenterDesc, startProvinceList, endProvinceList, status, exceptionStatus, routeType, createTimeStart=undefined, createTimeEnd=undefined
- R: id,startCode,startName,endCode,endName,nextCode,nextName,routeCode,routeName,status,exceptionStatus,startRegionalDesc,endRegionalDesc,startFinancialCenterCode,endFinancialCenterCode,startFinancialCenterDesc,endFinancialCenterDesc,startProvince,endProvince,createBy,createByName,createTime,updateBy,updateByName,updateTime,exceptionDesc,productType,productState,nexts,effectiveDate …(+1)
`serviceQualityIndex/damageRate`
- Q omitidas: 2
- P: current=1, size=20, organizationCode, organizationType, dateType=1, startDate=2026-11-24, endDate=2026-11-24, organizationAgencyCode, mainSubCode
- R: id,serialNum,statisticalDate,agentAreaId,agentAreaCode,agentAreaName,networkId,networkCode,networkName,operaNumber,breakageTicketNumber,breakageRate,breakageAmount,pickUpDayTotal,deliveryDayTotal,monthBreakageTicketTotal,monthBreakageRate,monthBreakageAmountTotal,breakageTicketNumberNetwork,operaNumberNetwork,breakageRateNetwork,breakageTicketNumberCenter,operaNumberCenter,breakageRateCenter,mainSubCode,breakageNumberTotal,breakageRateTotal,breakageAmountTotal,problemPieceTotal,problemPieceBreakageAmount …(+10)
`serviceQualityIndex/lossRate`
- Q omitidas: 2
- P: current=1, size=20, networkCode, dateType=1, orgType, startDate=2026-11-24, endDate=2026-11-24, mainSubCode
- R: id,networkCode,networkName,networkType,agencyCode,agencyName,statisticsDate,statisticsDateStr,missingTotal,operationTotal,missingAmount,missingPercentage,monthMissingTotal,monthMissingPercentage,monthMissingAmount,networkMissTotal,networkMissingPercentage,centerMissTotal,centerMissingPercentage,exceedSlaMissTotal,exceedSlaMissingPercentage,realMissTotal,realMissingPercentage,networkPickUpMissCount,centerArrivalMissCount,centerToCenterMissCount,centerToNetworkMissCount,networkToCenterMissCount,networkArrivalMissCount,networkDeliveryMissCount …(+3)
`dataCabinndex/orderReport`
- Q: bi:detail/order_top_all ; bi:detail/order_source_ratio ; bi:detail/order_totalandper_bydate ; bi:detailDir/businessin/order/order_ringRatioByHour
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, distributeName, distributeCode, timeType=day, current=1, size=10, size=31
- R: orderCount,plaCount,unplaCount,kjCount,ringRatio,plaRatio,unplaRatio,kjRatio
`dataCabinndex/TransitPortNew`
- Q: bi:detail/transit_out_ports_list ; bi:detail/transit_out_ports_list_sum ; bi:detail/transit_out_ports_update
- R: scantime,agentName,agentCode,inputsite,scansitecode,operateArrivalNum,operateSendNum,operateNum,inboundNum,cityNum,outboundNum,transferNum,otherNum,transhipmentNum
`dataCabinndex/ExpressFlow`
- Q: bi:detailDir/datacabin/flow/flow_fran_points ; bi:detailDir/datacabin/flow/flow_fran_top
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, timeType=signTime, distributeName, distributeCode, current=1, size=10, isAsc
`dataCabinndex/WeightFlow`
- Q: bi:detailDir/datacabin/weight_flow/weight_fran_points ; bi:detailDir/datacabin/weight_flow/franchisee_weight_top_flow
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, timeType=signTime, distributeName, distributeCode, current=1, size=10, isAsc
`dataCabinndex/WeightAnalyse`
- Q: bi:detailDir/datacabin/WeightAnalyse/weight_avg_rang ; bi:detailDir/datacabin/WeightAnalyse/weight_line_graph_hour
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, distributeName, distributeCode, current=1, size=10, size=31
- R: AVG_WEIGHT,0rang,1rang,2rang,3rang,5rang,10rang,30rang,31rang,0Quantity,1Quantity,2Quantity,3Quantity,5Quantity,10Quantity,30Quantity,31Quantity
`dataCabinndex/NetworkBusinessVolumeNew`
- Q: bi:detail/network_chart_ratio_today ; bi:detail/network_chart_taking_sign ; bi:detail/network_line_chart_day ; bi:detail/network_chart_total
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, timeType=day, groupType, reqType, parameter, current=1, size=8, orderBy, countryId=1
- R: takingRate,takingType,sendRate,sendType,arrivalRate,arrivalType,deliverRate,deliverType,signRate,signType
`dataCabinndex/CustomerBasicData`
- Q: bi:detail/customer_basic_data
- R: provinceName,agentName,agentCode,networkName,networkCode,customerName,customerCode,attributeName,signupTime,firstSendgoodTime
`dataCabinndex/waybillReport`
- Q: bi:detail/waybill_top_agent ; bi:detail/waybill_increase ; bi:detailDir/datacabin/composite_waybill/waybill_allsAndRatio ; bi:detail/waybill_orderSource_day
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, distributeName, distributeCode, timeType=day, current=1, size=31, size=10
- R: total_ticket_0,total_ticket_1,total_ticket_2,total_ticket_3,total_ticket_4,total_ticket_5,total_ticket_6,total_ticket_7,total_ticket_8,total_ticket_9,total_ticket_10,total_ticket_11,total_ticket_12,total_ticket_13,total_ticket_14,total_ticket_15,total_ticket_16,total_ticket_17,total_ticket_18,total_ticket_19,total_ticket_20,total_ticket_21,total_ticket_22,total_ticket_23,total_ticket_0_p,total_ticket_1_p,total_ticket_2_p,total_ticket_3_p,total_ticket_4_p,total_ticket_5_p …(+18)
`dataCabinndex/CustomerCargoVolume`
- Q: bi:detail/center_customer_rank ; bi:detail/customer_volume_growth_hour ; bi:detail/order_customer_bydate
- P: startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, load_type, regionCode, distributeName, distributeCode, timeType=day, current=1, size=31, size=10
- R: totalCount,lastTotalCount,TIMESTR,ringRatio
`customerPlatformIndex/orderScheduling`
- Q omitidas: 1
`customerPlatformIndex/storeCourier`
- Q omitidas: 1
- P: current=1, size=20, areaCode, shopType
`customerPlatformIndex/orderSchedulingConfig`
- Q omitidas: 1
- P: current=1, size=20
`customerPlatformIndex/qRCodeOrderConfig`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`customerPlatformIndex/orderTracking`
- Q omitidas: 1
`customerPlatformIndex/itemDetailsQuery`
- Q omitidas: 1
- P: current=1, size=20, startInputTime=2026-11-25 00:00:00, endInputTime=2026-11-25 23:59:59
`customerPlatformIndex/customePlatformTrajectory` (sem botão Consultar)
- Q omitidas: 1
- R: id,rn,customerOrderId,orderId,waybillId,customerWaybillNo,customerCode,customerName,orderSourceCode,orderSourceName,traceCode,traceRemark,traceTime,packageNumber,pieceNetworkName,pickNetworkName,lastTraceCode,firstArrivalTime
`customerPlatformIndex/temuReturn`
- Q omitidas: 1
`customerPlatformIndex/firstOrderManage`
- Q omitidas: 1
`smartDeviceIndex/PickUpTwoCode`
- Q omitidas: 1
- P: current=1, size=20, provinceId, provinceName, cityId, cityName
`smartDeviceIndex/departuresConfiguration`
- Q omitidas: 1
- P: current=1, size=20, networkCode
`crisbiIndex/CenterEquipmentSortingVolume`
- Q: bi:detail/sdp_equipment_sorting_total ; bi:detail/sdp_equipment_sorting_sum
- R: scanStartTime,scanEndTime,reportEndTime,dateType,networkName,networkCode,equipmentCode,sortingTotal,sucSorting,sucSortingRate,errSorting,errSortingRate,maxSorting
`crisbiIndex/DwsEquipmentSortingVolume`
- Q: bi:detail/sdp_ass_equipment_sorting_total ; bi:detail/sdp_ass_equipment_sorting_sum
- R: scanTime,networkCode,networkName,equipmentCode,sortingPlanCode,operateTypeNum,operateType,sortingTotal,sucSorting,sucSortingRate,errSorting,errSortingRate
`smartDeviceIndex/taskCenter`
- Q omitidas: 1
- P: current=1, size=20, networkCode, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`smartDeviceIndex/dataDic`
- Q omitidas: 1
- P: current=1, size=20
- R: id,dataType,dataCode,dataValue,sorNo,isEnable,isFixed,describe,createBy,updateBy,createByName,updateByName,createTime,updateTime,pname,pid
`smartDeviceIndex/centerWareHouseManagement`
- Q omitidas: 1
- P: current=1, size=20, appertainCenterCode, appertainAgencyAreaCode
- R: centerWarehouseId,centerWarehouseCode,centerWarehouseName,appertainCenterCode,appertainCenterName,appertainAgencyAreaCode,appertainAgencyAreaName,providerId,providerDesc,cityId,cityDesc,areaId,areaDesc,warehouseAddress,principalCode,principalName,phone,enableStatus,modifyByName,modifyTime,completeAddress,minStock,maxStock,warehouseProperty
`smartDeviceIndex/CrossBandSortingMaintain`
- Q omitidas: 1
- P: current=1, size=20, ownedVenueName, sortingType, ownedVenueCode, siteCode, siteName, scanByName, scanByCode, modelName
- R: id,ownedVenueName,ownedVenueCode,sortingPlanName,sortingPlanCode,sortingType,sortingTypeStr,operateType,operateTypeStr,valid,validStr,equipmentCodes,updateTime,updateUser,createTime,createUser,franchiseeName,franchiseeCode,agencyAreaName,agencyAreaCode,extInfo,extInfo1,ownedVenueType,ownedVenueStr,siteName,siteCode
`smartDeviceIndex/DWSBandSortingMaintain`
- Q omitidas: 1
- P: current=1, size=20, ownedVenueName, sortingType, ownedVenueCode, siteCode, siteName, modelName
- R: id,ownedVenueName,ownedVenueCode,sortingPlanName,sortingPlanCode,sortingType,sortingTypeStr,operateType,operateTypeStr,valid,validStr,equipmentCodes,updateTime,updateUser,createTime,createUser,franchiseeName,franchiseeCode,agencyAreaName,agencyAreaCode,extInfo,extInfo1,ownedVenueType,ownedVenueStr,siteName,siteCode
`smartDeviceIndex/outPutDetail`
- Q omitidas: 1
- P: current=1, size=20, networkCode, agencyCode, startTimes=2026-11-25 00:00:00, endTimes=2026-11-25 23:59:59, modelName, rfids
- R: rfid,changeType,changeTypeStr,changeFrontStock,changeBehindStock,scanId,stockCode,stockName,networkCode,networkName,networkType,networkTypeStr,allianceCode,allianceName,agencyCode,agencyName,materialType,materialTypeStr,materialDetails,materialDetailsStr,warehouseType,warehouseTypeStr,scanTypeCode,scanTypeName,packageCode,scanTime,inputTime,scanNetworkCode,scanNetworkName,scanStaffCode …(+3)
`smartDeviceIndex/inventoryDetail` (sem botão Consultar)
- Q omitidas: 1
- R: rfid,scanTypeCode,scanTypeName,scanTime,stockCode,stockName,networkCode,networkName,networkType,networkTypeStr,allianceCode,allianceName,agencyCode,agencyName,materialType,materialTypeStr,warehouseType,warehouseTypeStr,status,statusStr,packageCode,arrivalType,arrivalTypeStr,materialDetails,materialDetailsStr,scanNetworkCode,scanNetworkName,destNetworkCode,destNetworkName
`smartDeviceIndex/stockStatistics` (sem botão Consultar)
- R: materialType,materialTypeStr,startString,networkAccess,totalNum,averageUsage,zeroCount,zeroRate,zeroRateStr,oneFiveCount,oneFiveRate,oneFiveRateStr,sixTenCount,sixTenRate,sixTenRateStr,elevenFifteenCount,elevenFifteenRate,elevenFifteenRateStr,sixteenTwentyCount,sixteenTwentyRate,sixteenTwentyRateStr,twentyOneTwentyFiveCount,twentyOneTwentyFiveRate,twentyOneTwentyFiveRateStr,twentySixThirtyCount,twentySixThirtyRate,twentySixThirtyRateStr,thirtyOneThirtyFiveCount,thirtyOneThirtyFiveRate,thirtyOneThirtyFiveRateStr …(+42)
`smartDeviceIndex/transferManage`
- Q omitidas: 1
- P: current=1, size=20, status, startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, applyStartTime=2026-11-19 00:00:00, applyEndTime=2026-11-25 23:59:59, modelName
- R: id,ruleId,materialTypeName,allotStatusName,allotType,inWarehouse,inWarehouseName,entryNum,outWarehouse,outWarehouseName,outNum,applyNum,allotNum,taskCode,remark,applyByName,applyTime,modifyByName,modifyTime,allotByName,allotTime,allotStatus,applyBy,allotBy,materialType
`smartDeviceIndex/centerWareStock`
- Q omitidas: 1
- P: current=1, size=20, appertainAgencyAreaCode, materialType
- R: centerWarehouseCode,centerWarehouseName,appertainCenterCode,appertainCenterName,appertainAgencyAreaCode,appertainAgencyAreaName,materialType,materialTypeStr,stock,available,waitWarehousing,waitGrant,waitAllocation,inAllocation,inRepair,waitRepair,soonArrive,waitAllocationEnter,waitRepairEnter,alreadyLose,alreadyBroken,fileMaterial
`smartDeviceIndex/networkStock`
- Q omitidas: 1
- P: current=1, size=20, networkType=3, networkCode, agencyCode, allianceCode, materialType
- R: networkCode,networkName,networkType,allianceCode,allianceName,agencyCode,agencyName,materialType,materialTypeStr,stock,overtime,staff,recycled,use,retention,entryPack,outPack,entryOpen,outOpen,entryOverTime,outOverTime,waitWarehousing,inCirculation,inRepair,alreadyLose,alreadyBroken
`smartDeviceIndex/materialManagement`
- Q omitidas: 1
- P: current=1, size=20, modelName
`smartDeviceIndex/usageRecord`
- Q omitidas: 1
`smartDeviceIndex/bagTack`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-10-26 00:00:00, endTime=2026-11-25 23:59:59, rfids
`smartDeviceIndex/grantApply`
- Q omitidas: 1
- P: current=1, size=20, networkCode, timeStatus=1, startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, applyStartTime=2026-11-19 00:00:00, applyEndTime=2026-11-25 23:59:59, modelName, querySwitch
`smartDeviceIndex/DWSInfoMaintain`
- Q omitidas: 1
- P: current=1, size=20, ownedVenueCode, supplierName, supplierCode, ownedVenueName, modelName, valid
- R: id,equipmentName,equipmentCode,ownedVenueName,ownedVenueCode,supplierCode,supplierName,camerasNum,platformCode,dockingTime,createTime,updateTime,extInfo,extInfo1,valid,updateUser,createUser,ownedVenueType,ownedVenueStr
`smartDeviceIndex/crossBandInfoMaintain`
- Q omitidas: 1
- P: current=1, size=20, ownedVenueCode, supplierName, supplierCode, ownedVenueName, modelName, valid
- R: id,equipmentName,ownedVenueName,ownedVenueCode,supplierCode,supplierName,equipmentCode,equipmentLayer,infeedArea,forCharterNum,latticeNum,trolleyNum,dockingTime,createTime,updateTime,extInfo,extInfo1,valid,updateUser,createUser,ownedVenueType,ownedVenueStr,equipmentEfficiency,isActive,isActiveStr,equipmentType,equipmentTypeName
`smartDeviceIndex/pickUpTwoCodeNew`
- Q omitidas: 1
- P: current=1, size=20
`crisbiIndex/ThirdSegmentCodeCount`
- Q: bi:detail/tail_code_staff_total
`crisbiIndex/ThirdSegmentCodePartCount`
- Q: bi:detail/tab_opt_tail_code_staff_link_total
`smartDeviceIndex/threecodeAnalysisMonitor`
- Q: bi:detail/sdp_segment_resolution_total
- P: current=1, size=20, dimension=2, siteType, segmentType, unSegmentType, signProvinceId, signCityId, tableName, startTime=2026-11-24 00:00:00, endTime=2026-11-25 23:59:59
`crisbiIndex/ThreeCodeSignMonitor`
- Q: bi:detail/sdp_segment_network_count ; bi:detail/sdp_segment_network_sum
- P: current=1, size=20, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
- R: thirdCodeTotalCnt,oneStaffThirdCodeCnt,reasonableThirdCodeCnt,unreasonableThirdCodeCnt,reasonableRate
`smartDeviceIndex/oneSegmentCode`
- Q omitidas: 1
- P: current=1, size=20, centerName, centerCode, destinationRegion, destinationProvinceId, destinationProvinceName, destinationCityId, destinationCityName
- R: id,ids,name,code,attributes,attributesName,type,typeName,centerId,centerName,centerCode,destCenterCode,destCenterName,destinationProvinceId,destinationProvinceName,destinationCityId,destinationCityName,originProvinceId,originProvinceName,originCityId,originCityName,isDirectedPackage,isDirectedPackageStr,isEnable,createBy,updateBy,createByName,updateByName,createTime,updateTime …(+3)
`crisbiIndex/CirculationBagReport`
- Q omitidas: 2
- P: current=1, size=20, totalType, queryType, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
- R: queryDate,startTime,endTime,proxyAreaCode,proxyAreaName,proxySiteCode,proxySiteName,portName,packageName,packageSourceName,packageSum,loopSum,noloopSum,loopRate,waybillSum,loopWaybillSum,loopWaybillRate,end
`smartDeviceIndex/retentionOvertime`
- Q omitidas: 2
- P: current=1, size=20, agencyCodes, countryId=1
- R: agencyName,agencyCode,allianceName,allianceCode,networkCode,networkName,networkType,networkTypeDesc,materialType,materialTypeDesc,overTimeWarnCount,overTimeCount,overTime8Between16Count,overTime17Between25Count,overTime26Between34Count,overTime35Between40Count,overTimeGreater41Count
`smartDeviceIndex/unitArea`
- Q omitidas: 1
- P: current=1, size=20, networkId, provinceId, cityId, areaId, provinceName, cityName, region, networkName, networkCode
`smartDeviceIndex/unitAreaZipcode`
- Q omitidas: 1
- P: current=1, size=20, networkId, provinceId, cityId, areaId, provinceName, cityName, region, networkName, networkCode
`financialManagementIndex/carryRoundFlag` (sem botão Consultar)
- R: id,code,name,cnName,enName,remark
`financialManagementIndex/FinCte` (sem botão Consultar)
- Q omitidas: 3
- R: createTime,updateTime,id,cnpj,cst,cuf,cteId,remark,sendStatus,sendTime,serie,vcbs,vibs,vtprest,waybillNo,waybillNoOri,dest,exped,rem,taskNo,financialCenterCode,financialCenterName,networkCode,networkId,networkName,issuerType,emit,icmsFee,riskManageFee,transportInsuranceFee …(+141)
`financialManagementIndex/FinMdfe`
- Q omitidas: 1
- P: current=1, size=20, timeType=1, createStartTime=2026-11-25 00:00:00, createEndTime=2026-11-25 23:59:59, taskNos
- R: createBy,updateBy,createByName,updateByName,createTime,updateTime,id,mdfeNo,taskNo,rntrc,networkId,networkCode,networkName,financialCenterId,financialCenterCode,financialCenterName,cnpj,ie,modelo,serie,numero,fl,carreg,carregCode,carregName,descarregCode,descarregName,descarreg,nfe,cte …(+51)
`financialManagementIndex/sheinCustomerStatementReport`
- Q omitidas: 2
- P: current=1, size=20, timeType=1, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
- R: id,ideTpserv,operacao,networkId,networkCode,networkName,financialCenterCode,financialCenterId,financialCenterName,ideDhemi,orderNo,waybillNo,waybillNoOri,customerId,customerCode,customerName,expedXnome,expedCnpj,emitXnome,emitCnpj,emitCep,emitXmun,emitUf,destCep,destXmun,destUf,remXnome,deliveryDate,volumeNum,waybillWeight …(+70)
`financialManagementIndex/advancePaymentCostType`
- Q omitidas: 1
- P: current=1, size=20
- R: id,isEnable,isDelete,createBy,updateBy,createByName,updateByName,createTime,updateTime,version,sort,name,code,cnName,enName,type,tradeType,ruleType,parentId,parentCode,parentName,createNetworkId,createNetworkName,isEdit,isFinalType
`customerPlatformIndex/customerInfoSite` (sem botão Consultar)
- Q omitidas: 1
`businessIndicatorIndex/PlatformMonitoring`
- Q: bi:detail/platform_overtime_monitor_total ; bi:detail/platform_overtime_monitor_sum ; bi:detail/platform_overtime_monitor_refreshtime
- R: dateTime,agentName,agentCode,centerName,centerCode,forwardshouldsign,forwardNoSign,forwardnendzeroday,forwardNendOneday,forwardNendTwoday,forwardNendThreeday,forwardNendFourday,forwardnendfiveday,forwardnendsixday,forwardnendsevenday,forwardnendeightday,forwardnendnineday,forwardnendtenday,backwardshouldsign,backwardNoSign,backwardnendzeroday,backwardNendOneday,backwardNendTwoday,backwardNendThreeday,backwardNendFourday,backwardnendfiveday,backwardnendsixday,backwardnendsevenday,backwardnendeightday,backwardnendnineday …(+9)
`businessIndicatorIndex/WholeLinkLaibelTable`
- Q: bi:detail/bis_whole_decide_duty_total ; bi:detail/bis_whole_decide_duty_sum
- P: current=1, size=20, startTime=2026-11-24, endTime=2026-11-24, distributeCodes, groupType, sideType, countryId=1
- R: dateTime,dutyMainCode,dutyMainName,expressTypeName,expressTypeCode,orderSourceName,orderSourceCode,jiaoJianYjjCnt,jiaoJianBzdCnt,jiaoJianRate,yingChuGangCnt,chuGangBjsCnt,chuGangRate,yingYunShuCnt,yunShuWdCnt,yunShuRate,yingJinGangCnt,jinGangBjsCnt,jinGangRate,yingQianShouCnt,qianShouWdCnt,qianShouRate,guijiDgCnt
`businessIndicatorIndex/RetentionpartsNatural`
- Q: bi:detail/bus_stay_nature_count ; bi:detail/bus_stay_nature_sum
`businessIndicatorIndex/WarehouseMonitor`
- Q: bi:detail/bus_warehousemonitor_centertsum ; bi:detail/bus_warehousemonitor_sumtotal
- P: current=1, size=20, distributeId, distributeName, distributeCode, warehousestarttime=0, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, if_center, dimension_type, countryId=1
- R: totalWarehouseCount,warehouseCount1,warehouseCount2,warehouseCount3,warehouseCount4,warehouseCount5,warehouseCount6,warehouseCount7,warehouseCount
`businessIndicatorIndex/TrackRealTimeMonitoringNew`
- Q: bi:detail/trajectory_monitor_total ; bi:detail/trajectory_monitor_sum ; bi:detail/trajectory_monitor_update
`businessIndicatorIndex/NetworkPieceForecast`
- Q: bi:detailDir/businessin/center_forecast/network_arrival_count
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, modelName
`businessIndicatorIndex/CenterCargo`
- Q: bi:detailDir/businessin/center_forecast/order_forecast_center ; bi:detailDir/businessin/center_forecast/order_forecast_update
`businessIndicatorIndex/NetworkCargo`
- Q: bi:detailDir/businessin/center_forecast/order_forecast ; bi:detailDir/businessin/center_forecast/order_forecast_update
`businessIndicatorIndex/fullTransNum`
- Q: bi:detail/opt_fulltimeTransfer_count ; bi:detail/opt_fulltimeTransfer_sum
- R: signTime,startDistributeCode,startDistributeName,endDistributeCode,endDistributeName,signCount,transferCountRate,transferCount,planTransferCountRate,planTransferCount,onAgentTransferCountRate,onAgentTransferCount,outAgentTransferCountRate,outAgentTransferCount,rebackCount,rebackTransferRate,rebackTransferCount,difficultCount,difficultTransferRate,difficultTransferCount,networkWrongCount,networkWrongTransferCountRate,networkWrongTransferCount,unreasonableCount,unreasonableTransferCountRate,unreasonableTransferCount,backupRouteCount,backupRouteTransferCountRate,backupRouteTransferCount
`businessIndicatorIndex/NetworkBuildPackage`
- Q: bi:detail/network_bag_count ; bi:detail/network_bag_sum
- P: current=1, size=20, dimensionsType, groupType, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
- R: outboundNum,smallNum,needbaggingNum,realbaggingNum,nobaggingNum,realbaggingCenterNum,realbaggingFlowNum,realbaggingStandardNum,bagRate,errorNum,errRate,shouldNoNum,bagLe15Num,pieceLe15Num,bagLe16To25Num,pieceLe16To25Num,bagGt25Num,pieceGt25Num
`businessIndicatorIndex/yoyiDeliveryReport`
- Q: bi:detailDir/datacabin/detail/sdp_post_deilver_detail
`businessIndicatorIndex/BuildSideLeakage`
- Q omitidas: 2
- P: current=1, size=20, dateType=1, startTime=2026-11-23 00:00:00, endTime=2026-11-23 23:59:59, agentCode, centerCode, countryId=1
- R: countTime,centerCode,cenetrName,agentCode,agentName,sumBillcode,billcodeArrive,percentArrive,billcodeOut,percentOut,percentSum,orderOrigin,orderOriginName
`businessIndicatorIndex/ePopMonitoringReport`
- Q: bi:detail/bus_epop_monitor_count ; bi:detail/bus_epop_monitor_sum
- P: current=1, size=20, groupByKey, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
- R: shouldTakeQty,takenQty,notTakenQty,registeredProblemQty,unregisteredProblemQty
`businessIndicatorIndex/yoyiReport`
- Q: bi:detailDir/datacabin/detail/sdp_post_report_detail
`businessIndicatorIndex/AgingAnalysis`
- Q: bi:detail/fulltime_aging_sign_sum ; bi:detail/fulltime_aging_sign_total
- P: current=1, size=20, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, statistics, queryDimension, takingDimension, signDimension
- R: oprateTime1,totalNum,signDaysNum1,signDaysNum2,signDaysNum3,signDaysNum4,signDaysNum5,signDaysNum6,signDaysNum7,signDaysNum8,oprateTime0,oprateNum0,oprateTime2,oprateNum1,oprateTime3,oprateNum2,oprateTime4,oprateNum3,oprateTime5,oprateNum4,oprateTime6,oprateNum5,oprateTime7,oprateNum6,oprateTime8,oprateNum7,oprateTime9,oprateNum8
`businessIndicatorIndex/networkTrackingInfo`
- Q: bi:detailDir/datacabin/detail/full_waybill_detail
`businessIndicatorIndex/CollectTimelyRate`
- Q: bi:detail/timely_collection_rate_collect_network ; bi:detail/timely_collection_rate_collect_total_new
`businessIndicatorIndex/SendArriveOnTimeDetail`
- Q: bi:detailDir/businessin/truncLine_rate-total/truncLine_rate_detail
- R: datetime,shipmentno,vehicle_linename,vehiclelinename,vehiclelinecode,linename,totalmileage,tasktype,startparentnetworkname,startproviderdesc,startcentername,endparentnetworkname,endproviderdesc,endcentername,operationmodel,platenumber,vehicletypename,planneddeparturetime,actualdeparturetime,ispunctuality,plannedarrivaltime,arrivaltimewanted,actualarrivaltime,islate,plandrivingtime,actualdrivingtime,istimeout,timevalue
`businessIndicatorIndex/TimeOfUploadNetwork`
- Q: bi:detailDir/businessin/operate/upload_in_time_new ; bi:detailDir/businessin/operate/upload_in_time_sum
`businessIndicatorIndex/CenterToPiece`
- Q: bi:detail/bus_centerarrperiod_total ; bi:detail/bus_centerarrperiod_sum
`operatingPlatformIndex/hubsTwoSegmentCode`
- Q omitidas: 1
- P: current=1, size=20, networkCode, networkSecondCode, packageNumberList
`operatingPlatformIndex/transformPost`
- Q omitidas: 1
- P: current=1, size=20
`crisbiIndex/DriverSigned`
- Q: bi:detail/driver_sign_total ; bi:detail/driver_sign_sum
`crisbiIndex/OperationPeriod`
- Q: bi:detail/opt_networkcode_distributed_total ; bi:detail/opt_networkcode_distributed_update
- P: current=1, size=20, timeType=1, groupKey=network, scanType, dateType=day, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
- R: refreshtime,sysTime
`operatingPlatformIndex/interceptExpress`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, registrationNetworkId
`operatingPlatformIndex/returnAndForwardMaintain`
- Q omitidas: 1
- P: current=1, size=20, applyNetworkId, applyTimeFrom=2026-11-25 00:00:00, applyTimeTo=2026-11-25 23:59:59, status
- R: waybillNo,transferWaybillNo,applyTypeCode,applyTypeName,packageChargeWeight,totalFreight,settlementCode,settlementName,newPackageChargeWeight,newTotalFreight,newSettlementCode,newSettlementName,senderName,senderMobilePhone,senderProvinceId,senderProvinceName,senderCityId,senderCityName,senderAreaId,senderAreaName,senderTownship,senderStreet,senderDetailedAddress,receiverName,receiverMobilePhone,receiverProvinceId,receiverProvinceName,receiverCityId,receiverCityName,receiverAreaId …(+77)
`operatingPlatformIndex/electronicPackagePrinting`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, packNetworkCode
- R: id,createTime,packageNumber,firstName,firstCode,unpackNetworkCode,unpackNetworkName,printTimesNumber,packNetworkCode,packNetworkName,createByName,isUsed,whetherDirectPacks,packageAttributes,abolishDesc,abolishStatus
`operatingPlatformIndex/twoSegmentCodePackagePrinting`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, packNetworkCode
- R: id,packageNumber,packageCode,unpackNetworkName,unpackNetworkCode,printTimesNumber,createTime,createByName,packNetworkName,packNetworkCode,isUsed,abolishDesc,abolishStatus
`operatingPlatformIndex/fm-handoverPrint`
- Q omitidas: 1
- P: current=1, size=500, scanTime=1, status, scanNetworkCode, startScanTime=2026-11-25 00:00:00, endScanTime=2026-11-25 23:59:59
`operatingPlatformIndex/endPackPrint`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-19 00:00:00, endTime=2026-11-25 23:59:59, packNetworkCode
`crisbiIndex/DistributeMonitor`
- Q: bi:detail/dispatch_monitor_total ; bi:detail/dispatch_monitor_sum
`crisbiIndex/ReceivingMonitor`
- Q: bi:detail/takingbyday_total ; bi:detail/takingbyday_sum
`crisbiIndex/DriverSignedNew`
- Q: bi:detail/driver_sign_finance_total ; bi:detail/driver_sign_finance_sum
`operatingPlatformIndex/CenterWeightRate`
- Q: bi:detail/opt_center_weight_total
- P: current=1, size=20, groupByKey, distributeCode, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, modelName
`operatingPlatformIndex/returnHandover`
- Q omitidas: 1
- P: current=1, size=20, timeType=1, handoverNumbers, startHandoverDate=2026-11-25, endHandoverDate=2026-11-25
`operatingPlatformIndex/waybillStatusConstantlyNew`
- Q omitidas: 1
- P: current=1, size=20, startDate=2026-11-25 00:00:00, endDate=2026-11-25 23:59:59, scanSiteCode, scanType, billType, billNoList, signType
`crisbiIndex/CompensateRate`
- Q: bi:detail/opt_lost_compensate_total ; bi:detail/opt_lost_compensate_sum
- R: warningTime,dutyAgentCode,dutyAgentName,dutyCode,dutyName,totalCnt,dealCnt,signCnt,overCnt,noSignCnt,noDealCnt,dealRate,dateType,startTime,endTime,isInclude
`crisbiIndex/CenterArrivalWarning`
- Q: bi:detail/bus_center_warning_total ; bi:detail/bus_center_warning_sum
- R: dataTime,providerId,providerDesc,agentCode,agentName,centerCode,centerName,arrType,orderSourceName,expressTypeCode,expressTypeName,shouldArrivecarCount,realArrivecarCount,totalCount,total1h,total2h,total3h,total4h,total5h,total6h,total7h,total8h,total9h,total10h,total11h,total12h,total13h,total14h,total15h,total16h …(+8)
`transportPlatformIndex/lineMainNew`
- Q omitidas: 2
- P: current=1, size=20, timeType=1, startDate=, endDate=, isEnable
- R: id,code,name,lineSimpleName,lineSimpleNameSub,vehiclelineType,transportType,shifts,grade,startId,startCode,startName,endId,endCode,endName,operationModel,effectiveDate,expirationDate,workingDay,vehicleGroupid,vehicleTypegroup,cnt,carCnt,mileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,isEnable,plannedDepartureTime …(+94)
`transportPlatformIndex/lineBranchNew`
- Q omitidas: 1
- P: current=1, size=20, isEnable, timeType=1, startDate=, endDate=, queryAll
- R: id,mainId,code,name,vehiclelineType,shifts,lineType,startId,startCode,startName,endId,endCode,endName,operationModel,effectiveDate,expirationDate,workingDay,vehicleGroupid,vehicleTypegroup,cnt,carCnt,mileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,isEnable,plannedDepartureTime,plannedArrivalTime,remark …(+35)
`transportPlatformIndex/lineSection`
- Q omitidas: 1
- P: current=1, size=20, isEnable
- R: id,code,name,startId,startCode,startName,endId,endCode,endName,isEnable,speed,mileage,usetime,totalMileage,createBy,createByName,createTime,updateBy,updateByName,updateTime,roadBridgeCost
`smartDeviceIndex/TwoSegmentCode`
- Q omitidas: 1
- P: current=1, size=20, provinceId, provinceName, cityId, cityName
`transportPlatformIndex/shiftReceiptWarehouseNew`
- Q omitidas: 1
- P: current=1, size=20, isEnables
`transportPlatformIndex/shiftWarehousePieceNew`
- Q omitidas: 1
- P: current=1, size=20, isEnables
- R: id,shiftCode,networkCode,networkId,networkName,region,agentArea,province,auditByName,auditTime,upNetworkCode,upDistributionCode,networkType,networkTypeName,warehouseStartTime,warehouseEndTime,applyDay,startTime,endTime,status,createByName,createTime,latestArrivalTime,dispatchTime,dispatchEndTime,dispatchStartTime,updateByName,updateTime,isDelete,franchiseeCode …(+10)
`serviceQualityIndex/outboundHome`
- Q: bi:detail/outbound_stat_sum ; bi:detail/outbound_stat_total
- P: countAgentCode, countNetworkCode, current=1, size=20
- R: inputNoTaking,deliverNoTaking,inputMissTaking,takedNoSend,sendNoArrival
`serviceQualityIndex/abnormalConfig`
- Q omitidas: 1
- P: current=1, size=20
- R: id,type,name,level,remark,isConfig,createByPhone,firstTypeId,notifies,createByName,createTime,updateByName,updateTime
`serviceQualityIndex/abnormalTable`
- Q omitidas: 1
- P: current=1, size=20, codes, flag, abnormalTypeId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, name, type=, isForeignRelated
`serviceQualityIndex/endQuery`
- Q omitidas: 1
- P: current=1, size=20, timeType=1, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
- R: id,waybillNo,endCode,endCodeDesc,source,sourceDesc,networkCode,networkName,agencyNetworkCode,agencyNetworkName,leagueNetworkCode,leagueNetworkName,isDelete,isDeleteDesc,endTime,updateTime,isOperation,isOperationDesc,isSign,isSignDesc,signTime,paymentStatus,totalFreight,insuredAmount,deliveryTime,firstTypeId,firstTypeCode,firstType,secondTypeId,secondTypeCode …(+33)
`serviceQualityIndex/typeConfig`
- Q omitidas: 1
- P: current=1, size=20
- R: id,name,code,firstId,firstName,firstCode,transferOrderOwner,reminderCount,treatmentLimitation,kwaiTreatmentLimitation,vipTreatmentLimitation,isEnable,updateBy,updateByName,updateTime,isSkipHoliday,outsideShow,isAllocateDriver
`serviceQualityIndex/customerTypeConfig`
- Q omitidas: 1
- P: current=1, size=20, networkCodes
- R: id,customerId,customerName,customerCode,networkId,networkCode,networkName,roleId,roleName,roleTypes,types,updateBy,updateByName,updateTime,createBy,createByName,createTime
`serviceQualityIndex/workOrderConfiguration`
- Q omitidas: 1
- P: current=1, size=20
`serviceQualityIndex/callCenterConfig`
- Q omitidas: 1
- P: current=1, size=20, role, startTime=, endTime=
- R: id,code,name,providerId,providerDesc,mobile,departmentId,departmentName,networkId,networkType,networkCode,networkName,role,roleName,serviceType,postId,postName,seatExtensionNumber,sex,skillGroup,stSkillGroup,createBy,updateBy,createByName,updateByName,createTime,updateTime,isDelete,isEnable,isCallable
`serviceQualityIndex/ordinaryOrder`
- Q omitidas: 1
- P: current=1, size=20, waybillType, acceptNetworkCode, registrationStartTime=2026-11-25 00:00:00, registrationEndTime=2026-11-25 23:59:59, customerOrderIds, waybillNos, timeTypeFlag=1, type=1
`serviceQualityIndex/compensateOrder`
- Q omitidas: 1
- P: current=1, size=20, acceptNetworkCode, registrationStartTime=2026-11-25 00:00:00, registrationEndTime=2026-11-25 23:59:59, customerOrderIds, waybillNos, timeTypeFlag=1, type=1
`serviceQualityIndex/ordinaryHandle`
- Q omitidas: 1
- P: current=1, size=20, waybillType, registrationStartTime=2026-11-25 00:00:00, registrationEndTime=2026-11-25 23:59:59, customerOrderIds, waybillNos, timeTypeFlag=1, type=3
`serviceQualityIndex/problemRecord`
- Q omitidas: 1
- P: current=1, size=20, registrationNetworkCode, startDate=2026-11-25 00:00:00, endDate=2026-11-25 23:59:59, customerOrderIds, waybillNos
`serviceQualityIndex/abnormalType`
- Q omitidas: 1
- P: current=1, size=20
- R: id,type,name,level,remark,isConfig,createByPhone,firstTypeId,notifies,createByName,createTime,updateByName,updateTime
`serviceQualityIndex/configurationOfProblem`
- Q omitidas: 1
- P: current=1, size=20, firstLevelId, secondLevelId
`serviceQualityIndex/problemPieceQuery`
- Q omitidas: 1
- P: current=1, size=20, searchType=1, problePieceStatus, probleTypeSubjectId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
- R: id,code,waybillNo,customerOrderId,receiveNetworkId,receiveNetworkName,registrationNetworkId,registrationNetworkName,probleTypeId,probleTypeName,probleTypeSubjectId,probleTypeSubjectName,problePieceStatus,statusDesc,isNewReply,createByName,createTime,replyNum,probleDescription,urls,registrantPhone,registrantTelephone,receiveNetworkParentId,receiveNetworkParentName,receiveNetworkParentCode,registrationNetworkParentId,registrationNetworkParentName,registrationNetworkParentCode,problePieceSource,problePieceSourceDesc …(+31)
`serviceQualityIndex/problemPieceQueryCenter`
- Q omitidas: 1
- P: current=1, size=20, problePieceStatus, probleTypeSubjectId, isRegistration, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
- R: id,code,waybillNo,customerOrderId,receiveNetworkId,receiveNetworkName,registrationNetworkId,registrationNetworkName,probleTypeId,probleTypeName,probleTypeSubjectId,probleTypeSubjectName,problePieceStatus,statusDesc,isNewReply,createByName,createTime,replyNum,probleDescription,urls,registrantPhone,registrantTelephone,receiveNetworkParentId,receiveNetworkParentName,receiveNetworkParentCode,registrationNetworkParentId,registrationNetworkParentName,registrationNetworkParentCode,problePieceSource,problePieceSourceDesc …(+31)
`serviceQualityIndex/headlessExpress`
- Q omitidas: 2
`serviceQualityIndex/arbitrationMyApply`
- Q omitidas: 1
- P: current=1, size=20, dateType=0, createNetworkCode, startDate=2026-11-25 00:00:00, endDate=2026-11-25 23:59:59, firstId, waybillNos, secondId
`serviceQualityIndex/arbitrationMyDuty`
- Q omitidas: 1
- P: current=1, size=20, dateType=0, responsibilityNetworkCode, startDate=2026-11-25 00:00:00, endDate=2026-11-25 23:59:59, firstId, waybillNos, secondId
- R: id,code,waybillNo,firstTypeId,firstTypeCode,firstType,secondTypeId,secondTypeCode,secondType,exceptionDesc,status,responsibilityConfirmStatus,arbitrationReplyStatus,appealReplyStatus,createNetworkId,createNetworkCode,createNetworkName,createParentId,createParentCode,createParentName,createTime,complaintNetworks,responsibilityNetworks,responsibilityParents,goodsTypeName,goodsValue,goodsName,arbitrationAwardTime,updateTime,appealTime …(+46)
`serviceQualityIndex/platOrderBoard`
- Q omitidas: 2
- P: startDate=2026-11-22, endDate=2026-11-22, proxyNetworkCode, startDate=2026-11-16, trend, metricCode
- R: statDate,metricCode,numerator,denominator,rate
`serviceQualityIndex/servicequalityMail`
- Q omitidas: 2
`serviceQualityIndex/abnormalTrack`
- Q omitidas: 1
- P: current=1, size=20, status, codes, flag, abnormalTypeId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, name, type=, isForeignRelated
`serviceQualityIndex/emailReport`
- Q omitidas: 1
- P: current=1, size=20, timeType=1, time=1, startTime=2026-10-26 00:00:00, endTime=2026-11-25 23:59:59, numberType
`serviceQualityIndex/abnomalReport`
- Q omitidas: 1
- P: current=1, size=20, involvedAgentCode, searchType=1, abnormalTypeId, abnormalType, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
`serviceQualityIndex/brazilsigninReport`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-10-26 00:00:00, endTime=2026-11-25 23:59:59, waybillNos, workOrderNos
`serviceQualityIndex/brazilcomplaintReport`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-11 00:00:00, endTime=2026-11-25 23:59:59, waybillNos, workOrderNos
`integratedServicesIndex/NewReceivingManagement`
- Q omitidas: 1
- P: current=1, size=20, useNetworkId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, materialId, timeType=2
`integratedServicesIndex/StockUpdateDetails`
- Q omitidas: 1
- P: current=1, size=20, networkId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`integratedServicesIndex/NewStockManagement`
- Q omitidas: 1
- P: current=1, size=20, networkId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, inputWarehouseNetworkId
`integratedServicesIndex/NewWarehouseManagement`
- Q omitidas: 1
- P: current=1, size=20, purchaseNetworkId, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, networkName, networkId, materialId, materialName, outWarehouseNetworkId
`integratedServicesIndex/NewStoreInventory`
- Q omitidas: 1
- P: current=1, size=20, networkId
`serviceQualityIndex/whatsappLog`
- Q omitidas: 1
- P: current=1, size=20, queryType, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59
`integratedServicesIndex/Centerforplay`
- Q omitidas: 1
- P: current=1, size=20, deliveryTimeStart=2026-08-27 00:00:00, deliveryTimeEnd=2026-11-25 23:59:59, waybillNos, orderNos
`integratedServicesIndex/DistributionManagement`
- Q omitidas: 1
- P: current=1, size=20, networkId
`integratedServicesIndex/BusinessNotice`
- Q omitidas: 1
- P: current=1, size=20
`integratedServicesIndex/ReleaseNotice`
- Q omitidas: 1
- P: current=1, size=20
`transportPlatformIndex/flightManagement`
- Q omitidas: 1
- P: current=1, size=20
- R: id,flightCode,startThreeCharCode,endThreeCharCode,startAiportName,endAiportName,freightForwarderName,startNetworkCode,startNetworkName,endNetworkCode,endNetworkName,planFlyingTime,planLandingTime,pickType,status,sendTransportTime,pickTransportTime,effectiveDate,expirationDate,shifts,remark,createByName,createTime,updateByName,updateTime,spanDays,airlineCompany,consignee,consigneePhone,durationTakeDelivery …(+3)
`transportPlatformIndex/monitoringSearch`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/mainLineTransTime`
- Q omitidas: 2
- P: current=1, size=20, statisticalType, onTimeType=1, startDate=2026-10-25, endDate=2026-11-24, countryId=1
- R: carrierId,carrierName,supplierType,agencyId,agencyCode,agencyName,shipmentCount,ontimeCount,lateCount,ontimePercent,dayList
`transportPlatformIndex/unsealVehicleReport`
- Q omitidas: 1
- P: current=1, size=20, shipmentType, shipmentNos, lockBillCodes, unlockBillCodes, plannedDepartureStartTime=2026-11-25 00:00:00, plannedDepartureEndTime=2026-11-25 23:59:59
`transportPlatformIndex/miniBranchTaskTrackSearch`
- Q omitidas: 1
- P: current=1, size=20, shipmentNos, startDepartureTime=2026-11-25 00:00:00, endDepartureTime=2026-11-25 23:59:59, startActualDepartureTime=null, endActualDepartureTime=null
`transportPlatformIndex/driverSign`
- Q omitidas: 1
- P: current=1, size=20, signStartTime=2026-11-25T00:00:00, signEndTime=2026-11-25T23:59:59
- R: id,shipmentId,shipmentNo,shipmentName,vehiclelineName,trackType,plateNumber,trailerNumber,sortNum,networkId,networkCode,networkName,signTime,longitude,latitude,phone,openid,source,supplement,processStatus,createBy,createByName,createTime,updateBy,updateByName,updateTime,again,financialCenterCode,financialCenterDesc,driverName …(+8)
`transportPlatformIndex/signedException`
- Q omitidas: 1
- P: current=1, size=20, startSignTime=2026-11-25 00:00:00, endSignTime=2026-11-25 23:59:59
`transportPlatformIndex/blTransportAgingAnalyse`
- Q omitidas: 1
- P: current=1, size=20, startPlannedDepartureTime=2026-11-25 00:00:00, endPlannedDepartureTime=2026-11-25 23:59:59
- R: shipmentNo,shipmentState,shipmentName,runShipmentName,roadSection,isStop,sortNum,businessAttribute,shifts,operationModel,mileage,plateNumber,vehicletypeName,carrierName,carrierShortName,carrierType,agencyStartDesc,agencyStartCode,agencyEndDesc,agencyEndCode,startNetworkCode,startNetworkName,arriveNetworkCode,arriveNetworkName,lockTime,stopPlannedDepartureTime,stopActualDepartureTime,actualDepartureLateTime,isDepartureLate,assessDepartureLateTime …(+19)
`transportPlatformIndex/flightQuantityStatistics`
- Q omitidas: 1
- P: current=1, size=20, startDate=2026-11-24, endDate=2026-11-24
`transportPlatformIndex/branchLineException`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`transportPlatformIndex/airportManagement`
- Q omitidas: 1
- P: current=1, size=20
- R: id,airportName,threeCharCode,fourCharCode,country,city,outAssemblyTime,inArrangeTime,remark,createByName,createTime,updateByName,updateTime,airNetworkCode,airNetworkName,airDistance,duration,networkOptTime
`transportPlatformIndex/networkManagement`
- Q omitidas: 1
- P: current=1, size=20, isEnable
- R: id,name,code,parentNetworkId,parentNetworkCode,parentNetworkName,signatureCode,cnName,enName,countryId,countryCode,countryDesc,countryThreeCode,regionalId,regionalDesc,areaInfoId,areaInfoDesc,providerId,providerDesc,cityId,cityDesc,areaId,areaDesc,principal,mobile,telephone,financialCenterId,financialCenterCode,financialCenterDesc,functionTypeId …(+56)
`transportPlatformIndex/bookingManagement`
- Q omitidas: 1
- P: current=1, size=20
- R: id,bookNo,startAirport,endAirport,startThreeCode,endThreeCode,startAgencyCode,endAgencyCode,startAgencyName,endAgencyName,startNetworkName,endNetworkName,startNetworkCode,endNetworkCode,startCity,endCity,startCityId,endCityId,shift,supplerCode,supplerName,supplerEffectiveDate,supplerExpirationDate,bookingWeight,bookingNum,enable,createBy,createByName,createTime,updateBy …(+4)
`transportPlatformIndex/miniBranchTask`
- Q omitidas: 1
- P: current=1, size=20, startDepartureTime=2026-11-25 00:00:00, endDepartureTime=2026-11-25 23:59:59, startArrivalTime=2026-11-25 00:00:00, endArrivalTime=2026-11-25 23:59:59
`transportPlatformIndex/mainLineDriver`
- Q omitidas: 1
- P: current=1, size=20, startNetworkCode, endNetworkCode, isOutage
`transportPlatformIndex/branchLineDriver`
- Q omitidas: 1
- P: current=1, size=20, isOutage
- R: id,driveCpf,registNumber,cardNo,cardUnit,driverBirDate,driverFname,driverMname,license,licenseDate,licenseValidity,cardValidity,cardExpireDate,licenseSafeCode,registerCode,licenseType,fleetRelation,mopp,moppDate,driverSafeDate,driverAddress,dhouseNumber,driverInfo,driverZipCode,driverEmail,dareaCode,driverPhone,vehicleState,vehicleBlock,ownerState …(+43)
`transportPlatformIndex/cartMain`
- Q omitidas: 1
- P: current=1, size=20, startNetworkCode, endNetworkCode, isOutage
`transportPlatformIndex/branchLineCart`
- Q omitidas: 1
- P: current=1, size=20, isOutage
- R: id,plateNumber,vehicleBelongCode,vehicleBelongName,belongNetworkCode,belongNetworkName,carrierId,carrierName,carrierType,vehicleTypeCode,vehicleTypeName,vehicleBodyCode,vehicleBodyName,vin,engineNo,auditStatus,auditRemark,auditId,auditer,auditDate,vehicleClassId,vehicleClassName,insideLength,insideWidth,insideHeight,outsideLength,outsideWidth,outsideHeight,curbWeight,loadWeight …(+132)
`transportPlatformIndex/driverLevel`
- Q omitidas: 1
- P: current=1, size=20, enable
`transportPlatformIndex/branchLineCarrier`
- Q omitidas: 1
- P: current=1, size=20, carrierStatus
- R: id,carrierCode,carrierStatus,openStatus,licenseStatus,carrierShortName,carrierName,carrierType,carCount,carrierAttribute,manageAttribute,linkman,contact,contactTitle,contactId,contactAddress,email,bankName,bankNo,licenseStartTime,licenseEndTime,legalPerson,legalPersonIdNo,reditCode,businessScope,idFacePath,idBackPath,licensePath,financialCenterCode,financialCenterName …(+11)
`transportPlatformIndex/carrierNetwork`
- Q omitidas: 1
- P: current=1, size=20
- R: id,carrierShortName,carrierName,carrierType,supplierType,status,linkman,contact,contactTitle,contactId,contactAddress,email,bankName,bankNo,manageAttribute,companyNature,licenseStartTime,licenseEndTime,legalPerson,legalPersonIdNo,taxNo,organizationCode,businessScope,idFacePath,idBackPath,licensePath,carCount,auditStatus,auditRemark,auditId …(+9)
`transportPlatformIndex/carrierTemporary`
- Q omitidas: 1
- P: current=1, size=20
- R: id,carrierShortName,carrierName,carrierType,supplierType,status,linkman,contact,contactTitle,contactId,contactAddress,email,bankName,bankNo,manageAttribute,companyNature,licenseStartTime,licenseEndTime,legalPerson,legalPersonIdNo,taxNo,organizationCode,businessScope,idFacePath,idBackPath,licensePath,carCount,auditStatus,auditRemark,auditId …(+9)
`transportPlatformIndex/carrierCheck`
- Q omitidas: 1
- P: current=1, size=20, violationDateAll=2026-11-18,2026-11-, shipmentNos, reportScene, violationTypeId, violationTypeName, violationDateStart=2026-11-18, violationDateEnd=2026-11-25, createTimeStart=undefined, createTimeEnd=undefined
`transportPlatformIndex/exceptionTypeConfig`
- Q omitidas: 1
- P: current=1, size=20
- R: id,excType,category,driverSelect,carrierSelect,jmsSelect,status,remark,createBy,createByName,createTime,updateBy,updateByName,updateTime,isNotReduce
`transportPlatformIndex/taskExceptionManagement`
- Q omitidas: 1
- P: current=1, size=20, timeType=1, startTime=2026-11-25 00:00:00, endTime=2026-11-26 23:59:59, isEnable
- R: id,shipmentNo,lineName,shipmentName,shipmentState,businessAttribute,plannedDepartureTime,actualDepartureTime,plannedArrivalTime,actualArrivalTime,delayTime,exceptionType,exceptionTypeName,departExceptionType,startCode,startName,endCode,endName,exceptionRoad,exceptionStartTime,exceptionEndTime,duration,exceptionDesc,carrierId,carrierName,exceptionStartImg,exceptionEndImg,exceptionAmapBaiduImg,exceptionOtherImg,sourceType …(+60)
`transportPlatformIndex/dispatchTaskManagement`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/carrierExre`
- Q omitidas: 1
- P: current=1, size=20, violationDateAll=2026-11-18,2026-11-, shipmentNos, reportScene, violationTypeId, violationTypeName, violationDateStart=2026-11-18, violationDateEnd=2026-11-25, createTimeStart=undefined, createTimeEnd=undefined
`transportPlatformIndex/carrierType` (sem botão Consultar)
- R: id,violationTypeName,systemBasisConfig,violationDetail,state,createBy,createByName,createTime,updateBy,updateByName,updateTime
`transportPlatformIndex/brancTaskTrackSearch`
- Q omitidas: 1
- P: current=1, size=20, startDepartureTime=2026-11-25 00:00:00, endDepartureTime=2026-11-25 23:59:59
- R: id,shipmentNo,distributionType,businessAttribute,shipmentName,lineId,lineCode,lineName,shifts,vehicleGroupid,vehicleTypegroup,actualVehicleGroupid,actualVehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,standardSpeed,actualMileage,actualTotalRuntime,actualStandardSpeed,plannedDepartureTime,plannedArrivalTime,actualDepartureTime …(+50)
`transportPlatformIndex/branchTaskNew`
- Q omitidas: 1
- P: current=1, size=20, startDepartureTime=2026-11-25 00:00:00, endDepartureTime=2026-11-25 23:59:59, shipmentState
- R: id,shipmentNo,distributionType,businessAttribute,shipmentName,lineId,lineCode,lineName,shifts,vehicleGroupid,vehicleTypegroup,actualVehicleGroupid,actualVehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,standardSpeed,actualMileage,actualTotalRuntime,actualStandardSpeed,plannedDepartureTime,plannedArrivalTime,actualDepartureTime …(+38)
`transportPlatformIndex/branchLineFreightSet`
- Q omitidas: 1
- P: current=1, size=20
- R: id,code,name,contractNo,carrierId,carrierType,carrierName,quotationModel,lineType,lineCode,lineName,shifts,startNetworkId,startNetworkCode,startNetworkName,endNetworkId,endNetworkCode,endNetworkName,pointNetworkIds,pointNetworkCode,pointNetworkName,vehicleTypeId,businessAttribute,vehicleTypeName,vehiclePlateNumber,vehicleBrand,axleNumber,coldChain,biddingLine,operationModel …(+45)
`transportPlatformIndex/branchLineDataCheck`
- Q omitidas: 1
- P: current=1, size=20, timeType=3, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59
`transportPlatformIndex/monitoringRecords`
- Q omitidas: 1
- P: current=1, size=20, createStartTime=2026-11-25 00:00:00, createEndTime=2026-11-25 23:59:59
- R: uid,shipmentNo,shipmentName,startCode,startName,endCode,endName,shipmentGrisType,plateNumber,driverName,grisStatus,apiStatus,businessAttribute,createByName,createTime,createBy,errorMsg
`transportPlatformIndex/tollMaintenance`
- Q omitidas: 1
- P: current=1, size=20, queryTimeType=1, startTime=2026-11-25, endTime=2026-11-25
`transportPlatformIndex/regularPlan`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59, change
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/overtimePlan`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59, change
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/dispatchRegular`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59, businessAttribute
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/dispatchOvertime`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-26 23:59:59, businessAttribute
- R: id,shipmentNo,vehiclelineType,businessAttribute,shipmentType,quotationModel,shipmentName,shipmentSimpleName,vehiclelineId,vehiclelineCode,vehiclelineName,shifts,transportType,operationModel,vehicleGroupid,vehicleTypegroup,startId,startCode,startName,endId,endCode,endName,cnt,mileage,totalGoogleMileage,totalRuntime,totalIntransittime,spanDays,standardSpeed,plannedDepartureTime …(+99)
`transportPlatformIndex/lineMainLog`
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, moduleType
- R: id,identifier,action,identifierName,operator,staffNo,networkCode,networkName,createTime,bizType,refId
`transportPlatformIndex/operateLogNew`
- Q omitidas: 1
- P: current=1, size=20, startDateTime=2026-11-25 00:00:00, endDateTime=2026-11-25 23:59:59
- R: id,shipmentNo,operateType,operaterId,operaterName,operateTime,hasDetail,operateDetail,operateStatus,carrierName,startNetworkName,financialCenterDesc,operatorNetwork
`transportPlatformIndex/zxSignedException`
- Q omitidas: 1
- P: current=1, size=20, startSignTime=2026-11-25 00:00:00, endSignTime=2026-11-25 23:59:59
`transportPlatformIndex/driverSignManagement`
- Q omitidas: 1
- P: current=1, size=20, signStartTime=2026-11-25 00:00:00, signEndTime=2026-11-25 23:59:59
- R: id,shipmentId,shipmentNo,shipmentName,signType,plateNumber,signTime,networkCode,networkName,driverName,phone,openId,deviceId,source,signPicImg,ossUrl,createBy,createByName,createTime,shipmentSimpleName,appVersion,firstDeviceFlag
`transportPlatformIndex/transportSynthesizeReport`
- Q omitidas: 1
- P: current=1, size=20, plannedDepartureStartTime=2026-11-24 00:00:00, plannedDepartureEndTime=2026-11-25 23:59:59
- R: shipmentNo,shipmentState,shipmentName,businessAttribute,distributionType,shifts,mileage,plateNumber,vehicletypeName,carrierName,carrierType,carrierShortName,driverName,driverContact,sendNetworkCode,sendNetworkName,sendAllianceBusiness,sendRegionalAgent,loadingScanEndTime,loadingScanStartTime,loadingScanTotalTime,isLoadingExceedTwenty,scanTime,plannedDepartureTime,actualDepartureTime,driverSignOutTime,arriveNetworkCode,arriveNetworkName,arriveAllianceBusiness,arriveRegionalAgent …(+21)
`transportPlatformIndex/mainOrderPickup`
- Q omitidas: 1
- P: current=1, size=20, shipmentState, actualLandingStartTime=undefined, actualLandingEndTime=undefined
`transportPlatformIndex/branchLineTransTime` (sem botão Consultar)
- Q omitidas: 2
- P: current=1, size=20, statisticType, ontimeType=1, startTime=2026-10-24, endTime=2026-11-23, startFranchisesCode, endFranchisesCode, countryId=1
- R: startFranchisesCode,startFranchisesName,startCode,startName,endFranchisesCode,endFranchisesName,endCode,endName,shipmentNo,shipmentName,totalCount,ontimeCount,lateCount,ontimePercent,daysData,carrierId,carrierType,carrierName,lateCount0,totalCount0,ontimePercent0,sendDate0,lateCount1,totalCount1,ontimePercent1,sendDate1,lateCount2,totalCount2,ontimePercent2,sendDate2 …(+112)
`transportPlatformIndex/mainOrderDelivery`
- Q omitidas: 1
- P: current=1, size=20, inputStartTime=undefined, inputEndTime=undefined
`transportPlatformIndex/claimReporting`
- Q omitidas: 1
- P: current=1, size=20, eventTimeBegin=2026-11-25 00:00:00, eventTimeEnd=2026-11-25 23:59:59
`transportPlatformIndex/taskRequestBackInfo`
- Q omitidas: 1
- P: current=1, size=20, grisStatus, createStartTime=2026-11-25 00:00:00, createEndTime=2026-11-25 23:59:59
- R: id,shipmentNo,shipmentName,grisStatus,idTrecho,numeroSM,integracaoSM,previsaoInicioTime,previsaoChegadaTime,dataInicioTime,dateFimTime,carregado,valorCarga,metodoInicio,pesoCarga,escolta,placaVeiculo,frotaVeiculo,idRastreadorVeiculo,idTecnologia,status,cause,createTime

## Abas internas
Lidas em 26/11/2026. Em 75 telas com mais de uma opção listada, o robô abriu **104 abas internas** (3 dessas telas não têm aba interna, só botões de opção, que não foram clicados). Em cada aba anotou filtros e colunas e clicou em **Consultar** com os filtros padrão: 73 fizeram consulta e em 71 deu para ler os parâmetros. Nenhum conteúdo de tabela foi guardado.
Legenda: **F** filtros · **C** colunas · **Q** consulta · **P** parâmetros.

**Relatório Operacional do Centro** `dataCabinndex/centerOperationReport`
- Aba “Detalhes” (sem Consultar)
- F: ID VIAGEM; Número da Remessa; Número da saca; Pedido Único; Saco de Transbordo; Se há mistura de pacotes; Despachado; Chegou; Partida tardia; Chegada atrasada; Descarregado; Centro de Destino da Remessa; Tipo do ID Viagem; Tipos de carga consolidada; Tipo de entrada e saída; Enviado para a Próxima Estação; Recebido na Próxima Estação; Horário Planejado de Saída da Origem da Rota; Horário Planejado de Chegada ao Destino da Rota; Horário Real de Saída da Origem da Rota; Horário Real de Chegada ao Destino da Rota; Horário do Bipe do Descarregamento no Destino da Rota; Origem da Rota; Destino da Rota
- C: ID VIAGEM; Nome da tarefa; Área de Origem; Origem da Rota; Código da Origem da Rota; Área de Destino; Destino da Rota; Código do Destino da Rota; Tipo do ID Viagem; Horário Planejado de Saída da Origem da Rota; Horário Planejado de Chegada ao Destino da Rota; Horário Real de Saída da Origem da Rota; Horário Real de Chegada ao Destino da Rota; Horário de Início do Descarregamento no Destino da Rota; Despachado; Chegou; Partida tardia; Chegada atrasada; Descarregado; Tipos de carga consolidada; Número da Remessa; Número da saca; 3 Segmentos; Código da Etiqueta do Pacote; Peso; Pedido Único; Pedido de Saco Misto; Saco de Transbordo; Horário do Bipe do Carregamento na Origem da Rota; Horário do Bipe do Descarregamento no Destino da Rota; Centro de Destino da Remessa; Tipo de entrada e saída; Enviado para a Próxima Estação; Recebido na Próxima Estação
**Taxa de consolidação de pacotes para transferência** `dataCabinndex/TransitPackageRate`
- Aba “Detalhes”
- F: Data; Número da Remessa; SC
- C: Data; Nome da regional; SC (Nome do PDD); Número da Remessa; Peso(kg); Comprimento, largura e altura (cm); Base de coleta; Mecanismo final; Nome do cliente; Código do cliente; Tipo de produto; Peso de chegada no centro (KG); Peso recebido no centro de distribuição (KG); Peso na entrada no armazém (KG); Peso do pedido (KG); Peso máximo (KG); Origem do peso máximo; É menor que 3kg; É líquido/frágil
- Q: bi:detail/dac_transfer_bagging_detail
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, siteCode, countryId=1
**Taxa de formação de sacos na saída** `dataCabinndex/TransitPackageRateOut`
- Aba “Detalhes”
- F: Data; Número da Remessa; SC; Dimensão de Direção
- C: Data; Nome da regional; SC (Nome do PDD); Número da Remessa; Peso(kg); Comprimento, largura e altura (cm); Base de coleta; Mecanismo final; Nome do cliente; Código do cliente; Tipo de produto; Dimensão de Direção; Peso de chegada no centro (KG); Peso recebido no centro de distribuição (KG); Peso na entrada no armazém (KG); Peso do pedido (KG); Peso máximo (KG); Origem do peso máximo; É menor que 3kg; É líquido/frágil
- Q: bi:detail/dac_transfer_bagging_out_detail
- P: current=1, size=20, networkType, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, siteCode, countryId=1
**Consulta de Informações da Esteira Cruzada > Capacidade de triagem central** `crisbiIndex/CenterSortingVolume`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Nome da filial; Dispositivo No.; Código do plano de triagem; Modo de Operação; Número da Estação de Fornecimento; Entrada; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações da Esteira Cruzada > Capacidade de triagem de equipamentos** `crisbiIndex/CenterEquipmentSortingVolume`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Base; Dispositivo No.; Código do plano de triagem; Modo de Operação; Número da Estação de Fornecimento; Entrada; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações da Esteira Cruzada > Estatísticas anormais** `crisbiIndex/CenterAnomalyStatistics`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Área de triagem; Dispositivo No.; Código do plano de triagem; Modo de Operação; Número da Estação de Fornecimento; Entrada; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações da Esteira Cruzada > Quantidade de alimentação da mesa de indução** `crisbiIndex/SupplyDeskVolumeSupply`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Base; Dispositivo No.; Código do plano de triagem; Modo de Operação; Número da Estação de Fornecimento; Entrada; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações DWS > Capacidade de triagem central** `crisbiIndex/DwsCenterSortingVolume`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Nome SC; Dispositivo No.; Código do plano de triagem; Modo de Operação; Entrada; Tipo de Compartimento; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações DWS > Capacidade de triagem de equipamentos** `crisbiIndex/DwsEquipmentSortingVolume`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Nome SC; Dispositivo No.; Código do plano de triagem; Modo de Operação; Entrada; Tipo de Compartimento; Horário de Fornecimento; Horário de chegada no compartimento
**Consulta de Informações DWS > Estatísticas anormais** `crisbiIndex/DwsAnomalyStatistics`
- Aba “Detalhes” (sem Consultar)
- C: Número do pedido JMS; Nome SC; Dispositivo No.; Código do plano de triagem; Modo de Operação; Entrada; Tipo de Compartimento; Horário de Fornecimento; Horário de chegada no compartimento
**Gerenciamento de Planos de Triagem > Manutenção da solução de triagem de correia cruzada** `smartDeviceIndex/CrossBandSortingMaintain`
- Aba “Manutenção de Portas de Triagem da Esteira Cruzada Central”
- F: Nome da filial; Código do Plano de Triagem; Atributo do Compartimento; Código da Porta de Triagem; Tipo da Próxima Estação; Nome da Próxima Estação; 3 Segmentos
- C: Nome da filial; Código do Plano de Triagem; Atributo do Compartimento; Tipo de Compartimento; Nome da Compartimento de Triagem; Código da Porta de Triagem; Tipo da Próxima Estação; Cor do status do desembaraço aduaneiro; Descrição; Código tributário de desembaraço; Nome da Próxima Estação; 3 Segmentos; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- Q omitidas: 1
- P: current=1, size=20, ownedVenueName, sortingPortType, modelName, valid, sortingPlanCode, ownedVenueCode, countryId=1
**Gerenciamento de Planos de Triagem > Manutenção da solução de triagem DWS** `smartDeviceIndex/DWSBandSortingMaintain`
- Aba “Manutenção das Portas de Triagem DWS”
- F: Nome da filial; Código do Plano de Triagem; Atributo do Compartimento; Código da Porta de Triagem; Tipo da Próxima Estação; Nome da Próxima Estação; 3 Segmentos
- C: Nome da filial; Código do Plano de Triagem; Atributo do Compartimento; Tipo de Compartimento; Nome da Compartimento de Triagem; Código da Porta de Triagem; Tipo da Próxima Estação; Cor do status do desembaraço aduaneiro; Descrição; Código tributário de desembaraço; Nome da Próxima Estação; 3 Segmentos; Criado por; Horário de criação; Modificado por; Horário da modificação; Operação
- Q omitidas: 1
- P: current=1, size=20, ownedVenueName, sortingPortType, modelName, valid, sortingPlanCode, ownedVenueCode, countryId=1
**Gestão de armazenamento > Gerenciamento de transferência** `smartDeviceIndex/transferManage`
- Aba “Detalhes” (sem Consultar)
- C: Tarafa No.; Número RFID; Tipos de materiais ecológicos; Tipo de bipagem; Tempo de digitalização; Pessoa que bipou; Armazém de bipe
**Gestão de materiais > Aquisição de materiais** `smartDeviceIndex/materialManagement`
- Aba “Detalhes dos materiais ecológicos”
- F: Lote No.; Número do chip ECP; Código explícito do chip; Categoria de Material; Criado por
- C: Lote No.; Categoria de Material; Tipo de material; fornecedor; Número do chip ECP; Código explícito do chip; Número total de utilizações; Última base de escaneamento; Último tipo de escaneamento; Horário da última operação; Último escaneador; Criado por; Horário de criação
**Gestão de materiais > Pedido de emissão** `smartDeviceIndex/grantApply`
- Aba “Detalhes de emissão” (sem Consultar)
- C: Tarafa No.; Número RFID; Tipos de materiais ecológicos; Tipo de bipagem; Tempo de digitalização; Pessoa que bipou; 扫描网点
**Monitoramento de consultas > Estatísticas de Código de Postal ** `crisbiIndex/ThirdSegmentCodeCount`
- Aba “Detalhes Mantidos”
- F: Horário de início; Horário de término; Nome da filial; CEP; Status de ativação
- C: Código da base; Nome da filial; Estado; Cidade; CEP; Nome de área de unidade; Código de área de unidade; Correio de área de unidade; Criado por; Horário de criação; Modificado por; Horário da modificação; Status de ativação
- Q: bi:detail/opt_tail_code_staff_detail
- P: current=1, size=20, startTime=2026-11-19 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Detalhes Não Mantidos”
- F: Horário de início; Horário de término; Nome da filial; CEP
- C: Código da base; Nome da filial; Estado; Cidade; CEP
- Q: bi:detail/opt_tail_code_staff_no_detail
- P: current=1, size=20, startTime=2026-11-19 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Monitoramento de consultas > Monit.o de análise de código de três segmentos** `smartDeviceIndex/threecodeAnalysisMonitor`
- Aba “Código de dois segmentos”
- F: Unidade de Análise; Regional; Data Entrega Realizada
- C: Data Entrega Realizada; Nome da regional; Código da Regional; Quantiade total; SHEIN; Shopee; TEMU; Cainiao; Outros; Total de pedidos assinados; 二段码解析票数; 二段码解析率; Número de etiquetas analisadas com precisão pelo código de segundo segmento; 二段码解析准确率; Taxa de precisão do código de segundo estágio; 二段码解析准确票数（含实时预测）; 二段码准确率（含实时预测）; Número total de recibos; Taxa de acerto do código secundário (inclui previsão em tempo real)
- Q: bi:detail/sdp_segment_resolution_total
- P: current=1, size=20, dimension, siteType, segmentType, unSegmentType, signProvinceId, signCityId, tableName, startTime=2026-11-25 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “3 Segmentos”
- F: Unidade de Análise; Regional; Data Entrega Realizada
- C: Data Entrega Realizada; Nome da regional; Código da Regional; Quantiade total; SHEIN; Shopee; TEMU; Cainiao; Outros; Total de pedidos assinados; 三段码解析票数; Taxa de resolução de código de três segmentos; 三段码解析准确票数; 三段码解析准确率; Taxa de precisão do código de três segmentos; Número total de recibos
- Q: bi:detail/sdp_segment_resolution_total
- P: current=1, size=20, dimension, siteType, segmentType, unSegmentType, signProvinceId, signCityId, tableName, startTime=2026-11-25 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Modo de gráfico”
- F: Data Entrega Realizada; Unidade de Análise; Regional; Nome da filial; Inclui previsão em tempo real
- Q: bi:detail/sdp_segment_resolution_trend ; bi:detail/sdp_segment_resolution_all
**Monitoramento de consultas > Monitoramento de recebimento de código de três segmentos** `crisbiIndex/ThreeCodeSignMonitor`
- Aba “Dimensão de código de segmento”
- F: Data; Base; Código do terceiro segmento
- C: Data; Nome da regional; Código da Regional; Nome da filial; Código da base; Código do terceiro segmento; Total de entregas confirmadas; Número de motoristas associados; Quantidade de entregas confirmadas pelo motorista
- Q: bi:detail/sdp_segment_code_count ; bi:detail/sdp_segment_code_sum
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
- Aba “dimensão do motorista”
- F: Data; Base; Código do terceiro segmento; Entregador
- C: Data; Nome da regional; Código da Regional; Nome da filial; Código da base; Nome de funcionário; Número de funcionário; Total de entregas confirmadas; Quantidade de códigos de três segmentos associados; Código de terceiro segmento associado
- Q: bi:detail/sdp_segment_driver_count ; bi:detail/sdp_segment_driver_sum
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
- Aba “Detalhes de entrega”
- F: Data; Base; Código do terceiro segmento; Entregador; Número da Remessa
- C: Data; Nome da regional; Código da Regional; Nome da filial; Código da base; Nome de funcionário; Número de funcionário; Código do terceiro segmento; Rastreio da Entrega; CEP da Entrega
- Q: bi:detail/sdp_segment_delivery_detail
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
**Relatório de estatística > Estatística de Criação Recorrente de Eco Bag** `crisbiIndex/CirculationBagReport`
- Aba “Detalhes”
- F: Base; Hora de Início; Horário de término; Se deve empacotar em ciclo; Tipo de entrada e saída; Tipo de ensacamento; Origem da Criação; Estação de desembalagem
- C: Data; Nome da regional; Nome da origem do lote; Tipo de PDD de empacotamento; Tipo de entrada e saída; Tipo de ensacamento; Origem da Criação; Número da saca; Chip No.; Quantidade de itens na embalagem; Tempo de ensacamento; Destino de desembalagem; Horário descarregamento veículo de chegada; Tempo de desembalagem; Identificador de pacote de construção cíclica
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Relatório de estatística > Relatório de Eficiência** `crisbiIndex/efficiencyReport`
- Aba “Dimensão do Equipamento”
- F: Regional; Nome SC; Unidade de Análise; Tempo de digitalização; Tipo de equipamento; Dispositivo No.
- C: Tempo de digitalização; Nome da regional; Código da Regional; Nome SC; Código SC; Tipo de equipamento; Dispositivo No.; Código do Plano de Triagem; Total de Triagem; Tempo Efetivo de Operação (h); Eficiência Média de Operação (itens/h); Pico
- Q: bi:detail/sdp_eq_efficiency_statistics_total ; bi:detail/sdp_eq_efficiency_statistics_total_sum
- P: current=1, size=20, agencyAreaCode, agencyCenterCode, dateType=2, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, levelType, countryId=1
- Aba “Dimensão da Estação de Fornecimento”
- F: Regional; Nome SC; Unidade de Análise; Tempo de digitalização; Tipo de equipamento; Dispositivo No.; Código da Estação de Fornecimento
- C: Tempo de digitalização; Nome da regional; Código da Regional; Nome SC; Código SC; Tipo de equipamento; Dispositivo No.; Código do Plano de Triagem; Código da Estação de Fornecimento; Total de Triagem; Tempo Efetivo de Operação (h); Eficiência Média de Operação (itens/h); Pico
- Q: bi:detail/sdp_eq_efficiency_statistics_total ; bi:detail/sdp_eq_efficiency_statistics_total_sum
- P: current=1, size=20, agencyAreaCode, agencyCenterCode, dateType=2, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, levelType, countryId=1
**Relatório de estatística > Retidos Fora do Prazo** `smartDeviceIndex/retentionOvertime`
- Aba “Detalhes”
- F: Número RFID; Regional; Franqueado; Base responsável; Tipo de estação; Tipos de materiais ecológicos; Retido; Está perdido?
- C: Número RFID; Regional; Franqueado; Código da base; Nome da filial; Tipo de estação; Tipos de materiais ecológicos; Dias de alerta para retido; Retido; Dias retidos; Está perdido?; Regional Destino; Código da base de destino; Nome da base destino; Último tipo de escaneamento; Horário da última operação
- Q omitidas: 2
- P: current=1, size=20, countryId=1
**Alerta de Atraso SLA** `businessIndicatorIndex/PlatformMonitoring`
- Aba “Detalhes”
- F: Número da Remessa; N° pedido do cliente; Base remetente; Base mais recente; Unidade de destino; Origem do Pedido; Nome do cliente; Tipo; Tipo de produto
- C: Número da Remessa; N° pedido do cliente; Origem do Pedido; Pedidos; Tipo de produto; Nome do cliente; Regional Remetente; Estado Remetente; Base remetente; Cidade de Origem; Regional Destino; Estado de Destino; Unidade de destino; Município de Destino; Horário de coleta; Prazo da plataforma; Data prevista de entrega; Tempo limite de atraso de entrega; Qtd dias fora do prazo; Horário da última operação; Tipo da última operação; Tipo de pacote problemático; Base mais recente; Operador do bipe mais recente; Regional mais recente; UF mais recente; Aging; Tipo de ocorrência
- Q: bi:detail/platform_overtime_monitor_detail ; bi:detail/platform_overtime_monitor_refreshtime
- P: current=1, size=20, timeType=pickTime, agentFlag, startTime=2026-11-19 00:00:00, endTime=2026-11-26 23:59:59, lastNetworkCode, countryId=1
**Backlog SC 24H** `businessIndicatorIndex/RetentionMonitoring`
- Aba “Detalhes”
- F: Número da Remessa; Tipo de backlog; É pacote problemático?; SC
- C: Data; Regional; Código da Regional; Nome SC; Código SC; Código do cliente; Nome do cliente; Tipo de produto; Número de pedido JMS; Pedidos; Lote a que pertence o pedido recebido; ID Viagem do pedido recebido; Horário previsto de chegada do veículo; Horário real de chegada; Horário de chegada do pedido; Horário de expedição; Tipo de backlog; É pacote problemático?; Unidade de origem; SC Origem; Regional Origem; Unidade de destino; SC Destino; Regional Destino
- Q: bi:detailDir/businessin/operate/center_stay_detail
- P: current=1, size=20, centerCode, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, dateType=day, countryId=1
**Determinação de responsabilidade de ponta a ponta** `businessIndicatorIndex/WholeLinkLaibelTable`
- Aba “Detalhes” (sem Consultar)
- F: Província responsável; Regional do responsável; Responsável; Tipo de atribuição de responsabilidade; Estado Origem; Município de Origem; Regional Origem; SC Origem; Unidade de origem; Estado Destino; Município de Destino; Regional Destino; SC Destino; Unidade de destino; Tipo de produto; Origem do Pedido; Dias de atraso; devolução ou não; Tipo de exceção operacional; Código do cliente; Entregue no Prazo?
- C: Número de pedido JMS; Horário de coleta; Horário planejado; Data real de recebimento; Código da parte responsável; Nome do responsável; Regional responsável; Tipo de atribuição de responsabilidade; Dias de atraso; devolução ou não; Tipo de exceção operacional; Código da próxima estação; Nome da Próxima Estação; Horário da primeira tentativa de entrega; Regional Origem; Estado Origem; Município de Origem; Código da base de origem; Unidade de origem; Código SC Origem; SC Origem; Regional Destino; Estado Destino; Município de Destino; Código da base de destino; Unidade de destino; Código SC Destino; SC Destino; Número da tarefa de chegada ao centro de destino; Código do cliente; Tipo de produto; Origem do Pedido; 3 Segmentos; Entregue no Prazo?
**Monitoramento de movimentação em tempo real (novo)** `businessIndicatorIndex/TrackRealTimeMonitoringNew`
- Aba “Detalhes”
- F: Horário inicial da última operação; Horário de término da última operação; Número da Remessa; Tipo de produto; Tipo de consulta; Regional mais recente; Última unidade operacional; Regional responsável; Unidade responsável; Regional Remetente; Base remetente; Tipo da última operação; Aging; Nome fantasia; Origem do Pedido; Fonte de dados
- C: Número da Remessa; Pedidos; Regional Remetente; Código da Base Remetente; Nome da Base Remetente; Nome da estação; Regional mais recente; Código da base mais recente; Nome da base mais recente; Unidade responsável; Regional responsável; Tipo da última operação; Operador do bipe mais recente; Horário da última operação; Próxima parada; Aging; Nome fantasia; Tipo de produto; Origem do Pedido; Número da tarefa; Nome de pacote problemático; Estado Remetente; Regional Destino; Estado de Destino; Base de entrega
- Q: bi:detail/trajectory_monitor_detail ; bi:detail/trajectory_monitor_update
- P: current=1, size=20, queryType, modleType, countryId=1
**Ocupação Rota Secundária (Novo) > Taxas de carga do alimentador** `businessIndicatorIndex/BranchLineLoadRate`
- Aba “Detalhes”
- F: Número da tarefa; Placa do veículo; Tipo de linha; Unidade de origem da partida; Unidade de destino
- C: Data; Número da tarefa; Regional Origem; Unidade de origem da partida; Regional Destino; Unidade de destino; Horário real de partida; Rota; Tipo de linha; Motorista; Placa do veículo; Modelo do veículo; Qtd. de Pedidos Carregados; Número aprovados; Taxa de Ocu. (Pedidos); Peso Carregado; Peso Padrão; Taxa de Ocu. ( Peso)
- Q: bi:detail/bus_branchline_load_rate_total
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, dateType=1, distributionType, countryId=1
**Quantidade Total de Transferência** `businessIndicatorIndex/fullTransNum`
- Aba “Detalhes”
- F: Número de pedido JMS
- C: Número de pedido JMS; Agente de origem; SC Origem; Unidade de origem; Município de Origem; Estado Origem; Proxy de destino; SC Destino; Unidade de destino; Município de Destino; Estado Destino; Destino; Planejamento de tempos de trânsito; Qtd. de Transferências; Planejar rota; Rota real; Status de Entrega; Motivos dos pacotes problemáticos; Centro de entrega; Rota alternativa
- Q: bi:detail/opt_fulltimeTransfer_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Relatório de Consolidação de Pacotes** `businessIndicatorIndex/NetworkBuildPackage`
- Aba “Quantidade de pedidos devidos não criados”
- F: Data; Base; Origem do Pedido
- C: Data; Regional; RM; Estado; Base; Número do pedido JMS; Nome do cliente; Número do cliente; Peso; Comprimento; Largura; Alto; Mecanismo final; Tipo de produto; Origem do Pedido
- Q: bi:detail/should_network_bag_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Número de pacotes construídos incorretamente”
- F: Data; Base; Origem do Pedido
- C: Empacotamento Incorreto - Data; Regional; RM; Estado; Base; Número da saca; Número da Remessa; Código de segmento de embalagem obrigatória; Criação do Pedido Necessária - Último Mecanismo; Código de segmento de construção real do pacote; Criação do Pedido Realizada - Último Mecanismo; Operador; Hora de bipe do pacote; Origem do Pedido
- Q: bi:detail/error_network_bag_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Detalhes”
- F: Data; Base; Origem do Pedido
- C: Data; Regional; RM; Estado de Origem; Nome da filial; Código da filial; Número de pedido JMS; Número do cliente; Nome do cliente; Nome SC Origem; Código SC Origem; Nome SC Destino; Código SC Destino; Peso; Comprimento; Largura; Alto; Código de primeiro segmento; Tipo de produto; Código de Origem do Pedido; Origem do Pedido; É um item pequeno/fino?; É necessário criar um pacote?; Código da Etiqueta do Pacote; Código do Departamento do Destino do Pacote; Nome do Departamento do Destino do Pacote; Tipo da Etiqueta do Pacote; Número do lote; Operador do Bipe de Criação de Pacote; Tempo de ensacamento; Tipo de embalagem; Quantidade de Itens no Pacote
- Q: bi:detail/network_bag_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Relatório de falta de bipagem > Falta de bipe SC** `businessIndicatorIndex/BuildSideLeakage`
- Aba “Detalhes”
- F: Número da Remessa; SC; Código do cliente
- C: Número da Remessa; Pedidos; 3 Segmentos; Código da Regional; Nome da regional; Código SC; Nome SC; Horário do bipe de descarga do veículo recebido; Última parada; ID Viagem do veículo recebido; Operador da descarga do veículo recebido; Horário do bipe de carregamento para expedição; Próxima parada; Operador do carregamento para expedição; Nome do cliente; Código do cliente
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, centerCode, countryId=1
**Relatório de falta de bipagem > Relatório de Varredura Perdida de Chegada e Partida do Centro novo** `businessIndicatorIndex/BuildSideLeakageNewNew`
- Aba “Detalhes”
- F: Data de início; Data de término; Número de rastreamento; SC; Código do cliente
- C: Número da Remessa; Pedidos; 3 Segmentos; Código da Regional; Nome da regional; Código SC; Nome SC; Horário do bipe de descarga do veículo recebido; Última parada; ID Viagem do veículo recebido; Operador da descarga do veículo recebido; Horário do bipe de carregamento para expedição; Próxima parada; Operador do carregamento para expedição; Nome do cliente; Código do cliente; Horário do bip de pacotes problemáticos; Código da digitalização do item com problema; Nome da digitalização do item com problema; Hora de escaneamento da próxima estação
- Q: bi:detail/center_missscan_next_detail
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, centerCode, countryId=1
**Relatório de Monitoramento EPOP** `businessIndicatorIndex/ePopMonitoringReport`
- Aba “Detalhes”
- F: Número da Remessa; Id Seller/remetente; Data final ideal para coleta; Base de coleta; Foi coletado?; Origem do Pedido; Modalidade de envio; Modo de negócio
- C: Número da Remessa; Origem do Pedido; Modalidade de envio; Id Seller/remetente; Endereço da loja; Cliente prioritário?; Base de coleta; Ponto real de coleta; Modo de negócio; Área de agência pertencente; RM responsável; Melhor hora de término de coletar pacote; Nome do correio; Foi coletado?; Tipo problemático; Horário de coleta; Horário previsto para upload no EPOP; Horário real do upload no EPOP
- Q: bi:detail/bus_epop_monitor_detail
- P: current=1, size=20, bestStartTime=2026-11-25 00:00:00, bestEndTime=2026-11-25 23:59:59, countryId=1
**Shipping Time** `businessIndicatorIndex/AgingAnalysis`
- Aba “Detalhes”
- F: Data; Número de pedido JMS; Estado de Origem; SC Origem; Unidade de origem; Estado de Destino; SC Destino; Unidade de destino; Origem do Pedido; Nome de cliente/Código; Tipo primário do cliente; Subtipo de cliente; 客户三级类型; Plataforma de origem do cliente; Tipo de produto
- C: Data; Número de pedido JMS; Pedidos; Regional Remetente; Código Regional Remetente; SC Origem; Código SC Origem; Nome da Base Remetente; Código da Base Remetente; Estado Remetente; Cidade de Origem; Shipping Time Total; Entrada no ponto de coleta/Dropoff; Data e hora da encomenda Coletada; Horário de expedição pelo ponto de coleta; Tempo coleta; Horário recebimento SC Origem; Tempo internalização SC Origem; Data e hora de expedição da SC origem; Tempo processamento SC Origem; Tempo trânsito SC Origem-> SC Destino; SC Destino; Código SC Destino; Horário recebimento SC Destino; Data e hora de expedição da SC Destino; Tempo processamento SC Destino; Regional de Entrega; Código Regional de Entrega; PDD de Entrega; Código da base de entrega; Estado de Entrega; Cidade de Entrega; Horário de recebimento pela base de entrega; Tempo trânsito SC Destino->Base Entrega; Horário de saída para entrega; Horário de Entrega; Tempo Processamento Base de Entrega; Tempo Saída para Entrega -> Entrega; Origem do Pedido; Tipo de produto …(+5)
- Q: bi:detail/fulltimeliness_detail
- P: current=1, size=20, signTimeStart=2026-11-25 00:00:00, signTimeEnd=2026-11-25 23:59:59, statistics, countryId=1
- Aba “Resumo P90”
- F: Data; Unidade de Análise; Origem do Pedido; Nome de cliente/Código; Tipo de produto
- C: Data; Quantidade de pedidos; Regional Origem; Código Regional Origem; Estado de Origem; Regional Destino; Código Regional Destino; Estado de Destino; Volumes sem leitura de entrada de remessa no armazém; Taxa de digitalização na entrada de remessas; Volumes sem coleta; Taxa de leitura de coleta; Volumes sem leitura de entrada no armazém; Taxa de escaneamento na entrada do armazém; Volumes sem leitura de saída de veículo; Taxa de escaneamento na saída; Volumes sem leitura de chegada no centro (centro inicial); Taxa de escaneamento de chegada no centro (centro inicial); Volumes sem leitura de expedição no centro (centro inicial); Taxa de escaneamento de expedição no centro (centro inicial); Quantidade de volumes não escaneados na chegada ao centro (centro de transbordo 1); Taxa de escaneamento de chegada no centro (centro de trânsito 1); Volumes sem leitura de expedição no centro (centro de transbordo 1); Taxa de escaneamento de expedição no centro (centro de trânsito 1); Volumes sem leitura de chegada no centro (centro de transbordo 2); Taxa de escaneamento de chegada no centro (centro de trânsito 2); Volumes sem leitura de expedição no centro (centro de transbordo 2); Taxa de escaneamento de expedição no centro (centro de trânsito 2); Volumes sem leitura de chegada no centro (centro de transbordo 3); Taxa de escaneamento de chegada no centro (centro de trânsito 3); Volumes sem leitura de expedição no centro (centro de transbordo 3); Taxa de escaneamento de expedição no centro (centro de trânsito 3); Volumes sem leitura de chegada no centro (centro final); Taxa de escaneamento de chegada no centro (centro final); Volumes sem leitura de expedição no centro (centro final); Taxa de escaneamento de expedição no centro (centro final); Volumes sem comprovante de entrega; Taxa de assinatura; Operação
- Q: bi:detail/fulltime_aging_percentile ; bi:detail/fulltime_aging_percentile_sum
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, dataType, orderSourceCode, countryId=1
- Aba “Detalhamento P90”
- F: Data; Número de pedido JMS; Estado de Origem; SC Origem; Unidade de origem; Estado de Destino; SC Destino; Unidade de destino; Origem do Pedido; Nome de cliente/Código; Tipo de produto
- C: Data; Número de pedido JMS; Pedidos; Regional Remetente; Código Regional Remetente; SC Origem; Código SC Origem; Nome da Base Remetente; Código da Base Remetente; Estado Remetente; Cidade de Origem; Shipping Time Total; Entrada no ponto de coleta/Dropoff; Horário de coleta da unidade de origem; Horário de entrada no armazém da unidade de origem; Horário de saída da unidade de origem; Horário de expedição pelo ponto de coleta; Tempo coleta; Horário recebimento SC Origem; Tempo internalização SC Origem; Horário expedição SC Origem; Tempo processamento SC Origem; Nome do SC 1; Código do SC 1; Horário de recebimento no centro de transbordo 1; Tempo de operação da entrada no primeiro - transferência 1; Hora de envio do centro de transbordo 1; Tempo de operação entrada no transbordo 1 - saída do transbordo 1; Nome do SC 2; Código do SC 2; Hora de chegada do centro de transbordo 2; Tempo de operação transbordo 1 - transbordo 2; Data e hora de expedição da SC 2; Tempo de operação entrada no transbordo 2 - saída do transbordo 2; Nome do SC 3; Código do SC 3; Hora de chegada do centro de transbordo 3; Tempo de operação transbordo 2 - transbordo 3; Data e hora de expedição da SC 3; Tempo de operação entrada no transbordo 3 - saída do transbordo 3 …(+21)
- Q: bi:detail/fulltimeliness_nine_detail
- P: current=1, size=20, startTime=2026-11-25, endTime=2026-11-25, countryId=1
**Taxa de coleta no prazo** `businessIndicatorIndex/CollectTimelyRate`
- Aba “Detalhes”
- F: Tipo de horário; Status; Remessa; Base de coleta; Origem do Pedido; Tipo primário do cliente; Subtipo de cliente; 客户三级类型; Plataforma de origem do cliente; Tipo de Serviço de Envio; Coletado?; Coletado dentro do prazo?; Tentativa de coleta dentro do prazo?; Tipo de produto; Comerciantes
- C: Número de encomenda interna; Encomenda No.; Número de pedido JMS; Quantidade de volumes; Comerciante ID; Nome de comerciante; Nome do cliente; Tipo primário do cliente; Subtipo de cliente; 客户三级类型; Plataforma de origem do cliente; Nome do remetente; Status; Origem do Pedido; Tipo de produto; Modalidade de envio; Horário da confirmação do pedido; Horário da emissão de etiqueta pelo vendedor; Horário de saída para entrega; Endereço do galpão de coleta; Horário do start do prazo de coleta; Horário de término do prazo de coleta; Horário de coleta; Tempo demorado para coleta(h); Regional; Base de coleta; Colaborador de coleta; Estação de agendamento; Código da base de entrega; Motorista associado; Horário do bip de pacotes problemáticos; Tipo problemático; Data de cancelamento; Motivo de cancelamento; Se foi coletado; Coletado dentro do prazo?; Tentativa de coleta dentro do prazo?
- Q: bi:detail/timely_collection_rate_detail_new
- P: current=1, size=20, distributeId, distributeName, distributeCode, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, timeType=1, orderStatus, countryId=1
**Taxa de envio errado** `businessIndicatorIndex/ErrorSendRate`
- Aba “Detalhes”
- F: Número da Remessa; Envio errado ou não; Tipo de envio errado; Origem do Pedido; Próxima parada; SC
- C: Data; Origem do Pedido; Código da Regional; Regional; Código do SC; SC; Número da Remessa; terceiro segmento de pedido JMS; primeiro segmento de pedido JMS; primeiro segmento se refere SC destino; PDD de Entrega; SC de base de assinatura; Número da saca; Código de lote; Horário da entrega; Horário de bipagem de carregamento e envio; Digitalizador; Número de operador; Número de dispositivo de bipagem; origem de dados de bipagem; Próxima base; Próxima parada; Envio errado ou não; Tipo de envio errado
- Q: bi:detail/center_wrong_send_detail
- P: current=1, size=20, transferCenterCode, isWrong, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, countryId=1
**Taxa de expedição no prazo HUB->PDD (novo)** `businessIndicatorIndex/BulkCargoTimelinessRateNew`
- Aba “Detalhes”
- F: Número da Remessa; Nome|Código do volume de avaliação; Nome SC/HUB antecessor|Código; Código do cliente; Expedido fora do prazo?; Houve falta de código segundo segmento?; Houve anomalia no prazo de expedição?
- C: Data; Número da Remessa; Pedidos; Regional/Código; Nome SC/HUB antecessor/Código; Nome HUB/Código; Horário real de expedição do antecessor; Hora de partida real da parada anterior; Horário previsto de expedição do antecessor; Horário previsto de recebimento no HUB; Horário real de recebimento no HUB; Horário previsto de expedição do HUB; Horário real de expedição no HUB; PDD real para o qual o HUB expediu/Código; PDD destino/Código; Expedido fora do prazo?; Houve falta de código segundo segmento?; Houve anomalia no prazo de expedição?; Nome Cliente/Código
- Q: bi:detail/bulk_timely_rate_detail
- P: current=1, size=20, networkCode, startTime=2026-11-24 00:00:00, endTime=2026-11-24 23:59:59, dateTime=should, countryId=1
**Taxa de expedição no prazo SC-> HUB** `businessIndicatorIndex/TimelinessRatio`
- Aba “Detalhes”
- F: Número de pedido JMS; Hora de início; Hora de final; Expedido no prazo?; ID Viagem Veículo de Chegada; SC Destino; Próxima parada
- C: Data; Número de pedido JMS; Pedidos; Origem do Pedido; Última parada; Código da Parada Anterior; Código da Regional da Parada Anterior; Regional da Parada Anterior; Regional do SC Destino; SC Destino; Rota Veículo de Chegada; ID Viagem Veículo de Chegada; Horário planejado de chegada; Horário real de chegada; Horário descarregamento veículo de chegada; Horário chegada veículo/pedido - cálculo sistema; Horário de expedição; ID Lote Expedido; Horário de viagem real linha secundária; Próxima parada; Horário ideal de expedição linha secundária; Expedido no prazo?
- Q: bi:detail/inward_transport_timely_rate_detailed
- P: current=1, size=20, startTime1=2026-11-25 14:00:00, endTime1=2026-11-26 13:59:59, destinationCenterCode, isTimely=2, countryId=1
**Taxa de expedição no prazo SC->SC(Novo)** `businessIndicatorIndex/OutboundTransshipmentNew`
- Aba “Detalhes”
- F: Hora de início; Hora de final; Expedido no prazo?; Motivo Fora do Prazo; Número da Remessa; Tipo de SC Expedidor; ID Viagem Veículo de Chegada; SC Expedidor; Próxima parada; Se a operação é oportuna ou não
- C: Data; Número da Remessa; Pedidos; Origem do Pedido; Regional Expedidora; SC Expedidor; Tipo de SC; Expedido no prazo?; Motivo Fora do Prazo; Se a operação é oportuna ou não; Nome Parada Anterior; Horário de chegada veículo; ID Viagem Veículo de Chegada; Histórico de chegada de bilhetes cancelados; Horário descarregamento veículo de chegada; Horário previsto de chegada veículo; Horário chegada veículo/pedido - cálculo sistema; Horário de expedição; Horário de partida; Próxima parada do veículo; ID Viagem do veículo de expedição; ID Lote Expedido; SC Destino; Horário ideal de expedição; Tempo de processamento（h）
- Q: bi:detail/departure_transport_timely_rate_verification
- P: current=1, size=20, startTime1=2026-11-25 14:00:00, endTime1=2026-11-26 13:59:59, distributeId, distributeName, distributeCode, arrivalTimely=4, countryId=1
**Taxa de pesagem nas transferências** `businessIndicatorIndex/WeighingRate`
- Aba “Detalhes”
- F: Hora de Início; Hora de Término; Nome do SC
- C: Data de digitalização; Número da Remessa; Unidade de origem; Nome da regional; Nome do SC; Peso (KG); Peso na Entrada (KG); CxLxA; Digitalizador
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, distributeId, distributeName, distributeCode, countryId=1
**Tempo de chegada** `businessIndicatorIndex/CenterToPiece`
- Aba “Detalhes”
- F: Data de início; Data de término; Número de pedido JMS; centro de transbordo de Destino; Nome da base destino
- C: Número da Remessa; Horário de chegada para descarregamento; Nome SC Destino; Nome da regional; 3 Segmentos; Nome da base destino
- Q: bi:detail/bus_centerarrperiod_detail
- P: current=1, size=20, purposeCenterCodeList, startTime=2026-11-19 00:00:00, endTime=2026-11-19 23:59:59, countryId=1
**Tendência da Volumetria** `businessIndicatorIndex/flowDirection`
- Aba “Detalhes do fluxo de tráfego”
- F: Data; Unidade de Análise; Número de pedido JMS; Estado Origem; Município de Origem; SC Origem; DC de origem; Unidade de origem; Estado Destino; Município de Destino; SC Destino; SC de Distribuição de Destino; Unidade de destino; Origem do Pedido; Tipo de produto; Status de Entrega
- C: Número do pedido JMS; Status de Entrega; Horário de coleta; Horário da entrega; Estado Origem; Município de Origem; Agente de origem; SC Origem; DC de origem; Unidade de origem; Unidade de destino; SC de Distribuição de Destino; Proxy de destino; Estado Destino; Município de Destino; centro de transbordo de Destino; Peso (KG); Volume (cm³); Origem do Pedido; Tipo de produto; Pedido unificado?; Quantidade de pedidos consolidados
- Q: bi:detail/bus_waybill_flow_detail
- P: current=1, size=20, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, statDimension, originDistributionCode, countryId=1
**Cadastro de Bases** `basicInformationIndex/networkManage`
- Aba “Info de rede subordinada”
- F: Nome da filial; Filial pertencente; RM(片区); Tipo de estação; Tipos de Ativação; Tempo de ativar rede; Centro de transbordo de entrega disponível; Centro de transbordo despachável; Ponto de distribuição de entrega disponível; Ponto de distribuição despachável; Status Base; Área
- C: Código da filial; Nome da filial; PDD pertencente; Filial pertencente; RM(片区); Tipo de estação; Tipos de Ativação; Tempo de ativar rede; Estado; Cidade; Município; Centro de transbordo de entrega disponível; Centro de transbordo despachável; Ponto de distribuição de entrega disponível; Ponto de distribuição despachável; Responsável; Faixa de entrega; Status Base; Visível ao exterior; Operação
- Q omitidas: 1
**Revisão das informações do motorista** `basicInformationIndex/driverInfoAudit`
- Aba “Revisão de modificação de conta”
- F: Número de funcionário; Nome do funcionário; PDD pertencente; Área de agência pertencente; Status da revisão; Data e hora da atualização; Estado (UF); Sua cidade; Município
- C: Número de funcionário; Nome do funcionário; PDD pertencente; Área de agência pertencente; Estado (UF); Sua cidade; Município; Status da revisão; Responsável pela aprovação; Observações; Data e hora da atualização; Operação
- Q omitidas: 1
- Aba “Modificação de informações do motorista”
- F: Número de funcionário; Nome do funcionário; 用户状态; PDD pertencente; Área de agência pertencente; Estado (UF); Sua cidade; Município; Data e hora da atualização
- C: Número de funcionário; Nome do funcionário; 用户状态; PDD pertencente; Área de agência pertencente; Estado (UF); Sua cidade; Município; Limite diário de pacotes para entrega; Origem de dados; Estado em serviço; Observações; Atualizador; Data e hora da atualização; Operação
- Q omitidas: 1
**Declaração de liberação do motorista** `crisbiIndex/DriverSigned`
- Aba “Detalhes”
- F: Número da Remessa; Nome da filial; Nome do motorista
- C: Horário do bipe de saída para entrega; Operador de bipe de saída de armazém; Varredura de saída do armazém - PDD; A cidade do ponto de venda de saída; CPF do destinatário; Número da Remessa; Horário da entrega; Nome do entregador
- P: current=1, size=20, timeType=deliveryTime, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, isRefund, siteCode, countryId=1
**Distribuição dos períodos de funcionamento dos pontos de venda** `crisbiIndex/OperationPeriod`
- Aba “Detalhes”
- F: Tempo de digitalização; Tipo de bipagem; Regional; Base de escaneamento
- C: Número da Remessa; Área de agência pertencente; Base de escaneamento; Tipo de bipagem; Tempo de digitalização; Tempo de upload; Digitalizador; Código do Responsável pela Bipagem; Tipo problemático; Fonte; Dispositivo No.
- Q: bi:detail/opt_networkcode_distributed_detail ; bi:detail/opt_networkcode_distributed_update
- P: current=1, size=20, timeType=1, scanType, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, detailType, countryId=1
**Gestão de pacotes barrados** `operatingPlatformIndex/interceptExpress`
- Aba “Eu interceptei”
- F: Número de pedido JMS; Tempo de início de registro; Tempo de término de registro; Estado de intercepção; Tipo; Estação de registro; Estação de intercepção
- C: Número de pedido JMS; Estado de intercepção; Fonte; Tipo; Estação de registro; Registrante; data de registro; Registro de intercepção; OBS de registro; Cancelar OBS; Revogado por; Estação de revogação; Horário do pedido de devolução; Status do pedido de devolução; Horário da impressão da etiqueta de devolução
- Q omitidas: 1
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, interceptNetworkId, registrantId, countryId=1
**Gestão de pacotes devolvidos** `operatingPlatformIndex/returnAndForwardMaintain`
- Aba “Impressão de etiqueta de remessa”
- F: Número de pedido JMS; Base de solicitação; Estação de aprovação; Requerente; Responsável pela aprovação; Fonte de solicitação; Tipo de solicitação; Estado de impressão; Origem do Pedido
- C: Número de pedido JMS; Tipo de solicitação; Estado de solicitação; Esatção de impressão; Estado de impressão; Número de impressões; Estação de coleta / encomenda; Base de solicitação; Tempo de solicitação; Requerente; Estação de aprovação; Tempo de aprovação; Responsável pela aprovação; Fonte de solicitação; Número da nova encomenda; Informações de observações; Tempo de revisão; Origem do Pedido; Ver imagem; Operação
- Q omitidas: 1
- P: current=1, size=20, applyNetworkId, pringFlag, applyTimeFrom=2026-11-26 00:00:00, applyTimeTo=2026-11-26 23:59:59, pringType, countryId=1
**Monitoramento de bipagem de entrega (novo)** `crisbiIndex/DistributeMonitor`
- Aba “Detalhes” (sem Consultar)
- F: Horário de início; Horário de término; Base de entrega
- C: Número de pedido JMS; Tipo de produto; Base de entrega; Tempo de entrega; Entregador; Tempo de retenção; Razão de retenção; Horário Registro Pacote Problemático; Motivos dos pacotes problemáticos; Horário da entrega; PDD de Entrega; Tempo de digitação; Signatário; Tipos de Pgto; Peso cobrável; Peso Interno
**Monitoramento de tipagem de coleta (novo)** `crisbiIndex/ReceivingMonitor`
- Aba “Detalhes” (sem Consultar)
- F: Horário de início; Horário de término; Estação de coleta
- C: Número de pedido JMS; Estação de coleta; Data e hora da encomenda Coletada; Coletor
**Monitoramento de tipagem de expedição (novo)** `crisbiIndex/SendOutMonitor`
- Aba “Detalhes” (sem Consultar)
- F: Horário de início; Horário de término; Estação de remessa; Próxima parada
- C: Estação de remessa; Horário de expedição; Próxima parada; Escrevante; Número de pedido JMS
**Monitoramento de tipagem de recebimento (novo)** `crisbiIndex/ArriveMonitor`
- Aba “Detalhes” (sem Consultar)
- F: Horário de início; Horário de término; Estação de chegada
- C: Estação de chegada; ID viagem; Horário descarregamento veículo de chegada; Última parada; Digitalizador; DC Destino; Unidade de destino; Número de pedido JMS
**Relatório de assinatura do motorista (novo)** `crisbiIndex/DriverSignedNew`
- Aba “Detalhes”
- F: Horário de início; Horário de término; Número da Remessa; Nome da filial; Nome do motorista
- C: Número da Remessa; devolução ou não; Horário do bipe de saída para entrega; Operador de bipe de saída de armazém; Varredura de saída do armazém - PDD; A cidade do ponto de venda de saída; Motorista de saída de armazém; CPF do destinatário; Horário da entrega; Nome do entregador
- Q: bi:detail/driver_sign_finance_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, isRefund, siteCode, countryId=1
**Relatório de Taxa de Pesagem do Centro de Origem** `operatingPlatformIndex/CenterWeightRate`
- Aba “Detalhes”
- F: Data de chegada; SC; Origem do Pedido
- C: Regional; Origem do Pedido; Base remetente; N° pedido do cliente; Número da Remessa; Horário da confirmação do pedido; Peso Real Cliente; Centro de Pesagem; Horário de pesagem; Peso central; Volume; Peso volumétrico; CxLxA; Imagem de chegada ao centro
- Q: bi:detail/opt_center_weight_detail
- P: current=1, size=20, centerCode, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, modelName, countryId=1
**Romaneio de devolução** `operatingPlatformIndex/returnHandover`
- Aba “Detalhes”
- F: Número de pedido JMS; Data da Transferência; Cliente de Envio; Foi ou não rejeitado
- C: Data da Transferência; Número de Transferência; Encomenda No.; Número de pedido JMS; Cliente de Envio; Nome do destinatário; Município de Destino; Estado de Destino; Número de embalagens; Foi ou não rejeitado; Motivo da rejeição
- Q omitidas: 1
- P: current=1, size=20, timeType=1, startHandoverDate=2026-11-26, endHandoverDate=2026-11-26, waybillNos, countryId=1
**Taxa de processamento de alertas de reclamações** `crisbiIndex/CompensateRate`
- Aba “Detalhes”
- F: Data; Número de pedido JMS; PDD de Alerta; Base de coleta; Tipo de estatística de origem do pedido; Origem do Pedido; Tipo de dados; Já foi tratado?; Enviar ou não; Tipo de ponto de alerta
- C: Tempo de alerta; Número de pedido JMS; Origem do Pedido; Área de Alerta de Representação; PDD de Alerta; Base de coleta; Processado?; Número de alertas; Regional mais recente; Última base de escaneamento; Último tipo de escaneamento; Horário da última operação; Motivos dos pacotes problemáticos; Marca de assinatura; Enviar ou não; Tempo de push; Tipo de push; Tipo de dados
- Q: bi:detail/opt_lost_compensate_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, isInclude, dutyCode, countryId=1
**Total de Central de Embarque e Desembarque** `operatingPlatformIndex/newInOutMonitor`
- Aba “Detalhes” (sem Consultar)
- F: Data/hora de início de bipagem; Data/hora de término de bipagem; SC
- C: Número de pedido JMS; Horário descarregamento veículo de chegada; Estação de chegada; Horário de expedição; Estação de remessa; Tempo de retenção; Razão de retenção
**Acompanhamento de pedidos a entregar** `serviceQualityIndex/inboundHome`
- Aba “Expedido, mas não recebido”
- F: Número de pedido JMS; Hora de início; Hora de final; Nome Parada Anterior; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome Parada Anterior; Nome da filial; Horário de expedição
- Q: bi:detail/notarrive_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Pedidos recebidos com falta de bipagem”
- F: Número de pedido JMS; Horário de início; Horário de término; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome da filial; Horário da entrega
- Q: bi:detail/omitarrive_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “enviados e não entregues”
- F: Número de pedido JMS; Horário de início; Horário de término; Nome da regional; Nome da filial; Escaneador
- C: Número de pedido JMS; Nome da filial; Endereço de destinatário; Escaneador; Horário de saída para entrega
- Q: bi:detail/signnotdeliver_detail
- P: current=1, size=20, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Acompanhamento de pedidos coletados** `serviceQualityIndex/outboundHome`
- Aba “Pedido em sistema, mas não coletado” (sem Consultar)
- F: Número de pedido JMS; Hora de início; Hora de final; Nome do cliente; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome do cliente; Nome da filial; Tempo de encomenda
- Aba “Expedido pelo cliente, mas não coletado” (sem Consultar)
- F: Número de pedido JMS; Hora de início; Hora de final; Nome do cliente; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome do cliente; Nome da filial; Tempo de encomenda
- Aba “Pedido em sistema, mas com falta de bipe na coleta” (sem Consultar)
- F: Número de pedido JMS; Hora de início; Hora de final; Nome do cliente; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome do cliente; Nome da filial; Tempo de encomenda
- Aba “Recebido, mas não expedido” (sem Consultar)
- F: Número de pedido JMS; Hora de início; Hora de final; Nome do cliente; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome do cliente; Nome da filial; Tempo de encomenda
- Aba “Expedido, mas não recebido” (sem Consultar)
- F: Número de pedido JMS; Hora de início; Hora de final; Nome do cliente; Nome da regional; Nome da filial
- C: Número de pedido JMS; Nome do cliente; Nome da filial; Tempo de encomenda
**Declaração de arbitragem** `serviceQualityIndex/arbitrationApply`
- Aba “Informações básicas” (sem Consultar)
- Aba “Detalhes do pacote problemático” (sem Consultar)
- Aba “Detalhes de pacote retornado e transferido” (sem Consultar)
**Gerenciamento de ordem de serviço > Gerenciamento de ticket comum** `serviceQualityIndex/ordinaryOrder`
- Aba “Gestão de digitação”
- F: Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; se existe lembrete; Nível de emergência; Status de Chamado; Status do motorista externo; status de atendimento; Estação de registro; Estação de aceitação; Estado de atualização; Fonte de ordem de trabalho; Grupo de digitação; Área de agência pertencente; Lidar com estação de fixar responsabilidade; Receptor; Estação responsável para transferir ordem; N° pedido do cliente; Tipo de produto; Fonte dos dados do ticket
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Fonte dos dados do ticket; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Se fechado dentro do prazo; Status do motorista externo; Nome da estação de aceitação original; Fonte de ordem de trabalho; Estação responsável para transferir ordem; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; Motorista responsável; resultado de tratamento; Estação de registro; Grupo de digitação; Lidar com estação de fixar responsabilidade; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final …(+6)
- Q omitidas: 1
- P: timeTypeFlag=1, current=1, size=20, waybillType, registrationNetworkCode, registrationStartTime=2026-11-26 00:00:00, registrationEndTime=2026-11-26 23:59:59, customerOrderIds, waybillNos, type=2, countryId=1
**Gerenciamento de ordem de serviço > Gerenciamento de tickets de ressarcimento** `serviceQualityIndex/compensateOrder`
- Aba “Gestão de digitação”
- F: Tempo de início de registro; Tempo de término de registro; Número da Remessa; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Nível de emergência; Status de Chamado; status de atendimento; Estado de atualização; Estação de registro; Estação responsável 1; Estação responsável 2; Estação de aceitação; Fonte de ordem de trabalho; N° pedido do cliente; Grupo de digitação; Tipo de produto
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Fonte de ordem de trabalho; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; resultado de tratamento; Estação de registro; Grupo de digitação; Base responsável; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato; canal; Telefone do destinatário; CEP de destinatário; Hora de envio; Operação
- Q omitidas: 1
- P: current=1, size=20, registrationNetworkCode, registrationStartTime=2026-11-26 00:00:00, registrationEndTime=2026-11-26 23:59:59, customerOrderIds, waybillNos, timeTypeFlag=1, type=2, countryId=1
**Gerenciamento de ordem de serviço > Processamento de tickets comum** `serviceQualityIndex/ordinaryHandle`
- Aba “Processando0”
- F: Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; se existe lembrete; Nível de emergência; status de atendimento; Status do motorista externo; Estado de atualização; Estação de registro; Estação de aceitação; Fonte de ordem de trabalho; Grupo de digitação; Área de agência pertencente; N° pedido do cliente; Tipo de produto; Fonte dos dados do ticket
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Fonte dos dados do ticket; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Status do motorista externo; Nome da estação de aceitação original; Fonte de ordem de trabalho; Estação responsável para transferir ordem; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; Motorista responsável; resultado de tratamento; Estação de registro; Grupo de digitação; Lidar com estação de fixar responsabilidade; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato …(+5)
- Q omitidas: 1
- P: timeTypeFlag=1, current=1, size=20, waybillType, registrationStartTime=2026-11-26 00:00:00, registrationEndTime=2026-11-26 23:59:59, customerOrderIds, waybillNos, type=4, countryId=1
- Aba “processado0”
- F: Origem do Pedido; Tipo de item problemático nível 1; Tipo de item problemático nível 2; se existe lembrete; Nível de emergência; status de atendimento; Status do motorista externo; Estado de atualização; Estação de registro; Estação de aceitação; Fonte de ordem de trabalho; Grupo de digitação; Área de agência pertencente; N° pedido do cliente; Tipo de produto; Fonte dos dados do ticket
- C: Número do ticket; Número da Remessa; Tipo de produto; N° pedido do cliente; Origem do Pedido; Fonte dos dados do ticket; Tipo de item problemático nível 1; Tipo de item problemático nível 2; Descrição de item problemático; Objeto de retorno de chamada; Número de retorno de chamada; Número de lembretes; Número de chamadas; Nível de emergência; Tempo restante de processamento; status de atendimento; Estado de atualização; Status de Chamado; Status do motorista externo; Nome da estação de aceitação original; Fonte de ordem de trabalho; Estação responsável para transferir ordem; Estação de aceitação; nome de base responsável; Última base de escaneamento; Horário da última operação; Último tipo de escaneamento; Último operador; Valor Mercadoria; Receptor; Motorista responsável; resultado de tratamento; Estação de registro; Grupo de digitação; Lidar com estação de fixar responsabilidade; data de registro; Duração total de ordem de trabalho; Data de processamento de retorno; Manipulador final; Tipo de contato …(+5)
- Q omitidas: 1
- P: timeTypeFlag=1, current=1, size=20, waybillType, registrationStartTime=2026-11-26 00:00:00, registrationEndTime=2026-11-26 23:59:59, customerOrderIds, waybillNos, type=5, countryId=1
**Gerenciamento de ordem de serviço > Registro de pedido** `serviceQualityIndex/recordSheet`
- Aba “Ordem de trabalho / reclamação” (sem Consultar)
- Aba “Detalhes do pacote problemático” (sem Consultar)
- Aba “Ordem de trabalho de arbitragem” (sem Consultar)
- Aba “Informações básicas” (sem Consultar)
**Gestão de Pacote Problemático > Consulta de Pacote Problemático** `serviceQualityIndex/problemPieceQuery`
- Aba “Consulta de pacote problemático recebido”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
- Aba “Todos os pacotes problemáticos”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
- Aba “Parte registrada registrou”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
- Aba “Parte registrada respondeu”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
- Aba “Destinatário respondeu”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
- Aba “Acabado”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Se tem que responder; N° pedido do cliente; Origem do Pedido
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Estação de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Origem do Pedido; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, searchType, problePieceStatus, probleTypeSubjectId, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, isRegistration, countryId=1
**Gestão de Pacote Problemático > Monitoramento de pacote problemática** `serviceQualityIndex/problemPieceQueryCenter`
- Aba “Recebimento de Pacotes Problemáticos”
- F: Número da Remessa; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estado de pacote problemático; Estação de registro; Estação de recebimento; Nome do Cliente; N° pedido do cliente; Origem do Pedido; Região de registro
- C: Número de pedido JMS; N° pedido do cliente; Tipo de operação; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Estação de recebimento; Área de Recebimento; Centro de recebimento; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Registrante; Estação de registro; Região de registro; Centro de registro; data de registro; Duração de resposta; Duração de resposta restante; Tempo de digitalização; Estado de pacote problemático; Fonte de registro; Código de cliente remetente; Nome do Cliente; Hora de envio; Base remetente; Região do remetente; Base de entrega; Área de Entrega; Marca de assinatura; Horário da entrega; Origem do Pedido; Data de finalização; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Operação
- Q omitidas: 1
- P: current=1, size=20, problePieceStatus, probleTypeSubjectId, isRegistration, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryCode, countryId=1
- Aba “Monitoramento do número da embalagem”
- F: Etiqueta da embalagem; data de registro; Tipo de operação; Estação de registro; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Registrante; Origem do Pedido; Região de registro
- C: Etiqueta da embalagem; Tipo de operação; Estação de registro; Número de estaçãopara login; Região de registro; Centro de registro; Número do centro de registro; Tipo de nível I de pacote problemático; Tipo de nível II de pacote problemático; Registrante; data de registro; Motivos dos pacotes problemáticos; Imagem de pacote problmeático; Vídeo da pacote problemático; Origem de pacote problemático; Origem do Pedido; Data de finalização
- Q omitidas: 1
- P: current=1, size=20, timeType=1, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Gestão de pedidos com falta de informação** `serviceQualityIndex/headlessExpress`
- Aba “Registrei”
- F: Nº Registro CNH; Estação de registro; Estado; Data de início de registro; Data de término de registro; Modelo de material; Tipo de Pacote; Tipo de produto; Nome de item interno; Peso de pacote(kg); Fase de Descoberta; Matrícula de veículo de descarga; Última parada; Estação de reclamação; 疑似匹配结果; 疑似单号; 疑似状态; Local de Saída Suspeito
- Q omitidas: 2
- P: current=1, size=20, scanNetworkCode, scanStartTime=2026-11-26 00:00:00, scanEndTime=2026-11-26 23:59:59, countryId=1
- Aba “Reivindiquei”
- F: Reclamar o número da carta de porte; Estação de reclamação; Estado; Modelo de material; Tipo de Pacote; Tipo de produto; Nome de item interno; Peso de pacote(kg); Fase de Descoberta; Matrícula de veículo de descarga; Última parada; Estação de registro
- Q omitidas: 2
- P: current=1, size=20, claimNetworkCode, timeType=1, startTime=2026-11-20 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
- Aba “Monitoramento de pacote não reclamado”
- F: Parâmetro de tempo; Data; 统计方式; Tipo de organização; SC
- C: Data; Regional; Código da Regional; Base; Código da base; Quantidade total de pedidos; Revogado; A ser reivindicado; 待核验(系统疑似); 已推送疑似方; Reclamando; 已认领; Anulado; 认领率
- Q omitidas: 2
- P: current=1, size=20, searchTimeType=3, searchOwnerType, searchNetworkType, searchNetworkCode, searchStartTime=undefined, searchEndTime=undefined, searchTime=2026-11-26 00:00:00, countryId=1
- Aba “Consulta de Envio Problemático”
- F: Marca de pacote retornado e transferido; 3 Segmentos; Ponto de envio suspeito; Hora de envio; CEP Destino; Nome do destinatário; Distrito destinatário; Complemento; CEP do Remetente; Nome do remetente; Região do remetente; Chave de Acesso NFe; Origem do Pedido
- C: Número da Remessa; Origem do Pedido; Marca de pacote retornado e transferido; 3 Segmentos; Hora de envio; Número de estação de remessa; Base remetente; CEP Destino; Nome do destinatário; UF Destino; Cidade Destino; Distrito destinatário; Complemento; CEP do Remetente; Nome do remetente; Estado Remetente; Cidade de Origem; Região do remetente; Chave de Acesso NFe; Encomenda No.; N° pedido do cliente; Operação
- Q omitidas: 1
- P: current=1, size=20, sendStartTime=2026-10-27 00:00:00, sendEndTime=2026-11-26 23:59:59, countryId=1
**Relatório de Taxa de Avaria** `serviceQualityIndex/damageRate`
- Aba “Detalhes”
- F: Data considerada; Tipo de organização; Pedidos principais/filhos; Número da Remessa; Origem do Pedido; Tipo de produto
- C: Número do ticket; Número da Remessa; Tipo de produto; Tipo primário; Tipo secundário; Valor da arbitragem; Data de declaração; Regional de declaração; Origem da Solicitação; Data de fechamento; Base responsável; Regional responsável; Qtd de pedidos de responsabilidade; Origem do Pedido; País; Base remetente; Regional Remetente; Número do cliente; Nome do cliente; Nome empresa do remetente; SC/PDD; Conteúdo do pacote; Peso cobrável; Quantidade; O dano ocorre no local do nome principal; O dano ocorre no local do nome secundário; Especificação do produto; Fonte
- Q omitidas: 1
- P: current=1, size=20, organizationType, statisticalStartDate=2026-11-25, statisticalEndDate=2026-11-25, waybillNos, countryId=1
**Relatório de Taxa de Extravio** `serviceQualityIndex/lossRate`
- Aba “Detalhes”
- F: Data considerada; Tipo de organização; Nome da filial; Pedidos principais/filhos; Número da Remessa; Origem do Pedido; Tipo de produto
- C: Número do ticket; Número da Remessa; Tipo de produto; Tipo primário; Tipo secundário; Valor da arbitragem; Data de declaração; Regional de declaração; Origem da Solicitação; Data de fechamento; Base responsável; Regional responsável; Qtd de pedidos de responsabilidade; Fonte de responsabilização; Origem do Pedido
- Q omitidas: 1
- P: current=1, size=20, networkCode, orgType, beginDate=2026-11-25, endDate=2026-11-25, waybillNos, countryId=1
**Dados de monitoramento > Declaração de tempo de transporte do tronco Novo** `transportPlatformIndex/mainLineTransTime`
- Aba “Detalhes”
- F: Tipo estatístico; Nome da regional; Tipo de pontualidade; A data de partida planejada começa; A data de partida planejada termina
- C: Data; Número da tarefa; Status da tarefa; Nome da rota; Atributos do negócio; Se linha temporária; Tipo de tarefa; Placa do veículo; Placa do semirreboque; Modelo do veículo; Nome da transportadora; Tipo de transportador; Tempo de check-in do PDD origem; Filial partida; Nome de estação de partida; hora de lacre; Tempo de partida planejada; CHECK-IN; Limite de check-in (min); Minutos de antecedência do check-in na origem; Horário real de partida; Tempo de atraso de partida (min); Tempo de assinatura de saída de estação; Filial chegada; PDD chegada; hora de deslacre; Horário planejado de chegada; Horário previsto de chegada; Horário real de chegada; Tempo de atraso(min); Tempo de assinatura para entrada na estação; Tempo de transporte planejado (min); Tempo real de transporte (min); Duração do atraso no trânsito (min); Tempo de início do carregamento; Tempo de término do carregamento; Duração de carregamento (min); Tempo de início de descarga; Tempo de término de descarga; Duração de descarga (min) …(+1)
- Q omitidas: 1
- P: current=1, size=20, statisticalType, onTimeType=1, startDate=2026-10-26, endDate=2026-11-25, countryId=1
**Dados de monitoramento > Relatório de remoção de lacre do veículo** `transportPlatformIndex/unsealVehicleReport`
- Aba “Detalhes”
- C: Número da tarefa; Número do lacre; Responsável pelo lacre; Responsável pela remoção do lacre; Motivos da anomalia
- Q omitidas: 1
- P: current=1, size=20, countryId=1
**Detalhes do pedido** `transportPlatformIndex/flightQuantityStatistics`
- Aba “Detalhes”
- F: Data do relatório de remessa; SC Origem; centro de transbordo de Destino; Regional Origem; Regional Destino; Data de criação do número de reserva; Hora de término da criação do número de reserva
- C: Data do relatório de remessa; Reserva No,; Nome da linha; Área da agência do ponto de entrega; Número principal pedido pai; Número do pacote; Número da Remessa; Aeroporto de origem; Aeroporto de destino; SC Origem; centro de transbordo de Destino; Regional de atribuição de pedidos; Regional Origem; Regional Destino; Base remetente; Ponto de entrega; Peso do conhecimento de embarque; Tempo de escaneamento para remessa aérea; Tempo de escaneamento da chegada aérea; Tempo de partida planejada; Tempo de pouso planejado; Hora de partida real; Hora de pouso real; Tempo de coleta do conhecimento de embarque; Tempo de assinatura do conhecimento de embarque
- Q omitidas: 1
- P: current=1, size=20, startDate=2026-11-25, endDate=2026-11-25, countryId=1
**Gestão de Monitoramento MDF-e** `transportPlatformIndex/MDFeManagement`
- Aba “Detalhes”
- F: Número da tarefa; MDF-e ID; Placa do veículo; Nome e Sobrenome CNH; Status de Envio
- C: Número da tarefa; MDF-e ID; Tipo de tarefa; Status da tarefa; CPF do motorista; Filial da operação; Placa do veículo; Estado de origem da carga no MDF-e; Estado de descarga do MDF-e; Tempo de MDF-e não fechado; Status do MDF-e; Data/Hora Geração; Data/Hora Envio TOTVS; Horário de Encerramento MDFe; ID do funcionário encerrado; Nome do funcionário encerrado
- Q omitidas: 1
- P: current=1, size=20, timeType=1, startTime=2026-11-26 00:00:00, endTime=2026-11-26 23:59:59, countryId=1
**Relatório de pontualidade do transporte de linha secundária Novo** `transportPlatformIndex/branchLineTransTime`
- Aba “Detalhes”
- F: Tipo estatístico; Nome da regional; Tipo de pontualidade; Atributos do negócio; Tipo de linha; A data de partida planejada começa; A data de partida planejada termina
- C: Data; Número da tarefa; Nome da tarefa; Atributos do negócio; Tipo de linha; Saída do dia; Quilometragem; Placa do veículo; Modelo do veículo; Código de estação de partida; Nome de estação de partida; Regional de saída do carro; Código de estação de chegada; Nome de estação de chegada; Regional de chegada do carro; Hora de partida planejada; Hora do check-in na origem; Limite de check-in (min); Minutos de antecedência do check-in na origem; Horário real de partida; Pontual na paritida; Previsão de chegada; Horário previsto de chegada; Tempo real de chegada; Pontual na chegada; Tempo planejado da viagem; Tempo deccorido da viagem; Se expirou; Divergência entre plano e realidade
- Q omitidas: 1
- P: current=1, size=20, statisticType, ontimeType=1, startTime=2026-10-25, endTime=2026-11-24, startFranchisesCode, startFranchisesName, endFranchisesCode, endFranchisesName, countryId=1

## Indicadores oficiais confirmados para a MG CGE (26/11/2026)
Consultas testadas com resposta da unidade, usadas no módulo "Indicadores teste Mikael" (parâmetros exatos em `indtestecore.js`).
- **Pontualidade da linha troncal:** `truncLine_sendOnTime_transfer` e `truncLine_arriveOnTime_transfer`: relatório mensal com uma coluna por dia (`24_total`, `24_isnotpunctuality` / `24_arrivenotontime`). 24/11: saída 4 de 6, chegada 7 de 18.
- **Relatório Operacional do Centro** (`dac_road_waybill_count`): saídas e chegadas previstas, atrasadas e não despachadas (troncal e secundária), recebido e não despachado, volumes previstos que não chegaram. 24/11: secundária 9 de 22 no prazo. As chegadas da secundária vieram zeradas.
- **Pesagem no centro de origem** (`opt_center_weight_total`): 24/11: 153 de 3.015 sem pesagem; 792 de 2.862 com erro acima de 0,5 kg.
- **Sem uso:** ocupação da secundária (`bus_branchline_load_rate`) sem linhas; consolidação (`network_bag_sum`) zerada; equipamento da esteira repete o indicador de triagem normal.

## Releitura das 90 telas sem consulta (26/11/2026)
As 90 telas foram reabertas com espera maior, sem erro e todas na rota certa, anotando também as chamadas feitas ao abrir. Só navegação e Consultar.

- 28 mostraram botão Consultar. Em 23 telas houve alguma chamada após o clique (contagem sem separar as chamadas comuns do sistema).
- Parâmetros lidos em 28 telas; campos de resposta em 11.
- 47 apareceram em branco (sem botões, filtros nem colunas). Conferida uma com carregamento do zero (`businessIndicatorIndex/DeliveryMonitoring`): continuou em branco. O usuário também abriu essa tela à mão e confirmou que fica em branco, portanto nela não é falha da leitura automática; as outras 46 não foram conferidas à mão. Causa não determinada. Chamadas anotadas em telas em branco não são confiáveis (podem ser da tela anterior) e foram descartadas.
- `NewPurchasingRequest`, `ChangeOrderScan` e `NoticeCard`: um aviso do JMS estava aberto (não foi clicado); leitura inválida.
- **Detalhe incompleto:** o filtro de saída do navegador bloqueou os trechos a partir da 6ª tela com bloco para gravar. Não foi reformatado nem fatiado para passar. Só os trechos abaixo foram trazidos.

### Detalhe trazido
`dataCabinndex/UnsentCustomerStatistics`
- P: current=1, size=20, diffDay, countryId=1

`biIndex/NetworkDisplayBoard`
- Ao abrir: bi:detail/unshipped_customer_statistics
- Q omitidas: 1

`crisbiIndex/CenterAnomalyStatistics`
- Ao abrir: bi:detail/equipment_detail_query
- P: current=1, size=20, timePage=day, countPage, startTime=2026-11-25 00:00:00, endTime=2026-11-25 23:59:59, networkCodeNew, countryId=1

`crisbiIndex/DwsSortingResultsInfo`
- Ao abrir: bi:detail/sdp_scan_abnormal_sort_total
- Q: bi:detail/sdp_scan_abnormal_sort_sum

`crisbiIndex/DwsAnomalyStatistics`
- Ao abrir: bi:detail/equipment_detail_query
- P: current=1, size=20, startTime=2026-11-25, endTime=2026-11-25, networkCodeNew, countryId=1

### Telas em branco
WaveManagement, FirstMileOrderMonitor, SignPictureReport, EndDriverDelivery, RepeatMonitoring, SignRangeMonitor, OnTimeDelivery, NetworkOperation, NetworkArrivalWarning, TransferOperation, TransferPieceNum, InCityTransitOwnershipMaintenance, advancePayment, knowledgeFile, myFavorite, WarehouseOverflowWarning, TrajectoryAnomaly, PlatformAging, ActualSign, CenterIndexConfig, kwaiWarehouseReport, DeliveryMonitoring, CollectionMonitor, networkDeliveryMonitor, ReturnSignMonitor, RejectRateMonitor, t0SignReport, ImitationCollect, NetworkCollectLeakage, NetworkDeliveryLeakage, ArriveAndSendLeakageNew, TikTokSegmentsMonitor, PocReport, SignProgress, AgingReport, deliveryPunctualityNew, scanQueryConstantlyNew, handoverPrint, orderTrackQuery, trackingExpress, goodsDisperseNew, projectWorkOrderManages, projectWorkOrderProcessings, NewRepertoryDetailed, NewMaterialPurchaseList, NewMaterialsputstorage, NewMaterielStorage
