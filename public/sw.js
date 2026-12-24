/* Service worker: deixa o app abrir sem internet e trata o clique nas notificações.
   Guarda só as páginas e os arquivos; os dados da conta vêm da API e nunca são guardados. */
const CACHE = 'marca-texto-next-v1';

// telas guardadas logo na instalação (a casca de cada rota)
const PAGES = [
  '/painel', '/cronometro', '/plano', '/edital', '/revisoes', '/revisoes/flashcards', '/cronograma', '/horarios', '/historico',
  '/estatisticas', '/simulados', '/redacoes', '/competicao', '/config',
  '/config/perfis', '/config/estudo', '/config/notificacoes', '/config/ia', '/config/backup',
];
const ASSETS = ['/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      // uma página que falhar não impede as outras
      .then((c) => Promise.all([...PAGES, ...ASSETS].map((u) => c.add(u).catch(() => null))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const put = (req, res) => {
  if (res && res.ok && res.type === 'basic') {
    const copy = res.clone();
    caches.open(CACHE).then((c) => c.put(req, copy));
  }
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  // no Docker a API fica no mesmo endereço do site: não passa pelo cache
  if (url.pathname.startsWith('/api/')) return;

  // arquivos do build têm hash no nome e nunca mudam: cache primeiro
  if (url.pathname.startsWith('/_next/static/')) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => put(req, res))));
    return;
  }

  // páginas e o resto: rede primeiro (para pegar atualizações), cache se estiver offline
  e.respondWith(
    fetch(req).then((res) => put(req, res)).catch(async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') {
        // a mesma tela sem parâmetros, ou o painel
        return (await caches.match(url.pathname, { ignoreSearch: true })) || (await caches.match('/painel')) || Response.error();
      }
      return Response.error();
    }),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) { if ('focus' in c) return c.focus(); }
      return self.clients.openWindow('/painel');
    }),
  );
});
