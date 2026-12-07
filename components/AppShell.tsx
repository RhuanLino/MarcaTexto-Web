'use client';

/* Casca do app: carrega os dados do navegador, aplica o tema, mostra o
   onboarding quando preciso e desenha menu lateral, barra do topo e atalhos. */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Store } from '@/lib/store';
import { Timer, useTimer } from '@/lib/timer';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import { fmtDateTime } from '@/lib/utils';
import { BOTTOM, NAV, viewById } from '@/lib/nav';
import { DialogsProvider, useDialogs } from './Dialogs';
import { Icon } from './Icon';
import { Onboarding } from './Onboarding';
import { Avatar, Popover, Toaster } from './ui';
import { Tooltip } from './charts';

export function AppShell({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    Store.load();
    // perfil importado (competidor) não pode ser o perfil em uso
    if (Store.me?.imported) Store.setActive(Store.localProfiles()[0]?.id || null);
    Timer.load();
    setReady(true); // eslint-disable-line react-hooks/set-state-in-effect -- os dados só existem no navegador
  }, []);
  return (
    <DialogsProvider>
      {/* a página é sempre renderizada (o Next valida a navegação instantânea);
          cada tela espera Store.loaded antes de ler os dados */}
      {ready ? <Gate>{children}</Gate> : <div hidden>{children}</div>}
      <Toaster />
      <Tooltip />
    </DialogsProvider>
  );
}

function needsOnboarding() {
  return !Store.localProfiles().length || !Store.me || Store.me.imported;
}

function Gate({ children }: { children: React.ReactNode }) {
  useStore();
  const [onboarding, setOnboarding] = useState(needsOnboarding);
  const theme = Store.root.theme;

  useEffect(() => {
    const t = theme || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.setAttribute('data-theme', t);
    const meta = document.querySelector<HTMLMetaElement>('meta[name=theme-color]');
    if (meta) meta.content = t === 'dark' ? '#0a0f1c' : '#18233A';
  }, [theme]);

  if (onboarding || needsOnboarding()) return <><Onboarding onDone={() => setOnboarding(false)} /><div hidden>{children}</div></>;
  return <Chrome>{children}</Chrome>;
}

type Pop = { kind: 'profile' | 'bell' | 'plan'; anchor: HTMLElement } | null;

