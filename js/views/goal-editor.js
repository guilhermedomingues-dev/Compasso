// Editor dos dias e tempos de estudo, nos Ajustes. Salva sozinho a cada mudança.
import { data, saveGoals } from '../store.js';
import { extraMinutes, setGoal } from '../streak.js';
import { sum } from '../stats.js';
import { duration, plural } from '../format.js';
import { toast } from '../ui.js';

const DAY_NAMES = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const DEFAULT_MINUTES = 60;
const ALL_DAYS = 'all';

/** `target`: índice do dia ou ALL_DAYS. */
const timeField = (minutes, target, description) => `
  <span class="time-field">
    <input type="number" min="0" max="23" inputmode="numeric" data-h data-of="${target}"
      value="${Math.floor(minutes / 60)}" aria-label="Horas ${description}">h
    <input type="number" min="0" max="59" step="5" inputmode="numeric" data-m data-of="${target}"
      value="${minutes % 60}" aria-label="Minutos ${description}">min
  </span>`;

const rules = (minutes) => `
  <ul class="rules muted small">
    <li>Cumpriu o tempo do dia: a sequência aumenta.</li>
    <li>Dia de folga: a sequência fica como está.</li>
    <li>Estudou ${duration(extraMinutes(minutes))} ou mais na folga: ganha um congelamento.</li>
    <li>Não cumpriu em um dia de estudo: um congelamento é usado sozinho. Sem congelamento, a sequência recomeça.</li>
  </ul>`;

export function goalEditor(root) {
  const minutes = [...(data.goals.at(-1)?.minutes ?? Array(7).fill(0))];
  const studyMinutes = () => minutes.filter((m) => m > 0);
  let sameTime = new Set(studyMinutes()).size < 2;
  let sharedMinutes = studyMinutes()[0] ?? DEFAULT_MINUTES;

  function save() {
    if (data.goals.length || studyMinutes().length) saveGoals(setGoal(data.goals, [...minutes]));
  }

  function setAllDays(value) {
    sharedMinutes = value;
    minutes.forEach((m, day) => {
      if (m) minutes[day] = value;
    });
  }

  function dayColumn(day) {
    const value = minutes[day];
    const ownTime = value
      ? timeField(value, day, `de ${DAY_NAMES[day]}`)
      : '<span class="muted small">folga</span>';
    return `
      <div class="day ${value ? 'on' : ''}">
        <button type="button" data-day="${day}" aria-pressed="${value > 0}">${DAY_NAMES[day]}</button>
        ${sameTime ? '' : ownTime}
      </div>`;
  }

  function summary() {
    const selected = studyMinutes();
    if (!selected.length) {
      return '<p class="muted small">Nenhum dia marcado: a sequência fica desligada.</p>';
    }
    return `
      <div class="same-time">
        <label class="check">
          <input type="checkbox" id="same" ${sameTime ? 'checked' : ''}> Mesmo tempo em todos os dias
        </label>
        ${sameTime ? timeField(sharedMinutes, ALL_DAYS, 'por dia') : ''}
      </div>
      <p><b>${plural(selected.length, 'dia', 'dias')} por semana, ${duration(sum(selected))} no total.</b></p>
      ${rules(minutes)}`;
  }

  function paint() {
    root.innerHTML = `
      <header>
        <h2>Sequência de estudos</h2>
        <p class="muted">Marque os dias em que você estuda. Depois é só estudar: a contagem é automática.</p>
      </header>
      <div class="days">${DISPLAY_ORDER.map(dayColumn).join('')}</div>
      ${summary()}`;
  }

  function readTime(target) {
    const read = (unit) => {
      const input = root.querySelector(`[data-${unit}][data-of="${target}"]`);
      return Math.min(input.max, Math.max(0, Math.floor(input.value)));
    };
    return read('h') * 60 + read('m');
  }

  function changeTime(target) {
    const value = readTime(target);
    if (!value) toast('Informe um tempo maior que zero. Para folga, desmarque o dia.');
    else if (target === ALL_DAYS) setAllDays(value);
    else minutes[target] = value;
    save();
    setTimeout(repaintKeepingFocus); // espera o foco chegar ao próximo campo
  }

  function repaintKeepingFocus() {
    const focused = root.contains(document.activeElement) ? document.activeElement : null;
    if (focused?.matches('[data-day], #same')) return; // o clique em curso redesenha
    paint();
    if (!focused) return;
    const unit = 'h' in focused.dataset ? 'h' : 'm';
    const input = root.querySelector(`[data-${unit}][data-of="${focused.dataset.of}"]`);
    input.focus();
    input.select();
  }

  root.addEventListener('click', ({ target }) => {
    const { day } = target.dataset;
    if (!day) return;
    minutes[day] = minutes[day] ? 0 : sharedMinutes;
    save();
    paint();
    root.querySelector(`[data-day="${day}"]`).focus();
  });
  root.addEventListener('change', ({ target }) => {
    if (target.id !== 'same') {
      changeTime(target.dataset.of);
      return;
    }
    sameTime = target.checked;
    if (sameTime) {
      setAllDays(Math.max(...studyMinutes()));
      save();
    }
    paint();
  });
  paint();
}
