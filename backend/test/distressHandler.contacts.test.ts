import { describe, expect, it } from 'vitest';
import { checkContacts } from '../src/handlers/distress';

describe('POST /api/contacts input checks (no AWS call)', () => {
  it('needs 1 to 10 valid emails', async () => {
    await expect(checkContacts({ emails: [] }, '1.2.3.4')).rejects.toThrow(/1 to 10/);
    await expect(checkContacts({ emails: Array.from({ length: 11 }, (_, i) => `a${i}@x.in`) }, '1.2.3.4')).rejects.toThrow(/1 to 10/);
    await expect(checkContacts({ emails: ['not-an-email'] }, '1.2.3.4')).rejects.toThrow(/valid email/);
  });
});
