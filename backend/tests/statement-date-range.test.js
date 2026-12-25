import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseStatementDateRange } from '../src/utils/validation.js';

describe('parseStatementDateRange', () => {
  it('includes the entire selected end date in UTC', () => {
    const range = parseStatementDateRange({ startDate: '2026-12-25', endDate: '2026-12-25' });
    assert.strictEqual(range.$gte.toISOString(), '2026-12-25T00:00:00.000Z');
    assert.strictEqual(range.$lt.toISOString(), '2026-12-26T00:00:00.000Z');
    assert.strictEqual(range.$lte, undefined);

    const inRange = (iso) => {
      const time = new Date(iso).getTime();
      return time >= range.$gte.getTime() && time < range.$lt.getTime();
    };
    assert.strictEqual(inRange('2026-12-25T00:00:00.000Z'), true);
    assert.strictEqual(inRange('2026-12-25T12:00:00.000Z'), true);
    assert.strictEqual(inRange('2026-12-25T23:59:59.999Z'), true);
    assert.strictEqual(inRange('2026-12-26T00:00:00.000Z'), false);
    assert.strictEqual(inRange('2026-12-24T23:59:59.999Z'), false);
  });

  it('preserves start-only and end-only filters', () => {
    const startOnly = parseStatementDateRange({ startDate: '2026-12-25' });
    assert.strictEqual(startOnly.$gte.toISOString(), '2026-12-25T00:00:00.000Z');
    assert.strictEqual(startOnly.$lt, undefined);
    assert.strictEqual(startOnly.$lte, undefined);

    const endOnly = parseStatementDateRange({ endDate: '2026-12-25' });
    assert.strictEqual(endOnly.$gte, undefined);
    assert.strictEqual(endOnly.$lt.toISOString(), '2026-12-26T00:00:00.000Z');

    assert.strictEqual(parseStatementDateRange({}), undefined);
    assert.strictEqual(parseStatementDateRange({ startDate: '', endDate: '' }), undefined);
  });

  it('keeps the exact instant for ISO date-time values with an offset', () => {
    const range = parseStatementDateRange({
      startDate: '2026-12-25T05:30:00+05:30',
      endDate: '2026-12-25T12:00:00.000Z',
    });
    assert.strictEqual(range.$gte.toISOString(), '2026-12-25T00:00:00.000Z');
    assert.strictEqual(range.$lte.toISOString(), '2026-12-25T12:00:00.000Z');
    assert.strictEqual(range.$lt, undefined);
  });

  it('rejects invalid and inverted date ranges with a 400 error', () => {
    const invalid = [
      { startDate: '2026-02-30' },
      { endDate: '2026-13-01' },
      { endDate: 'not-a-date' },
      { endDate: '2026-12-25T12:00:00' },
      { startDate: ['2026-12-25'] },
      { startDate: '2026-12-26', endDate: '2026-12-25' },
      { startDate: '2026-12-26T00:00:00.000Z', endDate: '2026-12-25' },
    ];
    for (const input of invalid) {
      assert.throws(
        () => parseStatementDateRange(input),
        (error) => error.status === 400 && /startDate|endDate/.test(error.message)
      );
    }
  });
});
