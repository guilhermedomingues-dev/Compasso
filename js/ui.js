// Trechos de interface usados por mais de uma tela.
import { esc, pct } from './format.js';

/** Acerto (em %) a partir do qual o desempenho aparece em verde; abaixo, em vermelho. */
const GOOD_PCT = 85;

/** Cores das matérias, em uma ordem que pessoas com daltonismo conseguem distinguir. */
export const SUBJECT_COLORS = [
  { name: 'Azul', hex: '#257de0' },
  { name: 'Laranja', hex: '#f47230' },
  { name: 'Turquesa', hex: '#00b894' },
  { name: 'Amarelo', hex: '#f2a600' },
  { name: 'Rosa', hex: '#ee7fac' },
  { name: 'Verde', hex: '#008a17' },
  { name: 'Violeta', hex: '#6a4ce2' },
  { name: 'Vermelho', hex: '#ec4647' },
];

/** Usa o percentual arredondado, o mesmo que aparece na tela. */
export const level = (rate) => (Math.round(rate * 100) >= GOOD_PCT ? 'high' : 'low');

/** Classes que colorem um percentual de acerto; vazio quando não há dado. */
export const tone = (rate) => (rate == null ? '' : `tone ${level(rate)}`);

export const coloredPct = (rate) => `<span class="${tone(rate)}">${pct(rate)}</span>`;

export const score = ({ correct, n }) => `${coloredPct(correct / n)} · ${correct} de ${n}`;

export const dot = (subject) => `<i class="dot" style="--c:${esc(subject.color)}"></i>`;

export const subjectName = (subject) =>
  `<span class="name">${dot(subject)}${esc(subject.name)}</span>`;

export const hitRate = ({ rate, correct, n }) => `
  <div class="hitrate ${level(rate)}">
    <div class="track"><i style="width:${rate * 100}%"></i></div>
    <b class="num">${pct(rate)}</b>
    <span class="muted small num" title="acertos / questões">${correct}/${n}</span>
  </div>`;

/** Itens de uma faixa de métricas: [{ label, value, format, note?, hint? }] */
export const metricItems = (metrics) =>
  metrics
    .map(
      ({ label, value, format, note, hint }) => `
        <div ${hint ? `title="${hint}"` : ''}>
          <dt>${label}</dt>
          <dd class="figure ${format === pct ? tone(value) : ''}">${format(value)}</dd>
          ${note ? `<dd class="note">${note}</dd>` : ''}
        </div>`,
    )
    .join('');

let toastTimer;
export function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3500);
}

/** Janela de confirmação. Resolve true ou false. */
export function confirmBox({ title, text, ok, cancel = 'Cancelar', danger = false }) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.innerHTML = `
      <form method="dialog">
        <h2>${esc(title)}</h2>
        <p class="muted">${esc(text)}</p>
        <div class="actions">
          <button class="btn" value="no">${esc(cancel)}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${esc(ok)}</button>
        </div>
      </form>`;
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(dialog.returnValue === 'yes');
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
