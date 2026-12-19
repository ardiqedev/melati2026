function hasApiUrl() {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(appConfig.apiUrl.trim());
}

async function requestApi(action, data) {
  if (!hasApiUrl()) throw new Error('Invalid API URL');

  const response = await fetch(appConfig.apiUrl.trim(), {
    method: 'POST',
    credentials: 'omit',
    cache: 'no-store',
    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
    body: JSON.stringify({ action, data }),
    signal: AbortSignal.timeout((action.startsWith('drh.') || ['auth.login','attendance.scan','admin.members.table','admin.members.individualPdf'].includes(action)) ? 45000 : 15000),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  const result = await response.json();
  if (result?.error === 'SESSION_INVALID' && data?.token && action !== 'auth.logout') {
    expireBrowserSession(data.token);
  }
  return result;
}
