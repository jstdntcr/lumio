import { randomUUID } from '@/lib/uuid';

// This is an identifier, never an access/refresh token. sessionStorage survives this tab's reloads.
const key = 'lumio_tab_id';
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;

function saved() {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

const callback =
  location.pathname === '/auth/callback'
    ? new URLSearchParams(location.hash.slice(1)).get('tab')
    : null;
let id = callback && uuid.test(callback) ? callback : saved();

if (!id || !uuid.test(id)) id = randomUUID();
// The non-secret identifier bridges localhost/127.0.0.1 OAuth redirects. Remove it before routing.
if (callback && uuid.test(callback))
  history.replaceState(history.state, '', location.pathname + location.search);

function remember() {
  try {
    sessionStorage.setItem(key, id!);
  } catch {
    /* Memory-only identity if tab storage is blocked. */
  }
}

remember();

let ready: Promise<string> | undefined;
let release: (() => void) | undefined;
let channel: BroadcastChannel | undefined;

function fresh() {
  id = randomUUID();
  remember();
}

async function claimLock(): Promise<string> {
  return new Promise((resolve, reject) => {
    void navigator.locks
      .request(`lumio-auth-tab:${id}`, { ifAvailable: true }, async (lock) => {
        if (!lock) {
          fresh();
          resolve(await claimLock());

          return;
        }

        const held = new Promise<void>((done) => {
          release = done;
        });

        resolve(id!);
        await held;
      })
      .catch(reject);
  });
}

function claimChannel(): Promise<string> {
  if (typeof BroadcastChannel === 'undefined') return Promise.resolve(id!);

  const nonce = randomUUID();
  let established = false;

  channel = new BroadcastChannel('lumio-auth-tabs');

  const announce = (type: 'probe' | 'owner') => channel?.postMessage({ type, id, nonce });

  channel.onmessage = (event) => {
    const message = event.data;

    if (
      !message ||
      message.id !== id ||
      message.nonce === nonce ||
      typeof message.nonce !== 'string'
    )
      return;

    if (message.type === 'probe') {
      if (established || nonce < message.nonce) announce('owner');
      else {
        fresh();
        announce('probe');
      }
    } else if (message.type === 'owner' && !established) {
      fresh();
      announce('probe');
    }
  };
  announce('probe');

  return new Promise((resolve) =>
    setTimeout(() => {
      established = true;
      announce('owner');
      resolve(id!);
    }, 120)
  );
}

export function ensureTabIdentity() {
  if (!ready) ready = navigator.locks ? claimLock().catch(() => claimChannel()) : claimChannel();

  return ready;
}

function suspend() {
  release?.();
  release = undefined;
  channel?.close();
  channel = undefined;
  ready = undefined;
}

window.addEventListener('pagehide', suspend);

function resume(event: PageTransitionEvent) {
  if (event.persisted) void ensureTabIdentity();
}

window.addEventListener('pageshow', resume);

if (import.meta.hot)
  import.meta.hot.dispose(() => {
    suspend();
    window.removeEventListener('pagehide', suspend);
    window.removeEventListener('pageshow', resume);
  });
