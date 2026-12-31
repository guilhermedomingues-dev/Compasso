// Encerramento da sessão (#/encerrar) e correção de uma já salva (#/corrigir/ID).
import { go } from '../router.js';
import { data, activeSession } from '../store.js';
import { Timer } from '../timer.js';
import finishQuestions from './finish-questions.js';
import finishCounts from './finish-counts.js';

export default function finish(root, id) {
  if (id) {
    const saved = data.sessions.find((s) => s.id === id);
    if (!saved) go('estatisticas');
    else if (saved.spent) finishCounts(root, { saved });
    else finishQuestions(root, { saved });
    return;
  }

  const state = activeSession.load();
  if (!state) {
    go('');
    return;
  }
  const timer = Timer.restore(state);
  timer.pause();
  if (state.final) finishCounts(root, { timer });
  else finishQuestions(root, { timer });
}
