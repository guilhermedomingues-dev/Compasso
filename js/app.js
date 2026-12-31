import { init, data, isConfigured } from './store.js';
import { toast } from './util.js';
import { icon } from './icons.js';
import login from './views/login.js';
import home from './views/home.js';
import session from './views/session.js';
import finish from './views/finish.js';
import stats from './views/stats.js';
import settings from './views/settings.js';

const routes = { '': home, sessao: session, encerrar: finish, corrigir: finish, estatisticas: stats, ajustes: settings };
const FOCUSED = [session, finish]; // telas sem menu, que não são redesenhadas quando chegam dados
const LIVE = [home, stats];        // telas que acompanham mudanças vindas de outro aparelho
const root = document.getElementById('view');
const nav = document.getElementById('nav');
const menu = document.getElementById('menu');
let cleanup, current;

menu.innerHTML = icon('menu', 24) + icon('x', 24);
const toggleMenu = (open) => menu.setAttribute('aria-expanded', open);
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { toggleMenu(false); menu.focus(); }
});

export const go = (path) => {
  if (location.hash === `#/${path}`) render(); else location.hash = `/${path}`;
};

function render() {
  cleanup?.();
  cleanup = null;
  const [name, arg] = location.hash.replace(/^#\/?/, '').split('/');
  const loading = data.user && !data.ready;
  current = !data.user ? login : loading ? null : routes[name] ?? home;
  toggleMenu(false);
  nav.hidden = !current || current === login || FOCUSED.includes(current);
  for (const a of nav.querySelectorAll('nav a')) {
    if (a.hash.replace(/^#\/?/, '') === name) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if (loading) { root.innerHTML = '<p class="loading muted">Carregando seus estudos…</p>'; return; }
  root.replaceChildren();
  const el = document.createElement('div');
  root.append(el);
  cleanup = current(el, arg);
}

window.addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
init((event, err) => {
  // Ao sair, volta ao endereço inicial para o próximo login começar no Início.
  if (event === 'user' && !data.user) history.replaceState(null, '', location.pathname + location.search);
  if (event === 'error') {
    toast(err?.code === 'permission-denied' ? 'Sem permissão para acessar os dados.' : 'Não foi possível sincronizar os dados.');
  } else if (event === 'user' || !current || (LIVE.includes(current) && !document.querySelector('dialog[open]'))) render();
}).catch((e) => {
  console.error(e);
  root.innerHTML = '<div class="empty"><h2>Não foi possível conectar</h2><p class="muted">Verifique a internet e recarregue a página.</p></div>';
});
if (!isConfigured) console.info('Firebase não configurado. Use ?demo para experimentar.');
