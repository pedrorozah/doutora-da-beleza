let onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export async function api(path, body) {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: body ? {'Content-Type': 'application/json'} : {},
    body: body ? JSON.stringify(body) : undefined
  });
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 && path !== 'login') {
      const dialog = document.querySelector('#editor');
      if (dialog && dialog.open) dialog.close();
      if (onUnauthorized) await onUnauthorized();
    }
    const err = new Error(result.error || 'Não foi possível continuar.');
    err.data = result;
    throw err;
  }
  return result;
}
