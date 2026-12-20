import { registerSW } from 'virtual:pwa-register';
import { LocalStore } from './meta/Store';
import { App } from './ui/App';
import { updates } from './ui/Updates';

const store = new LocalStore();
// Ask the browser not to clear saves when space runs low.
void navigator.storage?.persist?.().catch(() => false);
new App(document.getElementById('game') as HTMLCanvasElement, store, updates).start();

// Look for a new version each time the game comes back to the screen, not only on a cold start:
// an installed app can sit in the background for days. A new version takes over in the background
// and the page reloads into it at a calm moment (see Updates).
registerSW({
  immediate: true,
  onNeedReload: () => updates.ready(() => location.reload()),
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void reg.update().catch(() => {});
    };
    document.addEventListener('visibilitychange', check);
    setInterval(check, 60 * 60 * 1000);
  },
});
