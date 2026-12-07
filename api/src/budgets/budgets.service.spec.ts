import { toBudgetView } from './budgets.service.js';

const budget = (limitMinor: bigint) =>
  ({
    id: 'b1',
    userId: 'u1',
    category: 'DINING',
    limitMinor,
    createdAt: new Date(),
    updatedAt: new Date(),
  }) as const;

describe('toBudgetView', () => {
  it('reports ok under 80%', () => {
    const view = toBudgetView(budget(30_000n), 10_000n);
    expect(view).toMatchObject({
      percentUsed: 33,
      status: 'ok',
      remainingMinor: 20_000,
    });
  });

  it('warns from 80% and flags over-budget at 100%', () => {
    expect(toBudgetView(budget(30_000n), 24_000n).status).toBe('warning');
    const over = toBudgetView(budget(30_000n), 36_000n);
    expect(over).toMatchObject({
      status: 'over',
      percentUsed: 120,
      remainingMinor: -6_000,
    });
  });
});
