// Rodapé comum às telas de encerramento: resultado, descartar, voltar e salvar.
// `saved` é a sessão já salva em correção; `timer`, a que está sendo encerrada. Só um deles existe.
import { go } from '../router.js';
import { data, activeSession, saveSession } from '../store.js';
import { MINUTE } from '../dates.js';
import { sessionTotal } from '../stats.js';
import { rewardMessage } from './streak.js';
import { hours, pct, perQuestion } from '../format.js';
import { confirmBox, metricItems, score, toast } from '../ui.js';

export const finishTitle = (saved) => (saved ? 'Corrigir sessão' : 'Como você foi?');

export const finishFooter = (saved) => `
  <div class="card summary">
    <div>
      <span class="muted small">Acerto na sessão</span>
      <div class="figure" id="rate"></div>
    </div>
    <div class="actions">
      ${saved ? '' : '<button class="link quiet" id="drop">Descartar</button>'}
      <button class="btn" id="back">${saved ? 'Cancelar' : 'Voltar à sessão'}</button>
      <button class="btn primary" id="save">Salvar</button>
    </div>
  </div>`;

/** Mostra o acerto e só libera o botão Salvar com um resultado válido. */
export function paintResult(root, totals) {
  const total = totals && sessionTotal({ totals });
  const valid = Boolean(total?.n);
  root.querySelector('#rate').innerHTML = valid ? score(total) : '–';
  root.querySelector('#save').disabled = !valid;
}

/** `getResult` devolve o que foi informado na tela: { questions, totals, spent? } */
export function bindFinishFooter(root, { saved, timer, discardText, getResult }) {
  root.querySelector('#back').addEventListener('click', () => {
    go(saved ? 'estatisticas' : 'sessao');
  });

  root.querySelector('#drop')?.addEventListener('click', async () => {
    const confirmed = await confirmBox({
      title: 'Descartar esta sessão?',
      text: discardText,
      ok: 'Descartar',
      danger: true,
    });
    if (!confirmed) return;
    activeSession.clear();
    go('');
  });

  root.querySelector('#save').addEventListener('click', () => {
    if (saved) {
      saveSession({ ...saved, ...getResult() });
      toast('Sessão corrigida.');
      go('estatisticas');
      return;
    }
    const session = {
      id: crypto.randomUUID(),
      startedAt: timer.state.startedAt,
      endedAt: timer.state.seenAt,
      activeMs: timer.elapsed(),
      ...getResult(),
    };
    const previousSessions = data.sessions;
    saveSession(session);
    activeSession.clear();
    celebrate(session, rewardMessage(previousSessions, data.sessions));
    go('');
  });
}

function celebrate(session, message) {
  const total = sessionTotal(session);
  const time = session.activeMs;
  const metrics = [
    { label: 'Tempo', value: time, format: time < MINUTE ? perQuestion : hours },
    { label: 'Acertos', value: total.correct, format: (correct) => `${correct}/${total.n}` },
    { label: 'Aproveitamento', value: total.rate, format: pct },
  ];
  const dialog = document.createElement('dialog');
  dialog.className = 'finale';
  dialog.setAttribute('aria-labelledby', 'finale-title');
  dialog.innerHTML = `
    <form method="dialog" class="panel">
      <h2 id="finale-title">Sessão concluída</h2>
      <dl class="strip">${metricItems(metrics)}</dl>
      <p class="msg">${message}</p>
      <button class="btn primary big">Continuar</button>
    </form>`;
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}
