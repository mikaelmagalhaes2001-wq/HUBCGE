// Catálogo de telas do Hub (id = nome do arquivo .html) e as telas padrão de cada grupo.
// O admin muda as telas dos grupos pelo próprio sistema (Administração > Telas por grupo); isto só vale até a primeira gravação.
export const GRUPOS = { admin: 'Administrador', pcp: 'PCP', producao: 'Produção' };
export const SEMPRE = ['hub', 'token'];   // todo usuário logado vê o Hub e o Token (precisa colar o token do JMS)

export const MODULOS = [
  { id: 'wesley', nome: 'Análises Wesley', cat: 'Análises' },
  { id: 'recebwesley', nome: 'Recebimento Wesley', cat: 'Análises' },
  { id: 'visaoneto', nome: 'Visão Neto', cat: 'Análises' },
  { id: 'indicadores', nome: 'Indicadores', cat: 'Análises' },
  { id: 'indteste', nome: 'Indicadores teste Mikael', cat: 'Análises' },
  { id: 'painel', nome: 'Recebimento (FBR)', cat: 'Operação' },
  { id: 'exp', nome: 'Expedição (D-2)', cat: 'Operação' },
  { id: 'registro', nome: 'Registro inteligente', cat: 'Operação' },
  { id: 'arbitragem', nome: 'Arbitragem', cat: 'Operação' },
  { id: 'prazo', nome: 'Prazo SC→HUB', cat: 'Operação' },
  { id: 'scsc', nome: 'Atraso SC→SC', cat: 'Operação' },
  { id: 'saida', nome: 'Saída de veículos', cat: 'Operação' },
  { id: 'viagens', nome: 'Viagens por destino', cat: 'Operação' },
  { id: 'backlog', nome: 'Backlog', cat: 'Operação' },
  { id: 'semmov', nome: 'SemMov', cat: 'Operação' },
  { id: 'previsao', nome: 'Previsão de descarga', cat: 'Operação' },
  { id: 'recebtv', nome: 'Recebimento TV', cat: 'Operação' },
  { id: 'falha', nome: 'Falha operacional', cat: 'Operação' },
  { id: 'sacas', nome: 'Utilização de Sacas', cat: 'Sorter e sacas' },
  { id: 'sacasvivo', nome: 'Sacas ao vivo', cat: 'Sorter e sacas' },
  { id: 'estoque', nome: 'Estoque de sacas', cat: 'Sorter e sacas' },
  { id: 'sorter', nome: 'Sorter', cat: 'Sorter e sacas' },
  { id: 'polar', nome: 'Sorter · Polar', cat: 'Sorter e sacas' },
  { id: 'sorterdata', nome: 'CGE Sorter Data', cat: 'Sorter e sacas' },
  { id: 'avaria', nome: 'Avarias', cat: 'Qualidade' },
  { id: 'extravio', nome: 'Extravios', cat: 'Qualidade' },
  { id: 'radar', nome: 'Expedido, não chegou', cat: 'Qualidade' },
  { id: 'enc', nome: 'Gerador ENC', cat: 'Qualidade' },
  { id: 'consulta', nome: 'Consulta em massa', cat: 'Ferramentas' },
  { id: 'nfe', nome: 'Consulta NF-e', cat: 'Ferramentas' },
];
export const IDS = MODULOS.map((m) => m.id);

// Ponto de partida (o admin ajusta depois no sistema)
export const PADRAO = {
  pcp: ['wesley', 'recebwesley', 'visaoneto', 'indicadores', 'indteste', 'prazo', 'scsc', 'saida', 'viagens', 'backlog', 'semmov', 'previsao', 'recebtv', 'falha', 'arbitragem', 'avaria', 'extravio', 'radar', 'enc', 'consulta', 'nfe'],
  producao: ['painel', 'exp', 'registro', 'saida', 'viagens', 'backlog', 'previsao', 'recebtv', 'falha', 'sacas', 'sacasvivo', 'estoque', 'sorter', 'polar', 'sorterdata', 'consulta', 'nfe'],
};
