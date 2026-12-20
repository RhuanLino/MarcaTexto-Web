/* Menu e telas do app. `ready` indica as telas já migradas para React;
   as outras mostram um aviso apontando o arquivo original em ../js/views. */

export interface NavItem { id: string; label: string; icon: string; ready?: boolean }
export type NavEntry = NavItem | { group: string };

export const NAV: NavEntry[] = [
  { group: 'Estudar' },
  { id: 'painel', label: 'Painel', icon: 'painel', ready: true },
  { id: 'estudar', label: 'Estudar agora', icon: 'play', ready: true },
  { id: 'cronometro', label: 'Cronômetro', icon: 'timer', ready: true },
  { id: 'plano', label: 'Plano e ciclo', icon: 'plano', ready: true },
  { id: 'edital', label: 'Edital verticalizado', icon: 'edital', ready: true },
  { id: 'revisoes', label: 'Revisões', icon: 'revisao', ready: true },
  { group: 'Organizar' },
  { id: 'cronograma', label: 'Cronograma', icon: 'cal', ready: true },
  { id: 'horarios', label: 'Horários da semana', icon: 'horarios', ready: true },
  { id: 'historico', label: 'Histórico', icon: 'historico', ready: true },
  { group: 'Acompanhar' },
  { id: 'estatisticas', label: 'Estatísticas', icon: 'stats', ready: true },
  { id: 'simulados', label: 'Simulados', icon: 'simulado', ready: true },
  { id: 'redacoes', label: 'Redações', icon: 'redacao', ready: true },
  { id: 'competicao', label: 'Competição', icon: 'trofeu', ready: true },
  { group: '' },
  { id: 'config', label: 'Configurações', icon: 'config', ready: true },
  { id: 'ajuda', label: 'Ajuda', icon: 'ajuda', ready: true },
];

export const VIEWS = NAV.filter((n): n is NavItem => 'id' in n);
export const BOTTOM = ['painel', 'estudar', 'cronometro', 'edital'];
export const viewById = (id: string) => VIEWS.find((v) => v.id === id);
