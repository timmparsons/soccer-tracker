import { parseInviteCode } from '@/utils/invites';

// Invite links (mastertouch.app/join/CODE or mastertouch://join/CODE). On a
// cold start the root layout reads the link itself and routes once the session
// is known, so hand the router a neutral path instead of racing it.
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  if (!path.includes('join/')) return path;
  const code = parseInviteCode(path);
  if (!code) return path;
  return initial ? '/' : `/join/${code}`;
}
