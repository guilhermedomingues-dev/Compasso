import { auth, isConfigured } from '../store.js';
import { toast } from '../util.js';

const ERRORS = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'Digite um e-mail válido.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/weak-password': 'Use uma senha com pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/unauthorized-domain': 'O login com Google não está liberado neste endereço. Entre com e-mail e senha.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.',
};
const SILENT = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export default function login(el) {
  if (!isConfigured) {
    el.innerHTML = `<div class="login"><h1>Compasso</h1><p class="muted intro">O Firebase ainda não foi configurado.
      Preencha <b>js/firebase-config.js</b> seguindo o README, ou experimente com dados fictícios.</p>
      <a class="btn primary" href="?demo">Ver demonstração</a></div>`;
    return;
  }
  let creating = false;
  el.innerHTML = `<div class="login">
    <h1>Compasso</h1><p class="muted">Seus estudos, no ritmo certo.</p>
    <form>
      <label>E-mail<input type="email" name="email" autocomplete="email" required></label>
      <label>Senha<input type="password" name="pass" minlength="6" required></label>
      <p class="error" role="alert"></p>
      <button class="btn primary" id="go"></button>
      <button class="btn" type="button" id="google">Continuar com Google</button>
    </form>
    <button class="link" id="swap"></button><br><button class="link quiet small" id="reset">Esqueci minha senha</button>
  </div>`;
  const $ = (s) => el.querySelector(s), form = $('form'), error = $('.error');
  const paint = () => {
    $('#go').textContent = creating ? 'Criar conta' : 'Entrar';
    $('#swap').textContent = creating ? 'Já tenho conta' : 'Criar uma conta';
    $('#reset').hidden = creating;
    form.pass.autocomplete = creating ? 'new-password' : 'current-password';
    error.textContent = '';
  };
  const run = async (fn) => {
    error.textContent = '';
    $('#go').disabled = $('#google').disabled = true;
    try { await fn(); } catch (e) {
      if (!SILENT.includes(e.code)) { console.error(e); error.textContent = ERRORS[e.code] ?? 'Não foi possível entrar. Tente novamente.'; }
    }
    $('#go').disabled = $('#google').disabled = false;
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    const args = [form.email.value.trim(), form.pass.value];
    run(() => (creating ? auth.signUp(...args) : auth.signIn(...args)));
  };
  $('#google').onclick = () => run(auth.google);
  $('#swap').onclick = () => { creating = !creating; paint(); };
  $('#reset').onclick = () => {
    if (!form.email.reportValidity()) return;
    run(async () => { await auth.reset(form.email.value.trim()); toast('Se houver uma conta com este e-mail, o link foi enviado.'); });
  };
  paint();
  form.email.focus();
}
