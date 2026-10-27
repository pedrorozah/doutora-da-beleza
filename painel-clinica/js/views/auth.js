export function renderAuth(setup) {
  const app = document.querySelector('#app');
  if (!app) return;
  app.innerHTML = `
    <main class="auth card">
      <div class="auth-brand">
        <img src="/logo.png" alt="Doutora da Beleza" class="brand-logo-large" onerror="this.style.display='none'">
      </div>
      <h1>${setup ? 'Seu painel começa aqui' : 'Bem-vinda de volta'}</h1>
      <p class="muted">${setup ? 'Crie seu acesso para organizar a rotina da clínica.' : 'Entre para acompanhar os próximos atendimentos.'}</p>
      <form id="auth-form" data-setup="${setup}">
        ${setup ? '<label>Seu nome<input name="name" required maxlength="100" autocomplete="name" placeholder="Ex: Dra. Mariana"></label>' : ''}
        <label>Senha<input name="password" type="password" required minlength="10" maxlength="256" autocomplete="${setup ? 'new-password' : 'current-password'}"></label>
        ${setup ? '<p class="help">Use pelo menos 10 caracteres. Guarde esta senha em um local seguro.</p>' : ''}
        <div class="error" hidden></div>
        <button class="btn btn-primary btn-block">${setup ? 'Criar meu acesso' : 'Entrar'}</button>
      </form>
    </main>`;
}
