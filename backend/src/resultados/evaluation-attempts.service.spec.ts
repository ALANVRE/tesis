import { sameSubmission } from './evaluation-attempts.service';

describe('sameSubmission', () => {
  const stored = { '12': 'Sí', '30': 'No' };

  it('recognizes identical answers independent of their order', () => {
    expect(sameSubmission(stored, { '30': 'No', '12': 'Sí' })).toBe(true);
  });

  it.each([
    { '12': 'No', '30': 'No' },
    { '12': 'Sí', '31': 'No' },
    { '12': 'Sí' },
    { ...stored, '31': 'No' },
    { ...stored, '30': null },
  ])(
    'rejects a changed, missing, additional or invalid answer',
    (submitted) => {
      expect(sameSubmission(stored, submitted)).toBe(false);
    },
  );
});
