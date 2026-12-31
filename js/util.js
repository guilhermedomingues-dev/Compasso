// Formatação e pequenos utilitários compartilhados pelas telas.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

const two = (n) => String(n).padStart(2, '0');

/** 3725000 -> "1:02:05" */
export function clock(ms) {
  const t = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
  return h ? `${h}:${two(m)}:${two(s)}` : `${two(m)}:${two(s)}`;
}

/** Tempo por questão: 95000 -> "1min 35s" */
export function perQuestion(ms) {
  if (ms == null || !isFinite(ms)) return '–';
  const t = Math.round(ms / 1000), m = Math.floor(t / 60), s = t % 60;
  return m ? `${m}min ${two(s)}s` : `${s}s`;
}

/** Tempo total: 5400000 -> "1h 30min" */
export function hours(ms) {
  const t = Math.round(ms / 60000), h = Math.floor(t / 60);
  return h ? `${h}h ${two(t % 60)}min` : `${t}min`;
}

export const pct = (v) => (v == null ? '–' : `${Math.round(v * 100)}%`);
/** Acerto a partir do qual o desempenho aparece em verde; abaixo, em vermelho. */
export const GOOD_PCT = 85;
/** Classe CSS do desempenho, pelo percentual arredondado que aparece na tela. */
export const level = (rate) => (Math.round(rate * 100) >= GOOD_PCT ? 'high' : 'low');
/** Classes que colorem um número de acerto; vazio quando não há dado. */
export const tone = (rate) => (rate == null ? '' : `tone ${level(rate)}`);
/** Percentual de acerto já colorido, em HTML. */
export const pctTone = (rate) => `<span class="${tone(rate)}">${pct(rate)}</span>`;
export const plural = (n, um, varios) => `${n.toLocaleString('pt-BR')} ${n === 1 ? um : varios}`;

const dShort = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit' });
const dFull = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const dateShort = (ts) => dShort.format(ts);
export const dateFull = (ts) => dFull.format(ts).replace(',', ' às');

export function ago(ts, now = Date.now()) {
  const day = (t) => { const d = new Date(t); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5; };
  const d = day(now) - day(ts);
  return d <= 0 ? 'hoje' : d === 1 ? 'ontem' : d < 30 ? `há ${d} dias` : dateShort(ts);
}

// Cores das matérias: ordem fixa e distinguível por pessoas com daltonismo.
export const COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const COLOR_NAMES = ['Azul', 'Laranja', 'Turquesa', 'Amarelo', 'Rosa', 'Verde', 'Violeta', 'Vermelho'];

let toastTimer;
export function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

/** Janela de confirmação. Resolve true ou false. */
export function confirmBox({ title, text, ok, cancel = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dialog';
    d.innerHTML = `<form method="dialog"><h2>${esc(title)}</h2><p class="muted">${esc(text)}</p>
      <div class="actions"><button class="btn" value="no">${esc(cancel)}</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(ok)}</button></div></form>`;
    d.addEventListener('close', () => { d.remove(); resolve(d.returnValue === 'yes'); });
    document.body.append(d);
    d.showModal();
  });
}
