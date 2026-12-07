import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible, Familjen_Grotesk, Literata } from 'next/font/google';
import { AppShell } from '@/components/AppShell';
import './globals.css';

const body = Atkinson_Hyperlegible({ weight: ['400', '700'], style: ['normal', 'italic'], subsets: ['latin'], variable: '--nf-body' });
const display = Familjen_Grotesk({ weight: ['500', '600', '700'], subsets: ['latin'], variable: '--nf-display' });
const sheet = Literata({ subsets: ['latin'], axes: ['opsz'], variable: '--nf-sheet' });

export const metadata: Metadata = {
  title: { default: 'Marca-Texto | Controle de estudos para concursos', template: '%s | Marca-Texto' },
  description: 'Controle de estudos para concursos: ciclo, edital verticalizado, cronograma, pomodoro, revisões, simulados, redações e competição entre perfis.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icons/icon.svg', apple: '/icons/icon-192.png' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#18233A',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="pt-BR" className={`${body.variable} ${display.variable} ${sheet.variable}`} suppressHydrationWarning>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
