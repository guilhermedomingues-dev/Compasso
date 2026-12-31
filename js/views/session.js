import { go } from '../router.js';
import { activeSession, subjectOf } from '../store.js';
import { Timer } from '../timer.js';
import { goalProgress } from './streak.js';
import { clock, esc, hours, perQuestion } from '../format.js';
import { confirmBox, dot } from '../ui.js';

const REFRESH_MS = 250;
const AUTOSAVE_MS = 2000;

const chip = (subject, shortcut) => `
  <button class="chip" data-subject="${esc(subject.id)}">
    ${dot(subject)}${esc(subject.name)} <span class="num" data-n></span>${shortcut ? `<kbd>${shortcut}</kbd>` : ''}
  </button>`;

const liveControls = `
  <div class="live">
    <div><b id="cur"></b><span class="muted small">questão atual</span></div>
    <div><b id="count"></b><span class="muted small">questões feitas</span></div>
    <div><b id="avg"></b><span class="muted small">média por questão</span></div>
  </div>
  <button class="btn primary done" id="done">Concluí a questão<kbd>Espaço</kbd></button>`;

const finalHint = (hasMany) => `
  <p class="muted hint">
    Ao encerrar, você informa quantas questões fez e quantas errou.
    ${hasMany ? '<br>Ao mudar de matéria, troque aqui também para separar o tempo.' : ''}
  </p>`;

export default function session(root) {
  const saved = activeSession.load();
  if (!saved) {
    go('');
    return;
  }
  const timer = Timer.restore(saved);
  timer.state.finishing = false;
  const { final } = timer.state;
  const subjects = timer.state.subjects.map(subjectOf);
  const hasMany = subjects.length > 1;
  const goalStatus = goalProgress(timer.state.startedAt);
  const isNew = !timer.questions.length && timer.elapsed() < 1000;
  let asking = false; // há uma janela aberta perguntando sobre a suspensão

  root.className = 'session';
  root.innerHTML = `
    ${isNew ? '<div class="opening"></div>' : ''}
    <div class="chips">
      ${subjects.map((s, i) => chip(s, hasMany && i < 9 ? i + 1 : '')).join('')}
    </div>
    <div class="clock" id="clock" role="timer"></div>
    <p class="muted" id="status"></p>
    <p class="goal" id="goal" hidden></p>
    ${final ? finalHint(hasMany) : liveControls}
    <div class="row">
      <button class="btn" id="pause"></button>
      ${final ? '' : '<button class="btn" id="undo">Desfazer<kbd>Backspace</kbd></button>'}
      <button class="btn" id="end">Encerrar sessão</button>
    </div>`;
  const $ = (selector) => root.querySelector(selector);
  const chips = root.querySelectorAll('.chip');
  const save = () => activeSession.save(timer.state);

  function paintGoal(elapsed) {
    const goal = goalStatus(elapsed);
    $('#goal').hidden = !goal;
    if (!goal) return;
    $('#goal').textContent = goal.text;
    $('#goal').classList.toggle('ok', goal.done);
  }

  function paintLive(now) {
    $('#cur').textContent = clock(timer.current(now));
    $('#count').textContent = timer.questions.length;
    $('#avg').textContent = perQuestion(timer.average());
    $('#done').disabled = !timer.running;
    $('#undo').disabled = !timer.questions.length;
  }

  /** Ao lado de cada matéria: questões feitas ou, no modo final, o tempo de estudo. */
  function paintChips(now) {
    const spent = timer.spent(now);
    for (const el of chips) {
      const id = el.dataset.subject;
      el.setAttribute('aria-pressed', id === timer.state.active);
      const detail = final ? hasMany && clock(spent[id]) : timer.count(id);
      el.querySelector('[data-n]').textContent = detail || '';
    }
  }

  function paint() {
    const now = Date.now();
    const elapsed = timer.elapsed(now);
    $('#clock').textContent = clock(elapsed);
    $('#pause').innerHTML = `${timer.running ? 'Pausar' : 'Continuar'}<kbd>P</kbd>`;
    $('#status').textContent = timer.running ? '' : 'Pausado';
    root.classList.toggle('paused', !timer.running);
    document.title = `${clock(elapsed)} · Compasso`;
    paintGoal(elapsed);
    paintChips(now);
    if (!final) paintLive(now);
  }

  /**
   * Devolve false se a página ficou parada (notebook suspenso ou aba congelada).
   * Só quem estudava sabe se esse tempo vale, então pergunta.
   */
  async function checkAwake() {
    if (asking) return false;
    const gap = timer.tick();
    if (!gap) return true;

    asking = true;
    const askedAt = Date.now();
    const shouldDiscount = await confirmBox({
      title: 'Você continuou estudando?',
      text: `A página ficou ${hours(gap)} sem atividade, talvez com o notebook suspenso. Esse tempo deve contar?`,
      ok: 'Descontar',
      cancel: 'Contar',
    });
    asking = false;
    timer.tick();
    if (shouldDiscount) timer.discount(gap + Date.now() - askedAt);
    save();
    paint();
    return false;
  }

  async function run(action) {
    if (!(await checkAwake())) return;
    action();
    save();
    paint();
  }

  const completeQuestion = () => run(() => timer.complete());
  const togglePause = () => run(() => (timer.running ? timer.pause() : timer.resume()));
  const switchTo = (id) => run(() => timer.switchTo(id));
  const undo = () =>
    run(() => {
      timer.undo();
      // Marcas de erro feitas antes de voltar à sessão não podem valer para outra questão.
      timer.state.wrong = timer.state.wrong?.filter((i) => i < timer.questions.length);
    });
  const end = () =>
    run(() => {
      timer.state.finishing = true;
      go('encerrar');
    });

  function shortcutFor({ code, key }) {
    // No modo final o espaço não faz nada, mas também não pode acionar o botão em foco.
    if (code === 'Space') return final ? () => {} : completeQuestion;
    if (key.toLowerCase() === 'p') return togglePause;
    if (key === 'Backspace' && !final) return undo;
    const subject = hasMany && subjects[key - 1];
    return subject ? () => switchTo(subject.id) : null;
  }

  function onKey(e) {
    if (asking || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = shortcutFor(e);
    if (!action) return;
    e.preventDefault(); // evita que o espaço também acione o botão em foco
    if (e.type === 'keydown' && !e.repeat) action();
  }

  $('#done')?.addEventListener('click', completeQuestion);
  $('#undo')?.addEventListener('click', undo);
  $('#pause').addEventListener('click', togglePause);
  $('#end').addEventListener('click', end);
  for (const el of chips) el.addEventListener('click', () => switchTo(el.dataset.subject));
  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKey);
  window.addEventListener('pagehide', save);
  const autosave = setInterval(save, AUTOSAVE_MS);
  const refresh = setInterval(async () => {
    if (await checkAwake()) paint();
  }, REFRESH_MS);

  save();
  paint();

  return () => {
    clearInterval(refresh);
    clearInterval(autosave);
    document.removeEventListener('keydown', onKey);
    document.removeEventListener('keyup', onKey);
    window.removeEventListener('pagehide', save);
    timer.pause();
    save();
    document.title = 'Compasso';
  };
}
