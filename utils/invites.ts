export const INVITE_BASE_URL = 'https://mastertouch.app/join/';

export const MAX_INVITE_EMAILS = 50;

export function inviteLink(code: string): string {
  return `${INVITE_BASE_URL}${code.toUpperCase()}`;
}

export function inviteShareMessage(teamName: string, code: string): string {
  return `Join my team "${teamName}" on Master Touch!\n\n${inviteLink(code)}\n\nTeam Code: ${code.toUpperCase()}`;
}

// Accepts a full link (https or mastertouch://), a bare path, or a code typed by hand
export function parseInviteCode(input: string): string | null {
  const trimmed = input.trim();
  const fromPath = trimmed.match(/\/?join\/([A-Za-z0-9]{4,12})(?:[/?#]|$)/);
  if (fromPath) return fromPath[1].toUpperCase();
  return /^[A-Za-z0-9]{4,12}$/.test(trimmed) ? trimmed.toUpperCase() : null;
}

const EMAIL_RE = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/;

// Splits whatever a coach pastes (one per line, commas, "Name <email>" from a
// mail client) into unique, lower-cased emails, plus anything that didn't parse.
export function parseEmails(input: string): { valid: string[]; invalid: string[] } {
  const valid = new Set<string>();
  const invalid: string[] = [];
  for (const raw of input.split(/[\s,;]+/)) {
    const token = raw.replace(/^<|>$/g, '').trim().toLowerCase();
    if (!token) continue;
    if (EMAIL_RE.test(token)) valid.add(token);
    else if (token.includes('@')) invalid.push(raw.trim());
  }
  return { valid: [...valid], invalid };
}
