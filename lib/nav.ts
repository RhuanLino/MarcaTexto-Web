/* Menu e telas do app. `ready` indica as telas já migradas para React;
   as outras mostram um aviso apontando o arquivo original em ../js/views. */

export interface NavItem { id: string; label: string; icon: string; ready?: boolean }
export type NavEntry = NavItem | { group: string };

export const NAV: NavEntry[] = [
  { group: 'Estudar' },
  { id: 'painel', label: 'Painel', icon: 'painel', ready: true },
  { id: 'cronometro', label: 'Cronômetro', icon: 'timer', ready: true },
  { id: 'plano', label: 'Plano e ciclo', icon: 'plano', ready: true },
  { id: 'edital', label: 'Edital verticalizado', icon: 'edital', ready: true },
  { id: 'revisoes', label: 'Revisões', icon: 'revisao', ready: true },
  { group: 'Organizar' },
  { id: 'cronograma', label: 'Cronograma', icon: 'cal', ready: true },
  { id: 'horarios', label: 'Horários da semana', icon: 'horarios' },
  { id: 'historico', label: 'Histórico', icon: 'historico', ready: true },
  { group: 'Acompanhar' },
  { id: 'estatisticas', label: 'Estatísticas', icon: 'stats' },
  { id: 'simulados', label: 'Simulados', icon: 'simulado' },
  { id: 'redacoes', label: 'Redações', icon: 'redacao' },
  { id: 'competicao', label: 'Competição', icon: 'trofeu' },
  { group: '' },
  { id: 'config', label: 'Configurações', icon: 'config' },
];

export const VIEWS = NAV.filter((n): n is NavItem => 'id' in n);
export const BOTTOM = ['painel', 'cronometro', 'edital', 'cronograma'];
export const viewById = (id: string) => VIEWS.find((v) => v.id === id);
