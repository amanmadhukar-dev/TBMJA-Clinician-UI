import { encryptPassword } from './password-crypto';
import { decryptPassword } from './password-crypto.testing';

describe('password-crypto', () => {
  it('has the layout the AMRIT backend expects: 64 hex salt + 32 hex iv + base64 ciphertext', () => {
    const out = encryptPassword('Sample#Pass1');
    expect(out).toMatch(/^[0-9a-f]{64}[0-9a-f]{32}[A-Za-z0-9+/=]+$/);
  });

  it('round-trips', () => {
    expect(decryptPassword(encryptPassword('Sample#Pass1'))).toBe('Sample#Pass1');
  });

  it('never sends the same ciphertext twice (random salt + iv)', () => {
    expect(encryptPassword('same')).not.toBe(encryptPassword('same'));
  });

  it('does not contain the plain password', () => {
    expect(encryptPassword('Sample#Pass1')).not.toContain('Sample#Pass1');
  });
});
