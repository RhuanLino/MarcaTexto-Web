import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Marca-Texto: controle de estudos para concursos',
    short_name: 'Marca-Texto',
    description: 'Ciclo de estudos, edital verticalizado, cronograma, pomodoro, revisões, simulados, redações e competição entre perfis.',
    start_url: '/painel',
    scope: '/',
    display: 'standalone',
    background_color: '#18233A',
    theme_color: '#18233A',
    lang: 'pt-BR',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
}
