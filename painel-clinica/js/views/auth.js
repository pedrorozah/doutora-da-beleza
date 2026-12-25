export function renderAuth(setup, recovery = false) {
  const app = document.querySelector('#app');
  if (!app) return;
  app.innerHTML = `
    <main class="auth card">
      <div class="auth-brand"><img src="/logo.png" alt="Doutoras da Beleza" class="brand-logo-large" onerror="this.style.display='none'"></div>
      <h1>${recovery ? 'Recuperar senha' : setup ? 'Seu painel começa aqui' : 'Bem-vinda de volta'}</h1>
      <p class="muted">${recovery ? 'Informe o código de recuperação salvo nas configurações.' : setup ? 'Crie seu acesso para organizar a rotina do estúdio.' : 'Entre para acompanhar os próximos atendimentos.'}</p>
      <form id="${recovery ? 'recover-form' : 'auth-form'}" data-setup="${setup}">
        ${setup ? '<label>Seu nome<input name="name" required maxlength="100" autocomplete="name"></label>' : ''}
        ${recovery ? '<label>Código de recuperação<input name="code" required maxlength="256" autocomplete="off"></label>' : ''}
        <label>${recovery ? 'Nova senha' : 'Senha'}<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="${setup || recovery ? 'new-password' : 'current-password'}"></label>
        ${recovery ? '<label>Confirmar nova senha<input name="confirmation" type="password" required minlength="10" maxlength="256" autocomplete="new-password"></label>' : ''}
        ${setup ? '<p class="help">Use pelo menos 10 caracteres. Guarde esta senha em um local seguro.</p>' : ''}
        <div class="error" hidden></div>
        <button class="btn btn-primary btn-block">${recovery ? 'Redefinir senha' : setup ? 'Criar meu acesso' : 'Entrar'}</button>
      </form>
      ${!setup ? '<button type="button" class="btn btn-secondary btn-block" id="toggle-recovery">' + (recovery ? 'Voltar ao login' : 'Esqueci minha senha') + '</button>' : ''}
    </main>`;
  app.querySelector('#toggle-recovery')?.addEventListener('click', () => renderAuth(false, !recovery));
}
