import { inviteLink, parseEmails, parseInviteCode } from '@/utils/invites';

describe('parseInviteCode', () => {
  it('reads the code from a universal link', () => {
    expect(parseInviteCode('https://mastertouch.app/join/ab12cd34')).toBe('AB12CD34');
  });

  it('reads the code from a custom scheme link with a query string', () => {
    expect(parseInviteCode('mastertouch://join/AB12CD34?ref=email')).toBe('AB12CD34');
  });

  it('reads the code from a bare path', () => {
    expect(parseInviteCode('/join/18256E')).toBe('18256E');
  });

  it('accepts a hand-typed code', () => {
    expect(parseInviteCode('  ab12cd34 ')).toBe('AB12CD34');
  });

  it('rejects anything else', () => {
    expect(parseInviteCode('https://mastertouch.app/course/')).toBeNull();
    expect(parseInviteCode('not a code')).toBeNull();
    expect(parseInviteCode('')).toBeNull();
  });
});

describe('inviteLink', () => {
  it('upper-cases the code', () => {
    expect(inviteLink('ab12cd34')).toBe('https://mastertouch.app/join/AB12CD34');
  });
});

describe('parseEmails', () => {
  it('splits on newlines, commas and semicolons and de-dupes case-insensitively', () => {
    const { valid, invalid } = parseEmails('a@x.com, B@x.com\nb@x.com; c@y.org');
    expect(valid).toEqual(['a@x.com', 'b@x.com', 'c@y.org']);
    expect(invalid).toEqual([]);
  });

  it('pulls addresses out of "Name <email>" pastes and ignores the names', () => {
    expect(parseEmails('Sam Jones <sam@x.com>, Pat <pat@y.com>').valid).toEqual([
      'sam@x.com',
      'pat@y.com',
    ]);
  });

  it('reports tokens that look like emails but are not', () => {
    expect(parseEmails('good@x.com bad@nodomain').invalid).toEqual(['bad@nodomain']);
  });
});