function Chrome({ children }: { children: React.ReactNode }) {
  useStore();
  const pathname = usePathname();
  const router = useRouter();
  const dialogs = useDialogs();
  const current = pathname.split('/')[1] || 'painel';
  const view = viewById(current);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pop, setPop] = useState<Pop>(null);
  const closePop = useCallback(() => setPop(null), []);

  const me = Store.me!;
  const plan = Store.plan();
  const unread = Store.d.notifications.some((n) => !n.read);
  const pending = plan ? Store.pendingReviews().length : 0;

  // fecha o menu e popovers ao trocar de tela
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) { setLastPath(pathname); setSidebarOpen(false); setPop(null); }

  const toggleTheme = () => {
    const cur = document.documentElement.getAttribute('data-theme');
    Store.setTheme(cur === 'dark' ? 'light' : 'dark');
  };

  const switchProfile = async (id: string, skipPin = false) => {
    const p = Store.profile(id);
    if (!p) return;
    if (!skipPin && !(await dialogs.askPin(p))) return;
    if (Timer.active && Timer.state!.profileId !== id) {
      const ok = await dialogs.confirm('Há um cronômetro em andamento no perfil atual. Trocar de perfil vai descartá-lo. Continuar?', { danger: true, ok: 'Trocar e descartar' });
      if (!ok) return;
      Timer.reset();
    }
    Store.setActive(id);
    toast('Agora estudando como ' + p.name + '.', 'ok');
  };

  return (
    <div id="app" className="app">
      <aside className={'sidebar' + (sidebarOpen ? ' open' : '')} aria-label="Menu principal">
        <Link className="brand" href="/painel" aria-label="Marca-Texto, ir para o painel">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-name">Marca-Texto</span>
        </Link>
        <nav className="nav">
          {NAV.map((n, i) => {
            if (!('id' in n)) return n.group ? <div key={i} className="nav-group">{n.group}</div> : <div key={i} style={{ flex: 1 }} />;
            const active = current === n.id;
            const badge = n.id === 'revisoes' ? pending : 0;
            return (
              <Link key={n.id} href={'/' + n.id} className={active ? 'active' : ''} aria-current={active ? 'page' : undefined}>
                <Icon name={n.icon} /><span>{n.label}</span>
                {badge ? <span className="badge-count" aria-label={badge + ' pendentes'}>{badge}</span> : null}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-foot">
          <button className="plan-switch" type="button" onClick={(e) => setPop({ kind: 'plan', anchor: e.currentTarget })}>
            <small>Plano ativo</small><strong>{plan ? plan.name : 'Nenhum plano'}</strong>
          </button>
        </div>
      </aside>
      {sidebarOpen && <div className="scrim" onClick={() => setSidebarOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <button className="icon-btn menu-btn" type="button" aria-label="Abrir menu" onClick={() => setSidebarOpen(true)}><Icon name="menu" /></button>
          <h1 className="page-title">{view?.label || 'Painel'}</h1>
          <div className="topbar-actions">
            <TimerChip hidden={current === 'cronometro'} onOpen={() => router.push('/cronometro')} />
            <button className="icon-btn" type="button" aria-label="Alternar tema claro e escuro" onClick={toggleTheme}><Icon name="moon" /></button>
            <button className="icon-btn bell" type="button" aria-label="Notificações" onClick={(e) => {
              setPop({ kind: 'bell', anchor: e.currentTarget });
              if (unread) Store.markNotifsRead();
            }}>
              <Icon name="bell" />
              <span className="bell-dot" hidden={!unread} />
            </button>
            <button className="profile-btn" type="button" aria-haspopup="true" onClick={(e) => setPop({ kind: 'profile', anchor: e.currentTarget })}>
              <Avatar p={me} /><span className="name">{me.name}</span>
            </button>
          </div>
        </header>
        <main id="view" className="view" tabIndex={-1}>{children}</main>
      </div>

      <nav className="bottom-nav" aria-label="Atalhos">
        {BOTTOM.map((id) => {
          const n = viewById(id)!;
          return <Link key={id} href={'/' + id} className={current === id ? 'active' : ''}><Icon name={n.icon} /><span>{n.label.split(' ')[0]}</span></Link>;
        })}
        <a href="#" onClick={(e) => { e.preventDefault(); setSidebarOpen(true); }}><Icon name="more" /><span>Mais</span></a>
      </nav>

      <div id="popover-root">
        {pop?.kind === 'profile' && (
          <Popover anchor={pop.anchor} onClose={closePop}>
            <div className="pop-title">Perfil em uso</div>
            <div className="pop-item on"><Avatar p={me} size="sm" /><strong>{me.name}</strong></div>
            {Store.localProfiles().filter((p) => p.id !== me.id).length > 0 && <>
              <hr /><div className="pop-title">Trocar para</div>
              {Store.localProfiles().filter((p) => p.id !== me.id).map((p) => (
                <button key={p.id} className="pop-item" onClick={() => { closePop(); switchProfile(p.id); }}>
                  <Avatar p={p} size="sm" />{p.name}{p.pin ? <span className="muted small"> (PIN)</span> : null}
                </button>
              ))}
            </>}
            <hr />
            <button className="pop-item" onClick={() => { closePop(); dialogs.openProfile(null, (np) => switchProfile(np.id, true)); }}>
              <Icon name="plus" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} />Novo perfil
            </button>
            <button className="pop-item" onClick={() => { closePop(); dialogs.openProfile(me); }}>Editar meu perfil</button>
            <button className="pop-item" onClick={() => { closePop(); router.push('/competicao'); }}>Ver competição</button>
            <button className="pop-item" onClick={() => { closePop(); router.push('/config'); }}>Gerenciar perfis e backup</button>
          </Popover>
        )}
        {pop?.kind === 'bell' && (
          <Popover anchor={pop.anchor} onClose={closePop}>
            <div className="pop-title">Notificações</div>
            {!Store.settings.notify.enabled && (
              <div className="notif" style={{ background: 'var(--warn-soft)' }}>
                Os lembretes de horários e revisões estão desligados. <Link href="/config" onClick={closePop}>Configurar</Link>
              </div>
            )}
            <div className="notif-list">
              {Store.d.notifications.length
                ? Store.d.notifications.slice(0, 30).map((n) => (
                  <div key={n.id} className={'notif ' + (n.read ? '' : 'unread')}><strong>{n.title}</strong><div>{n.body}</div><time>{fmtDateTime(n.at)}</time></div>
                ))
                : <div className="notif muted">Nenhuma notificação ainda.</div>}
            </div>
            {Store.d.notifications.length > 0 && <><hr /><button className="pop-item" onClick={() => { Store.clearNotifs(); closePop(); }}>Limpar notificações</button></>}
          </Popover>
        )}
        {pop?.kind === 'plan' && (
          <Popover anchor={pop.anchor} onClose={closePop} placement="above">
            <div className="pop-title">Seus planos</div>
            {Store.plans().length
              ? Store.plans().map((p) => (
                <button key={p.id} className={'pop-item ' + (plan && p.id === plan.id ? 'on' : '')} onClick={() => { Store.setActivePlan(p.id); closePop(); toast('Plano ativo trocado.', 'ok'); }}>
                  <span><strong>{p.name}</strong><br /><span className="muted small">{[p.cargo, p.banca].filter(Boolean).join(', ') || 'Sem cargo ou banca'}</span></span>
                </button>
              ))
              : <div className="notif muted">Nenhum plano criado.</div>}
            <hr />
            <button className="pop-item" onClick={() => { closePop(); dialogs.openPlan(); }}>Novo plano</button>
            <Link className="pop-item" href="/plano" style={{ textDecoration: 'none', color: 'inherit' }} onClick={closePop}>Gerenciar planos</Link>
          </Popover>
        )}
      </div>
    </div>
  );
}

/* Chip do cronômetro na barra do topo (e o tempo no título da aba) */
function TimerChip({ hidden, onOpen }: { hidden: boolean; onOpen: () => void }) {
  const timer = useTimer();
  const st = timer.state;
  const show = !!st && st.profileId === Store.root.activeProfileId && !hidden;
  const display = show ? timer.display() : '';

  useEffect(() => {
    const base = document.title.replace(/^\(\S+\) /, '');
    document.title = show ? '(' + display + ') ' + base : base;
  }, [show, display]);

  if (!show) return null;
  return (
    <button className={'timer-chip' + (st.running ? '' : ' paused')} type="button" onClick={onOpen} aria-label={'Cronômetro: ' + display + '. Abrir cronômetro'}>
      <span className="pulse" />{display}<span className="small" style={{ fontWeight: 400 }}>{timer.phaseLabel()}</span>
    </button>
  );
}
