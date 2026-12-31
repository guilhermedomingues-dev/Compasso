import { init, data } from './store.js';
import { parseRoute } from './router.js';
import { toast } from './ui.js';
import { icon } from './icons.js';
import login from './views/login.js';
import home from './views/home.js';
import session from './views/session.js';
import finish from './views/finish.js';
import stats from './views/stats.js';
import settings from './views/settings.js';

// Cada tela recebe o elemento em que se desenha e pode devolver uma função de limpeza.
const ROUTES = {
  '': home,
  sessao: session,
  encerrar: finish,
  corrigir: finish,
  estatisticas: stats,
  ajustes: settings,
};
const WITHOUT_MENU = [login, session, finish];
const REDRAW_ON_DATA = [home, stats]; // nas outras, redesenhar apagaria o que está sendo feito

const root = document.getElementById('view');
const nav = document.getElementById('nav');
const menu = document.getElementById('menu');
let current;
let cleanup;

const isMenuOpen = () => menu.getAttribute('aria-expanded') === 'true';
const toggleMenu = (open) => menu.setAttribute('aria-expanded', open);

menu.innerHTML = icon('menu', 24) + icon('x', 24);
menu.addEventListener('click', () => toggleMenu(!isMenuOpen()));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !isMenuOpen()) return;
  toggleMenu(false);
  menu.focus();
});

function viewFor(name) {
  if (!data.user) return login;
  if (!data.ready) return null;
  return ROUTES[name] ?? home;
}

function render() {
  cleanup?.();
  cleanup = null;
  const [name, arg] = parseRoute();
  current = viewFor(name);

  toggleMenu(false);
  nav.hidden = !current || WITHOUT_MENU.includes(current);
  for (const link of nav.querySelectorAll('nav a')) {
    if (parseRoute(link.hash)[0] === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }

  if (!current) {
    root.innerHTML = '<p class="loading muted">Carregando seus estudos…</p>';
    return;
  }
  const el = document.createElement('div');
  root.replaceChildren(el);
  cleanup = current(el, arg);
}

function onUserChange() {
  // Ao sair, volta ao endereço inicial para o próximo login começar no Início.
  if (!data.user) history.replaceState(null, '', location.pathname + location.search);
  render();
}

function onDataChange() {
  const canRedraw = REDRAW_ON_DATA.includes(current) && !document.querySelector('dialog[open]');
  if (!current || canRedraw) render();
}

function onSyncError(error) {
  toast(
    error.code === 'permission-denied'
      ? 'Sem permissão para acessar os dados.'
      : 'Não foi possível sincronizar os dados.',
  );
}

window.addEventListener('hashchange', () => {
  render();
  scrollTo(0, 0);
});

init({ onUserChange, onDataChange, onSyncError }).catch((error) => {
  console.error(error);
  root.innerHTML = `
    <div class="empty">
      <h2>Não foi possível conectar</h2>
      <p class="muted">Verifique a internet e recarregue a página.</p>
    </div>`;
});
