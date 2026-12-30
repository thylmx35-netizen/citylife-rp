// Supabase Auth + profile storage over REST (no extra dependency). Only the public anon key is used here.
const env = import.meta.env || {};
const URL_BASE = env.VITE_SUPABASE_URL;
const KEY = env.VITE_SUPABASE_ANON_KEY;
const STORE = 'citylife.session';
export const accountsEnabled = Boolean(URL_BASE && KEY);
let session = null;

const remember = (data) => {
  session = data && { token: data.access_token, refresh: data.refresh_token, until: Date.now() + (data.expires_in - 60) * 1000, id: data.user.id };
  try {
    if (session) localStorage.setItem(STORE, session.refresh);
    else localStorage.removeItem(STORE);
  } catch { /* storage blocked: the session lasts until the tab closes */ }
};

async function call(path, { body, token, headers } = {}) {
  const response = await fetch(URL_BASE + path, {
    method: body ? 'POST' : 'GET',
    headers: { apikey: KEY, Authorization: `Bearer ${token || KEY}`, 'Content-Type': 'application/json', ...headers },
    body: body && JSON.stringify(body),
  });
  const text = await response.text();
  const data = text ? JSON.parse(text) : null;
  if (!response.ok) {
    const error = new Error(data?.msg || data?.error_description || data?.message || 'Sunucu isteği başarısız.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export async function signIn(email, password) {
  remember(await call('/auth/v1/token?grant_type=password', { body: { email, password } }));
}

// Returns false when the project requires e-mail confirmation first.
export async function signUp(email, password) {
  const data = await call('/auth/v1/signup', { body: { email, password } });
  if (!data.access_token) return false;
  remember(data);
  return true;
}

async function refresh(token) {
  try {
    remember(await call('/auth/v1/token?grant_type=refresh_token', { body: { refresh_token: token } }));
  } catch (error) {
    if (error.status === 400 || error.status === 401) remember(null);
    throw error;
  }
}

export async function restore() {
  let token = null;
  try { token = localStorage.getItem(STORE); } catch { /* no storage */ }
  if (!accountsEnabled || !token) return false;
  await refresh(token);
  return true;
}

export const signOut = () => remember(null);

async function authed(path, options) {
  if (Date.now() > session.until) await refresh(session.refresh);
  return call(path, { ...options, token: session.token });
}

export async function loadProfile() {
  const rows = await authed(`/rest/v1/profiles?select=name,character,spawn&user_id=eq.${session.id}`);
  return rows[0] || null;
}

// Resolves to false when nobody is signed in.
export async function saveProfile({ name, character, spawn }) {
  if (!session) return false;
  await authed('/rest/v1/profiles?on_conflict=user_id', {
    body: { user_id: session.id, name, character, spawn, updated_at: new Date().toISOString() },
    headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
  });
  return true;
}

export const isSignedIn = () => Boolean(session);
export const economy = (action, extra) => authed('/rest/v1/rpc/economy', { body: { action, ...extra } });

// Server-validated roleplay actions: jobs, vehicle/property purchases and phone messages.
export const citylifeAction = (action, payload = {}) => authed('/rest/v1/rpc/citylife_action', {
  body: { p_action: action, p_payload: payload },
});
