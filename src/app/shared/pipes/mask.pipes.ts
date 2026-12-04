import { Pipe, PipeTransform } from '@angular/core';

/** "ASHA TEST" -> "A*** T***": each word keeps its first letter. */
export function maskName(name: string | null | undefined): string {
  return (name ?? '')
    .split(/(\s+)/)
    .map((part) => (/^\s*$/.test(part) ? part : part[0] + '*'.repeat(part.length - 1)))
    .join('');
}

/** "8707070070" -> "******0070": only the last four characters stay visible. */
export function maskPhone(phone: string | null | undefined): string {
  const p = (phone ?? '').trim();
  return p.length <= 4 ? '*'.repeat(p.length) : '*'.repeat(p.length - 4) + p.slice(-4);
}

/** Names of beneficiaries are masked on screen (the list and the beneficiary page). */
@Pipe({ name: 'maskName' })
export class MaskNamePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return maskName(value);
  }
}

/** Contact numbers of beneficiaries are masked on screen. */
@Pipe({ name: 'maskPhone' })
export class MaskPhonePipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    return maskPhone(value);
  }
}
