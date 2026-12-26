import type { Account, Role } from '../types/band';
import { supabase } from './supabaseClient';

// The only file (with bandService.ts) that talks to Supabase. Identity is: an auth user (anonymous
// until the member attaches Google) + a `member_accounts` row saying which band/member/role it is.

export interface AccountRow {
  userId: string;
  memberId?: string;
  role: Role;
  hasLogin: boolean;
  createdAt: string;
}

export interface PendingInvite {
  id: string;
  memberId?: string;
  role: Role;
  expiresAt: string;
}

function fail(action: string, error: { message: string }): never {
  throw new Error(`Failed to ${action}: ${error.message}`);
}

/** The app's own address, without any in-app path. */
export function appUrl(): string {
  return `${window.location.origin}${import.meta.env.BASE_URL}`;
}

/** Reads and removes `#/invite/<token>` from the address bar. */
export function takeInviteToken(): string | null {
  const match = window.location.hash.match(/^#\/invite\/([A-Za-z0-9_-]+)/);
  if (!match) {
    return null;
  }
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  return match[1];
}

/** Reads and removes an OAuth error (e.g. Google account already linked to someone else). */
export function takeOAuthError(): string | null {
  const params = new URLSearchParams(window.location.search);
  const message = params.get('error_description') ?? params.get('error');
  if (!message) {
    return null;
  }
  ['error', 'error_code', 'error_description'].forEach((key) => params.delete(key));
  const rest = params.toString();
  window.history.replaceState(null, '', window.location.pathname + (rest ? `?${rest}` : ''));
  return message;
}

// An invite opened in a browser with no session is parked here (it survives the Google OAuth redirect) so
// the user can first sign in to their existing account; claiming it as a brand-new anonymous user would
// create a second identity that only sees this one band.
const PENDING_INVITE_KEY = 'jam-planner:pending-invite';

export function savePendingInvite(token: string): void {
  try {
    sessionStorage.setItem(PENDING_INVITE_KEY, token);
  } catch {
    // Blocked storage: the link just has to be reopened after signing in.
  }
}

export function getPendingInvite(): string | null {
  try {
    return sessionStorage.getItem(PENDING_INVITE_KEY);
  } catch {
    return null;
  }
}

export function clearPendingInvite(): void {
  try {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
  } catch {
    // Nothing to clear.
  }
}

export function buildInviteUrl(token: string): string {
  return `${appUrl()}#/invite/${token}`;
}

export async function hasSession(): Promise<boolean> {
  const { data, error } = await supabase.auth.getSession();
  if (error) fail('read session', error);
  return data.session !== null;
}

/** Only called when claiming an invite, so random visitors don't create anonymous users. */
export async function claimInvite(token: string): Promise<void> {
  if (!(await hasSession())) {
    const { error } = await supabase.auth.signInAnonymously();
    if (error) fail('start session', error);
  }
  const { error } = await supabase.rpc('claim_invite', { p_token: token });
  if (error) fail('claim invite', error);
}

/** One account per band the user belongs to (a player in two bands has two). */
export async function getMyAccounts(): Promise<Account[]> {
  const { data, error } = await supabase.from('member_accounts').select('band_id, member_id, role, bands(name)');
  if (error) fail('load account', error);
  return (data ?? [])
    .map((row) => {
      const band = row.bands as { name: string } | { name: string }[] | null;
      const bandName = (Array.isArray(band) ? band[0]?.name : band?.name) ?? row.band_id;
      return { bandId: row.band_id, bandName, role: row.role as Role, memberId: row.member_id ?? undefined };
    })
    .sort((a, b) => a.bandName.localeCompare(b.bandName, 'he'));
}

export interface LoginMethods {
  google: boolean;
  password: boolean;
}

/** Which ways this user can sign in again later. Neither = still a bare anonymous (invite-link) session. */
export async function getLoginMethods(): Promise<LoginMethods> {
  const { data } = await supabase.auth.getUser();
  const identities = data.user?.identities ?? [];
  return {
    google: identities.some((i) => i.provider === 'google'),
    password: identities.some((i) => i.provider === 'email'),
  };
}

// Supabase password auth is email-based. A plain username is stored as a synthetic address that never
// receives mail; anything containing "@" is used as the email as-is.
export const MIN_PASSWORD_LENGTH = 6;

function usernameToEmail(username: string): string {
  const name = username.trim().toLowerCase();
  return name.includes('@') ? name : `${name}@users.jam-planner.app`;
}

/** Returns a Hebrew error message, or null when valid. */
export function validateCredentials(username: string, password: string): string | null {
  if (!username.trim() || /\s/.test(username.trim())) {
    return 'שם משתמש לא יכול להיות ריק או להכיל רווחים.';
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `הסיסמה חייבת להכיל לפחות ${MIN_PASSWORD_LENGTH} תווים.`;
  }
  return null;
}

export async function signInWithPassword(username: string, password: string): Promise<void> {
  const { error } = await supabase.auth.signInWithPassword({
    email: usernameToEmail(username),
    password,
  });
  if (error) {
    throw new Error(
      error.message.toLowerCase().includes('invalid login') ? 'שם משתמש או סיסמה שגויים.' : error.message,
    );
  }
}

/**
 * Turns the current (anonymous) user into a username/password login. The `set-credentials` edge
 * function creates a real user and moves this member's access (role, devices) to it, because upgrading
 * an anonymous user in place is unreliable on Supabase; then we sign in as that user.
 */
export async function attachPassword(username: string, password: string): Promise<void> {
  const { data, error } = await supabase.functions.invoke('set-credentials', {
    body: { email: usernameToEmail(username), password },
  });
  let message = (data as { error?: string } | null)?.error;
  if (error && !message) {
    const response = (error as { context?: Response }).context;
    message = await response?.json().then((body: { error?: string }) => body.error).catch(() => undefined);
    message ??= error.message;
  }
  if (message) {
    throw new Error(
      /already|registered|exists/i.test(message) ? 'שם המשתמש תפוס, נסה שם אחר.' : `Failed to set username: ${message}`,
    );
  }
  // The anonymous user was replaced by a real one, so the old session is gone: sign in as the new user.
  await signInWithPassword(username, password);
}

export async function signInWithGoogle(): Promise<void> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: appUrl() },
  });
  if (error) fail('sign in with Google', error);
}

