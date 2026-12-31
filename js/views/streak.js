// Partes visuais da sequência de estudos: blocos do Início e mensagens da sessão.
import { data } from '../store.js';
import { compute } from '../streak.js';
import { MINUTE } from '../dates.js';
import { duration, plural } from '../format.js';
import { icon } from '../icons.js';

const WEEK = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const COLUMN_HEIGHT = 112;

const DAY_STATUS = {
  met: { mark: 'check', text: 'meta cumprida' },
  extra: { mark: 'plus', text: 'dia extra, ganhou um congelamento' },
  frozen: { mark: 'snowflake', text: 'protegido por um congelamento' },
  missed: { mark: 'minus', text: 'meta não cumprida' },
  rest: { text: 'folga' },
  pending: { text: 'hoje' },
  future: { text: 'dia de estudo' },
  none: {},
};

// Arredonda contra quem estuda: o que falta para cima, o que já foi feito para baixo.
const remaining = (ms) => duration(Math.max(1, Math.ceil(ms / MINUTE)));
const studied = (ms) => duration(Math.floor(ms / MINUTE));
const daysInARow = (n) => plural(n, 'dia seguido', 'dias seguidos');

export const currentStreak = () => compute(data.sessions, data.goals);

function todayMessage({ current, today, frozen }) {
  const { status, ms, target } = today;
  if (status === 'met') return 'Meta de hoje cumprida. Até a próxima!';
  if (status === 'extra') return 'Dia extra! Você ganhou um congelamento.';
  if (status === 'rest') return 'Hoje é sua folga. Se estudar mesmo assim, ganha um congelamento.';

  const goal = ms ? `Faltam ${remaining(target - ms)} hoje` : `Estude ${studied(target)} hoje`;
  if (frozen) return `Um congelamento protegeu sua sequência. ${goal} para continuar.`;
  if (current) return `${goal} para chegar a ${daysInARow(current + 1)}.`;
  return `${goal} para começar uma sequência.`;
}

const invite = `
  <div class="banner streak-invite">
    <span>
      ${icon('flame')}<b>Crie sua sequência de estudos</b>
      <span class="muted">Escolha seus dias uma vez e o Compasso conta o resto.</span>
    </span>
    <a class="btn" href="#/ajustes">Escolher dias</a>
  </div>`;

function weekday({ status, ms }, name, { isToday, longest }) {
  const { mark, text } = DAY_STATUS[status];
  const details = [text, ms && `${studied(ms)} de estudo`].filter(Boolean).join(', ');
  const label = `${name}: ${details || 'sem estudo'}`;
  const height = Math.round((ms / longest) * COLUMN_HEIGHT);
  const compactTime = studied(ms).replace(/h (\d+)min/, 'h$1'); // "1h 30min" -> "1h30"
  return `
    <li class="${isToday ? 'now' : ''}" title="${label}" aria-label="${label}">
      <div class="plot" aria-hidden="true">
        ${ms ? `<span>${compactTime}</span>` : ''}
        <div class="col ${ms ? '' : 'zero'}" style="height:${height}px"></div>
      </div>
      <span class="day" aria-hidden="true">${name.slice(0, 3)}</span>
      <span class="status" aria-hidden="true">${mark ? icon(mark, 16) : ''}</span>
    </li>`;
}

function goalBar({ ms, target }) {
  const percent = Math.min(100, (ms / target) * 100);
  return `
    <div class="goal-time">
      <b class="figure">${studied(ms)}</b><span class="muted">de ${studied(target)}</span>
    </div>
    <div class="track" role="img" aria-label="${Math.floor(percent)}% da meta">
      <i style="width:${percent}%"></i>
    </div>`;
}

/** Blocos do Início. Sem metas ainda, vira um convite; com a sequência desligada, some. */
export function streakCards() {
  if (!data.goals.length) return invite;
  const streak = currentStreak();
  if (!streak) return '';

  const { week, today, credits, best } = streak;
  const longest = Math.max(MINUTE, ...week.map((day) => day.ms));
  const days = week.map((day, i) =>
    weekday(day, WEEK[i], { isToday: day.key === today.key, longest }),
  );
  return `
    <div class="cols">
      <section class="card span-7">
        <header class="card-title">${icon('chart')}<h2>Atividade da semana</h2></header>
        <ol class="week">${days.join('')}</ol>
      </section>
      <section class="card span-5 streak">
        <header class="card-title">${icon('target')}<h2>Meta de hoje</h2></header>
        ${today.target ? goalBar(today) : ''}
        <p class="msg">${todayMessage(streak)}</p>
        <p class="keep">
          <span title="Usados sozinhos quando você falta em um dia de estudo">
            ${icon('snowflake', 16)}${plural(credits, 'congelamento', 'congelamentos')}
          </span>
          <span>${icon('flame', 16)}Recorde de ${plural(best, 'dia', 'dias')}</span>
        </p>
      </section>
    </div>`;
}

/** Devolve a função que descreve a meta do dia, dado o tempo da sessão em andamento. */
export function goalProgress(startedAt) {
  const streak = compute(data.sessions, data.goals, startedAt);
  if (!streak) return () => null;

  const { ms, target, extra, status } = streak.today;
  if (status === 'met' || status === 'extra') {
    return () => ({ done: true, text: 'Meta de hoje já cumprida' });
  }
  const isRestDay = !target;
  const needed = isRestDay ? extra : target;
  const doneText = isRestDay
    ? 'Você ganhou um congelamento'
    : `Meta de hoje cumprida: ${daysInARow(streak.current + 1)}`;

  return (elapsed) => {
    const missing = needed - ms - elapsed;
    if (missing <= 0) return { done: true, text: doneText };
    const text = isRestDay
      ? `Dia extra: faltam ${remaining(missing)} para ganhar um congelamento`
      : `Faltam ${remaining(missing)} para a meta de hoje`;
    return { done: false, text };
  };
}

/** O que a sessão recém-salva rendeu para a sequência; vazio se nada mudou. */
export function rewardMessage(sessionsBefore, sessionsAfter) {
  const before = compute(sessionsBefore, data.goals);
  const after = compute(sessionsAfter, data.goals);
  if (!after) return '';
  if (after.current > before.current) return `Meta cumprida! ${daysInARow(after.current)}.`;
  if (after.credits > before.credits) return 'Dia extra! Você ganhou um congelamento.';
  return '';
}
