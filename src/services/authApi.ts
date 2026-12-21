import { apiFetch, parseResponse } from './http.ts';

export interface SessionUser {
  id: number;
  username: string;
  displayName: string;
}

/** Returns the signed-in user, or null when there is no valid session. */
export async function fetchCurrentUser(): Promise<SessionUser | null> {
  const res = await apiFetch('/api/auth/me');
  if (res.status === 401) return null;
  return parseResponse<SessionUser>(res);
}

export async function login(username: string, password: string): Promise<SessionUser> {
  const res = await apiFetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  return parseResponse<SessionUser>(res);
}

export async function logout(): Promise<void> {
  await apiFetch('/api/auth/logout', { method: 'POST' });
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<void> {
  const res = await apiFetch('/api/auth/password', {
    method: 'POST',
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  await parseResponse<void>(res);
}
