import { auth, isConfigured } from '../store.js';
import { toast } from '../ui.js';

const WRONG_CREDENTIALS = 'E-mail ou senha incorretos.';
const ERRORS = {
  'auth/invalid-credential': WRONG_CREDENTIALS,
  'auth/wrong-password': WRONG_CREDENTIALS,
  'auth/user-not-found': WRONG_CREDENTIALS,
  'auth/invalid-email': 'Digite um e-mail válido.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/weak-password': 'Use uma senha com pelo menos 6 caracteres.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão com a internet.',
  'auth/unauthorized-domain':
    'O login com Google não está liberado neste endereço. Entre com e-mail e senha.',
  'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere pop-ups para este site.',
};
const CANCELLED = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

const notConfigured = `
  <div class="login">
    <h1>Compasso</h1>
    <p class="muted intro">
      O Firebase ainda não foi configurado. Preencha <b>js/firebase-config.js</b> seguindo o README,
      ou experimente com dados fictícios.
    </p>
    <a class="btn primary" href="?demo">Ver demonstração</a>
  </div>`;

const loginForm = `
  <div class="login">
    <h1>Compasso</h1>
    <p class="muted">Seus estudos, no ritmo certo.</p>
    <form>
      <label>E-mail<input type="email" name="email" autocomplete="email" required></label>
      <label>Senha<input type="password" name="pass" minlength="6" required></label>
      <p class="error" role="alert"></p>
      <button class="btn primary" id="go"></button>
      <button class="btn" type="button" id="google">Continuar com Google</button>
    </form>
    <button class="link" id="swap"></button><br>
    <button class="link quiet small" id="reset">Esqueci minha senha</button>
  </div>`;

export default function login(root) {
  if (!isConfigured) {
    root.innerHTML = notConfigured;
    return;
  }
  root.innerHTML = loginForm;
  const $ = (selector) => root.querySelector(selector);
  const form = $('form');
  let creating = false;

  function paint() {
    $('#go').textContent = creating ? 'Criar conta' : 'Entrar';
    $('#swap').textContent = creating ? 'Já tenho conta' : 'Criar uma conta';
    $('#reset').hidden = creating;
    form.pass.autocomplete = creating ? 'new-password' : 'current-password';
    $('.error').textContent = '';
  }

  function setBusy(busy) {
    $('#go').disabled = busy;
    $('#google').disabled = busy;
  }

  async function run(action) {
    $('.error').textContent = '';
    setBusy(true);
    try {
      await action();
    } catch (error) {
      if (!CANCELLED.includes(error.code)) {
        console.error(error);
        $('.error').textContent = ERRORS[error.code] ?? 'Não foi possível entrar. Tente novamente.';
      }
    }
    setBusy(false);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = form.email.value.trim();
    const password = form.pass.value;
    run(() => (creating ? auth.signUp(email, password) : auth.signIn(email, password)));
  });
  $('#google').addEventListener('click', () => run(auth.signInWithGoogle));
  $('#swap').addEventListener('click', () => {
    creating = !creating;
    paint();
  });
  $('#reset').addEventListener('click', () => {
    if (!form.email.reportValidity()) return;
    run(async () => {
      await auth.resetPassword(form.email.value.trim());
      toast('Se houver uma conta com este e-mail, o link foi enviado.');
    });
  });

  paint();
  form.email.focus();
}
