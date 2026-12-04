import * as CryptoJS from 'crypto-js';
import { LOGIN_PASSPHRASE, deriveKey } from './password-crypto';

/** Inverse of `encryptPassword` - for tests only (in production the backend decrypts). */
export function decryptPassword(payload: string, passPhrase = LOGIN_PASSPHRASE): string {
  const saltHex = payload.slice(0, 64);
  const ivHex = payload.slice(64, 96);
  const cipherB64 = payload.slice(96);
  const params = CryptoJS.lib.CipherParams.create({
    ciphertext: CryptoJS.enc.Base64.parse(cipherB64),
  });
  return CryptoJS.AES.decrypt(params, deriveKey(passPhrase, saltHex), {
    iv: CryptoJS.enc.Hex.parse(ivHex),
  }).toString(CryptoJS.enc.Utf8);
}
