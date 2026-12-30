import { parseAmount } from './amount';

it.each([
  ['0', 0],
  ['4.50', 4.5],
  ['4,5', 4.5],
  ['-20000', -20000],
  ['−5', -5],
  ['1 234,56', 1234.56],
  ['1\u00a0234.56', 1234.56],
  [' 7 ', 7],
  ['.5', 0.5],
  ['5.', 5],
])('parses %p', (input, expected) => expect(parseAmount(input)).toBe(expected));

// At most two decimals, so a thousands separator is refused instead of read as a fraction.
it.each([
  '',
  ' ',
  '-',
  '.',
  'abc',
  '1,234',
  '1.234',
  '1,234.56',
  '1.2.3',
  '--5',
  '1e5',
  'Infinity',
])('rejects %p', (input) => expect(parseAmount(input)).toBeNull());
