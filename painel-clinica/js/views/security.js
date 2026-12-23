import { api } from '../api.js';
import { renderAuth } from './auth.js';

export function renderSecurity() {
  return `<div class="grid-two">
    <section class="card"><h2>Alterar senha</h2>
      <form id="change-password-form">
        <label>Senha atual<input name="current_password" type="password" required maxlength="256" autocomplete="current-password"></label>
        <label>Nova senha<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="new-password"></label>
        <label>Confirmar nova senha<input name="confirmation" type="password" required minlength="10" maxlength="256" autocomplete="new-password"></label>
        <div class="error" hidden></div><button class="btn btn-primary">Alterar senha</button>
      </form>
    </section>
    <section class="card"><h2>Código de recuperação</h2>
      <p>Gere um código e guarde-o em local seguro. Ele pode ser usado uma vez. Gerar outro invalida o anterior.</p>
      <form id="recovery-code-form">
        <label>Senha atual<input name="password" type="password" required maxlength="256" autocomplete="current-password"></label>
        <div class="error" hidden></div><button class="btn btn-primary">Gerar código</button>
      </form>
      <div id="recovery-result" hidden><p>Guarde este código agora. Ele será exibido apenas nesta tela.</p><input readonly aria-label="Código de recuperação"></div>
    </section>
  </div>`;
}

export async function submitSecurity(form) {
  const payload = Object.fromEntries(new FormData(form));
  const error = form.querySelector('.error');
  const button = form.querySelector('button');
  if (button.disabled) return;
  error.hidden = true;
  button.disabled = true;
  try {
    if (form.id !== 'recovery-code-form' && payload.password !== payload.confirmation)
      throw new Error('As senhas não coincidem.');
    if (form.id === 'recovery-code-form') {
      const result = await api('password/recovery-code', payload);
      const output = document.querySelector('#recovery-result');
      output.querySelector('input').value = result.code;
      output.hidden = false;
      output.querySelector('input').select();
      form.reset();
    } else {
      await api(form.id === 'recover-form' ? 'password/recover' : 'password/change', payload);
      renderAuth(false);
      const message = document.createElement('p');
      message.textContent = 'Senha alterada. Entre com a nova senha.';
      document.querySelector('.auth').append(message);
    }
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
  } finally {
    button.disabled = false;
  }
}
