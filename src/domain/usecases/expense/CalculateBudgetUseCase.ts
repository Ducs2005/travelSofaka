import { ExpenseCategory, ExpenseItem } from '../../entities/expense';

export type BudgetStatus = 'SAFE' | 'WARNING' | 'EXCEEDED';

export interface BudgetSummary {
  totalBudget: number;
  totalSpent: number;
  remainingBudget: number;
  usagePercentage: number;
  status: BudgetStatus;
  statusColor: string;
  categoryBreakdown: Record<ExpenseCategory, number>;
  memberSplitSummary: Record<string, number>;
}

// Allocate whole đồng in selection order, so the shares always sum to the bill.
export function splitBill(amount: number, uids: string[]) {
  const members = uids?.length ? [...new Set(uids)] : ['Bạn'];
  const base = Math.floor(amount / members.length);
  const extra = amount % members.length;
  return Object.fromEntries(members.map((id, i) => [id, base + (i < extra ? 1 : 0)]));
}

export class CalculateBudgetUseCase {
  public execute(totalBudget: number, expenses: ExpenseItem[]): BudgetSummary {
    const totalSpent = expenses.reduce((sum, item) => sum + item.amount, 0);
    const remainingBudget = Math.max(0, totalBudget - totalSpent);

    let status: BudgetStatus = 'SAFE';
    let statusColor = '#0D9488'; // Teal 600
    let usagePercentage = 0;

    if (totalBudget <= 0) {
      if (totalSpent > 0) {
        status = 'EXCEEDED';
        statusColor = '#FF6B6B'; // Coral 500
        usagePercentage = 100;
      }
    } else {
      const rawPercentage = (totalSpent / totalBudget) * 100;
      const rounded = Number(rawPercentage.toFixed(1));

      if (totalSpent >= totalBudget) {
        status = 'EXCEEDED';
        statusColor = '#FF6B6B'; // Coral 500
        usagePercentage = rounded;
      } else if (totalSpent * 100 >= totalBudget * 80) {
        status = 'WARNING';
        statusColor = '#F59E0B'; // Amber 500
        usagePercentage = rounded >= 100 ? 99.9 : rounded;
      } else {
        status = 'SAFE';
        statusColor = '#0D9488'; // Teal 600
        usagePercentage = rounded >= 80 ? 79.9 : rounded;
      }
    }

    // Category breakdown
    const categoryBreakdown: Record<ExpenseCategory, number> = {
      FOOD: 0,
      HOMESTAY: 0,
      ACCOMMODATION: 0,
      TRANSPORT: 0,
      ENTERTAINMENT: 0,
      OTHER: 0,
    };

    // Member split breakdown
    const memberSplitSummary: Record<string, number> = {};

    for (const item of expenses) {
      // Add to category
      categoryBreakdown[item.category] = (categoryBreakdown[item.category] || 0) + item.amount;

      // Add to split members
      for (const [member, share] of Object.entries(splitBill(item.amount, item.splitMemberUids))) {
        memberSplitSummary[member] = (memberSplitSummary[member] || 0) + share;
      }
    }

    return {
      totalBudget,
      totalSpent,
      remainingBudget,
      usagePercentage,
      status,
      statusColor,
      categoryBreakdown,
      memberSplitSummary,
    };
  }
}