/** Upgrades the current (anonymous) user in place: same user id, so member + role are kept. */
export async function attachGoogle(): Promise<void> {
  const { error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo: appUrl() },
  });
  if (error) fail('attach Google', error);
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut();
  if (error) fail('sign out', error);
}

// --- admin ---

export async function listAccounts(bandId: string): Promise<AccountRow[]> {
  const { data, error } = await supabase.rpc('admin_list_accounts', { p_band_id: bandId });
  if (error) fail('list accounts', error);
  return (data as { user_id: string; member_id: string | null; role: Role; is_anonymous: boolean; created_at: string }[]).map(
    (a) => ({
      userId: a.user_id,
      memberId: a.member_id ?? undefined,
      role: a.role,
      hasLogin: !a.is_anonymous,
      createdAt: a.created_at,
    }),
  );
}

export async function listPendingInvites(bandId: string): Promise<PendingInvite[]> {
  const { data, error } = await supabase
    .from('invites')
    .select('id, member_id, role, expires_at')
    .eq('band_id', bandId)
    .is('claimed_at', null)
    .gt('expires_at', new Date().toISOString())
    .order('created_at');
  if (error) fail('list invites', error);
  return (data ?? []).map((i) => ({
    id: i.id,
    memberId: i.member_id ?? undefined,
    role: i.role as Role,
    expiresAt: i.expires_at,
  }));
}

/** Returns the invite link; the raw token cannot be recovered later. */
export async function createInvite(bandId: string, memberId: string | null, role: Role): Promise<string> {
  const { data, error } = await supabase.rpc('create_invite', {
    p_band_id: bandId,
    p_member_id: memberId,
    p_role: role,
  });
  if (error) fail('create invite', error);
  return buildInviteUrl(data as string);
}

export async function revokeInvite(inviteId: string): Promise<void> {
  const { error } = await supabase.from('invites').delete().eq('id', inviteId);
  if (error) fail('revoke invite', error);
}

export async function setMemberRole(bandId: string, memberId: string, role: Role): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role', {
    p_band_id: bandId,
    p_member_id: memberId,
    p_user_id: null,
    p_role: role,
  });
  if (error) fail('change role', error);
}

export async function setAccountRole(bandId: string, userId: string, role: Role): Promise<void> {
  const { error } = await supabase.rpc('admin_set_role', {
    p_band_id: bandId,
    p_member_id: null,
    p_user_id: userId,
    p_role: role,
  });
  if (error) fail('change role', error);
}

/** Revokes one device/account (userId) or every device of a member (memberId). */
export async function revokeAccess(bandId: string, target: { memberId?: string; userId?: string }): Promise<void> {
  const { error } = await supabase.rpc('admin_revoke', {
    p_band_id: bandId,
    p_member_id: target.memberId ?? null,
    p_user_id: target.userId ?? null,
  });
  if (error) fail('revoke access', error);
}
