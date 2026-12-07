import { sanitizeCsvText } from './csv.js';

describe('sanitizeCsvText', () => {
  it('prefixes formula triggers', () => {
    expect(sanitizeCsvText('=HYPERLINK("http://evil")')).toBe(
      `'=HYPERLINK("http://evil")`,
    );
    expect(sanitizeCsvText('+1')).toBe("'+1");
    expect(sanitizeCsvText('@SUM(A1)')).toBe("'@SUM(A1)");
  });

  it('leaves normal text and empties alone', () => {
    expect(sanitizeCsvText('Whole Foods')).toBe('Whole Foods');
    expect(sanitizeCsvText(null)).toBe('');
  });
});
