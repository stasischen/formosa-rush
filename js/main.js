// Keep this entry usable by cached pages without a dictionary or HTML fallback.
// mg-recovery begin
function mgLoadFailed() {
  if (window.mgLoadBlocked) return;
  window.mgLoadBlocked = true;
  const box = document.createElement('dialog');
  box.id = 'mgLoadError';
  box.textContent = "遊戲尚未載入完成，請連上網路後重新整理。";
  box.oncancel = e => e.preventDefault();
  (document.body || document.documentElement).append(box);
  box.showModal();
  window.addEventListener('online', () => location.reload(), {once:true});
}
// mg-recovery end
async function start() {
  if (window.mgLoadBlocked) return;
  try {
    // A cached old page may have the shared base but never have fetched
    // this game's dictionary or app. Don't start a partial offline boot.
    if (!navigator.onLine && navigator.serviceWorker?.controller && !window.MGI18N?.has('formosa-rush')) {
      for (const path of ['../lang/zh-Hant.js', './app.js']) {
        if (!await caches.match(new URL(path, import.meta.url))) return mgLoadFailed();
      }
    }
    await import('./locale.js');
  } catch {
    return mgLoadFailed();
  }
  if (!window.MGI18N?.has('formosa-rush')) return mgLoadFailed();

  try {
    await import('./app.js');
  } catch (error) {
    mgLoadFailed();
    console.warn(error);
  }
}
await start();
