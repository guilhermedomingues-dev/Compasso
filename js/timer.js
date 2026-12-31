// Lógica da sessão de estudos, sem DOM. O tempo vem sempre de timestamps
// (parâmetro `now`), então segue correto com a aba em segundo plano.
import { MINUTE } from './dates.js';

/** Intervalo sem sinal da página a partir do qual perguntamos se houve suspensão. */
export const GAP_MS = 5 * MINUTE;
/** Recarregar a página em menos tempo que isso não interrompe o cronômetro. */
const RELOAD_MS = 5000;

export class Timer {
  constructor(state) {
    this.state = state;
  }

  /** `final`: as questões são informadas só no encerramento; aqui corre apenas o tempo por matéria. */
  static start(subjects, { final = false, now = Date.now() } = {}) {
    return new Timer({
      startedAt: now,
      final,
      subjects,
      active: subjects[0],
      runningSince: now,
      accumulated: 0,
      seenAt: now,
      mark: 0, // tempo ativo em que a questão (ou, no modo final, a matéria) atual começou
      past: {}, // modo final: tempo já fechado de cada matéria
      questions: [], // { s: matéria, ms: duração, at: tempo ativo ao concluir }
    });
  }

  /** Reabre uma sessão salva. Se a página ficou fechada, pausa no último sinal. */
  static restore(state, now = Date.now()) {
    const timer = new Timer(state);
    if (timer.running && now - state.seenAt > RELOAD_MS) timer.pause(state.seenAt);
    return timer;
  }

  get running() {
    return this.state.runningSince != null;
  }

  get questions() {
    return this.state.questions;
  }

  /** Tempo ativo da sessão, sem as pausas. */
  elapsed(now = Date.now()) {
    const { accumulated, runningSince } = this.state;
    return accumulated + (this.running ? Math.max(0, now - runningSince) : 0);
  }

  /** Tempo da questão (ou, no modo final, da matéria) em andamento. */
  current(now = Date.now()) {
    return this.elapsed(now) - this.state.mark;
  }

  average() {
    if (!this.questions.length) return null;
    return this.questions.reduce((sum, q) => sum + q.ms, 0) / this.questions.length;
  }

  count(subject) {
    return this.questions.filter((q) => q.s === subject).length;
  }

  pause(now = Date.now()) {
    if (!this.running) return;
    this.state.accumulated = this.elapsed(now);
    this.state.runningSince = null;
  }

  resume(now = Date.now()) {
    if (this.running) return;
    this.state.runningSince = now;
    this.state.seenAt = now;
  }

  complete(now = Date.now()) {
    if (!this.running || this.state.final) return false;
    const at = this.elapsed(now);
    this.questions.push({ s: this.state.active, ms: at - this.state.mark, at });
    this.state.mark = at;
    return true;
  }

  /** Desfaz a última: o tempo dela volta para a questão em andamento. */
  undo() {
    const question = this.questions.pop();
    if (!question) return false;
    this.state.mark = question.at - question.ms;
    this.state.active = question.s;
    return true;
  }

  switchTo(subject, now = Date.now()) {
    if (!this.state.subjects.includes(subject)) return false;
    if (this.state.final) {
      this.state.past = this.spent(now);
      this.state.mark = this.elapsed(now);
    }
    this.state.active = subject;
    return true;
  }

  /** Modo final: tempo ativo em cada matéria escolhida. */
  spent(now = Date.now()) {
    const { subjects, past, active } = this.state;
    return Object.fromEntries(
      subjects.map((id) => [id, (past[id] ?? 0) + (id === active ? this.current(now) : 0)]),
    );
  }

  /** Registra que a página está viva; devolve o tamanho da lacuna suspeita, ou 0. */
  tick(now = Date.now()) {
    const gap = this.running ? now - this.state.seenAt : 0;
    this.state.seenAt = now;
    return gap > GAP_MS ? gap : 0;
  }

  /** Remove do tempo ativo um intervalo ocorrido na questão ou matéria em andamento. */
  discount(ms, now = Date.now()) {
    this.state.accumulated -= Math.min(ms, this.current(now));
  }
}
