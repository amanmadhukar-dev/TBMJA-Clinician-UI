import { maskName, maskPhone } from './mask.pipes';

describe('maskName', () => {
  it('keeps the first letter of every word', () => {
    expect(maskName('ASHA TEST')).toBe('A*** T***');
    expect(maskName('Ram  Narayan Singh')).toBe('R**  N****** S****');
  });

  it('handles one-letter words and empty values', () => {
    expect(maskName('A B')).toBe('A B');
    expect(maskName('')).toBe('');
    expect(maskName(null)).toBe('');
    expect(maskName(undefined)).toBe('');
  });
});

describe('maskPhone', () => {
  it('shows only the last four digits', () => {
    expect(maskPhone('8707070070')).toBe('******0070');
  });

  it('masks everything when there are four characters or fewer', () => {
    expect(maskPhone('1234')).toBe('****');
    expect(maskPhone('12')).toBe('**');
    expect(maskPhone(null)).toBe('');
  });
});
