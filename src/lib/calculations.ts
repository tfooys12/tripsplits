import {
  Expense,
  ExpenseSplit,
  ParticipantFinancials,
  SettlementRecord,
  SplitMethod,
  SuggestedSettlement,
  TripParticipant,
} from '../types';

/**
 * Currency conversion helpers
 */
export function rupeesToPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number): number {
  return paise / 100;
}

export function formatINR(paise: number, showSign: boolean = false): string {
  const isNegative = paise < 0;
  const absRupees = Math.abs(paise) / 100;
  const formatted = new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: absRupees % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(absRupees);

  if (showSign) {
    if (paise > 0) return `+${formatted}`;
    if (paise < 0) return `-${formatted}`;
    return formatted;
  }
  return isNegative ? `-${formatted}` : formatted;
}

/**
 * 1. EQUAL SPLIT
 * Divides amount equally among participantIds, distributing remainder paise deterministically.
 */
export function calculateEqualSplit(
  totalPaise: number,
  participantIds: string[]
): { participantId: string; sharePaise: number }[] {
  const n = participantIds.length;
  if (n === 0 || totalPaise <= 0) return [];

  const baseShare = Math.floor(totalPaise / n);
  const remainder = totalPaise - baseShare * n;

  return participantIds.map((id, index) => ({
    participantId: id,
    sharePaise: baseShare + (index < remainder ? 1 : 0),
  }));
}

/**
 * 2. CUSTOM AMOUNT SPLIT
 * Validates that custom amounts add up exactly to totalPaise.
 */
export function calculateCustomSplit(
  totalPaise: number,
  customAmounts: { participantId: string; sharePaise: number }[]
): {
  splits: { participantId: string; sharePaise: number }[];
  isValid: boolean;
  differencePaise: number;
} {
  const sum = customAmounts.reduce((acc, curr) => acc + (curr.sharePaise || 0), 0);
  const diff = totalPaise - sum;

  return {
    splits: customAmounts,
    isValid: diff === 0,
    differencePaise: diff,
  };
}

/**
 * 3. PERCENTAGE SPLIT
 * Allocates based on percentage (summing to 100%), distributing fractional paise to participants with highest percentages.
 */
export function calculatePercentageSplit(
  totalPaise: number,
  percentages: { participantId: string; percentage: number }[]
): {
  splits: { participantId: string; sharePaise: number; splitValue: number }[];
  isValid: boolean;
  totalPercentage: number;
} {
  const totalPct = percentages.reduce((acc, curr) => acc + (curr.percentage || 0), 0);
  const isValid = Math.abs(totalPct - 100) < 0.001;

  if (percentages.length === 0 || totalPaise <= 0) {
    return { splits: [], isValid, totalPercentage: totalPct };
  }

  // Calculate raw shares and fractional remainders
  const items = percentages.map((p) => {
    const rawPaise = (totalPaise * (p.percentage || 0)) / 100;
    const basePaise = Math.floor(rawPaise);
    const fractionalPart = rawPaise - basePaise;
    return {
      participantId: p.participantId,
      basePaise,
      fractionalPart,
      percentage: p.percentage,
    };
  });

  const baseSum = items.reduce((acc, i) => acc + i.basePaise, 0);
  let remainderPaise = totalPaise - baseSum;

  // Sort by fractionalPart descending, then percentage descending to distribute leftover paise
  const sortedIndices = items
    .map((item, index) => ({ index, frac: item.fractionalPart, pct: item.percentage }))
    .sort((a, b) => b.frac - a.frac || b.pct - a.pct);

  const finalShares: number[] = items.map((i) => i.basePaise);
  for (let k = 0; k < remainderPaise && k < sortedIndices.length; k++) {
    finalShares[sortedIndices[k].index] += 1;
  }

  const splits = items.map((item, idx) => ({
    participantId: item.participantId,
    sharePaise: finalShares[idx],
    splitValue: item.percentage,
  }));

  return { splits, isValid, totalPercentage: totalPct };
}

/**
 * 4. SHARE-BASED SPLIT
 * Allocates based on integer/decimal share weights (e.g. 2 shares, 1 share).
 */
export function calculateShareSplit(
  totalPaise: number,
  shares: { participantId: string; shares: number }[]
): {
  splits: { participantId: string; sharePaise: number; splitValue: number }[];
  isValid: boolean;
  totalShares: number;
} {
  const totalShares = shares.reduce((acc, curr) => acc + (curr.shares || 0), 0);
  const isValid = totalShares > 0;

  if (totalShares <= 0 || totalPaise <= 0) {
    return { splits: [], isValid: false, totalShares };
  }

  const items = shares.map((s) => {
    const rawPaise = (totalPaise * (s.shares || 0)) / totalShares;
    const basePaise = Math.floor(rawPaise);
    const fractionalPart = rawPaise - basePaise;
    return {
      participantId: s.participantId,
      basePaise,
      fractionalPart,
      shares: s.shares,
    };
  });

  const baseSum = items.reduce((acc, i) => acc + i.basePaise, 0);
  const remainderPaise = totalPaise - baseSum;

  const sortedIndices = items
    .map((item, index) => ({ index, frac: item.fractionalPart, shares: item.shares }))
    .sort((a, b) => b.frac - a.frac || b.shares - a.shares);

  const finalShares: number[] = items.map((i) => i.basePaise);
  for (let k = 0; k < remainderPaise && k < sortedIndices.length; k++) {
    finalShares[sortedIndices[k].index] += 1;
  }

  const splits = items.map((item, idx) => ({
    participantId: item.participantId,
    sharePaise: finalShares[idx],
    splitValue: item.shares,
  }));

  return { splits, isValid, totalShares };
}

/**
 * Calculate comprehensive financial status per participant.
 */
export function calculateParticipantBalances(
  participants: TripParticipant[],
  expenses: Expense[],
  settlements: SettlementRecord[] = []
): {
  financials: ParticipantFinancials[];
  totalTripExpenditurePaise: number;
  totalSettledPaise: number;
} {
  let totalTripExpenditurePaise = 0;
  const participantMap = new Map<string, ParticipantFinancials>();

  // Initialize
  participants.forEach((p) => {
    participantMap.set(p.id, {
      participantId: p.id,
      name: p.name,
      email: p.email,
      userId: p.userId,
      paidPaise: 0,
      sharePaise: 0,
      settlementsPaidPaise: 0,
      settlementsReceivedPaise: 0,
      netBalancePaise: 0,
      status: 'settled',
    });
  });

  // Calculate Paid and Shares from Expenses
  expenses.forEach((expense) => {
    totalTripExpenditurePaise += expense.amountPaise;

    // Payer
    const payer = participantMap.get(expense.paidByParticipantId);
    if (payer) {
      payer.paidPaise += expense.amountPaise;
    }

    // Split beneficiaries
    expense.splits.forEach((split) => {
      const ben = participantMap.get(split.participantId);
      if (ben) {
        ben.sharePaise += split.sharePaise;
      }
    });
  });

  // Calculate completed settlements
  let totalSettledPaise = 0;
  settlements.forEach((s) => {
    if (s.isCompleted) {
      totalSettledPaise += s.amountPaise;
      const fromP = participantMap.get(s.fromParticipantId);
      const toP = participantMap.get(s.toParticipantId);
      if (fromP) fromP.settlementsPaidPaise += s.amountPaise;
      if (toP) toP.settlementsReceivedPaise += s.amountPaise;
    }
  });

  // Calculate Net Balances and Statuses
  const financials = Array.from(participantMap.values()).map((p) => {
    const net = p.paidPaise + p.settlementsPaidPaise - (p.sharePaise + p.settlementsReceivedPaise);
    let status: 'owes' | 'receives' | 'settled' = 'settled';
    if (net > 50) status = 'receives'; // tolerance > 50 paise (~0.50 INR)
    else if (net < -50) status = 'owes';

    return {
      ...p,
      netBalancePaise: net,
      status,
    };
  });

  return {
    financials,
    totalTripExpenditurePaise,
    totalSettledPaise,
  };
}

/**
 * AUTOMATIC SETTLEMENT CALCULATOR
 * Minimizes total number of transactions using greedy balance matching algorithm.
 */
export function calculateOptimalSettlements(
  financials: ParticipantFinancials[]
): SuggestedSettlement[] {
  // Debtors have negative net balance (they owe money)
  // Creditors have positive net balance (they receive money)
  const debtors: { id: string; name: string; debtPaise: number }[] = [];
  const creditors: { id: string; name: string; creditPaise: number }[] = [];

  financials.forEach((f) => {
    if (f.netBalancePaise < -50) {
      debtors.push({ id: f.participantId, name: f.name, debtPaise: Math.abs(f.netBalancePaise) });
    } else if (f.netBalancePaise > 50) {
      creditors.push({ id: f.participantId, name: f.name, creditPaise: f.netBalancePaise });
    }
  });

  // Sort descending by amount to minimize transaction count
  debtors.sort((a, b) => b.debtPaise - a.debtPaise);
  creditors.sort((a, b) => b.creditPaise - a.creditPaise);

  const settlements: SuggestedSettlement[] = [];

  let dIdx = 0;
  let cIdx = 0;

  while (dIdx < debtors.length && cIdx < creditors.length) {
    const debtor = debtors[dIdx];
    const creditor = creditors[cIdx];

    const settleAmount = Math.min(debtor.debtPaise, creditor.creditPaise);

    if (settleAmount >= 100) {
      // Don't emit sub-rupee dust transactions if trivial
      settlements.push({
        fromParticipantId: debtor.id,
        fromName: debtor.name,
        toParticipantId: creditor.id,
        toName: creditor.name,
        amountPaise: settleAmount,
      });
    }

    debtor.debtPaise -= settleAmount;
    creditor.creditPaise -= settleAmount;

    if (debtor.debtPaise < 50) dIdx++;
    if (creditor.creditPaise < 50) cIdx++;
  }

  return settlements;
}

/**
 * 5. FOOD BILL ITEM-BY-ITEM SPLIT CALCULATION
 * Distributes individual dishes to consumers, splits shared items,
 * and distributes taxes/fees proportionally or equally with exact paise precision.
 */
export function calculateFoodBillSplits(
  items: { id: string; name: string; pricePaise: number; participantIds: string[] }[],
  participants: TripParticipant[],
  extraFeesPaise: number, // tax + serviceCharge - discount
  taxSplitMode: 'proportional' | 'equal' = 'proportional'
): {
  participantSummaries: {
    participantId: string;
    participantName: string;
    items: { name: string; sharePaise: number; isShared: boolean }[];
    foodSubtotalPaise: number;
    taxSharePaise: number;
    totalOwedPaise: number;
  }[];
  totalFoodPaise: number;
  totalCalculatedPaise: number;
  unassignedItems: string[];
} {
  const pMap = new Map<string, TripParticipant>(participants.map((p) => [p.id, p]));

  // Track each participant's itemized shares
  const pData = new Map<
    string,
    {
      items: { name: string; sharePaise: number; isShared: boolean }[];
      foodSubtotalPaise: number;
      taxSharePaise: number;
    }
  >();

  participants.forEach((p) => {
    pData.set(p.id, {
      items: [],
      foodSubtotalPaise: 0,
      taxSharePaise: 0,
    });
  });

  const unassignedItems: string[] = [];
  let totalFoodPaise = 0;

  // 1. Distribute each item to its assigned participants
  items.forEach((item) => {
    totalFoodPaise += item.pricePaise;
    const n = item.participantIds.length;
    if (n === 0) {
      unassignedItems.push(item.name);
      return;
    }

    const baseShare = Math.floor(item.pricePaise / n);
    const remainder = item.pricePaise - baseShare * n;

    item.participantIds.forEach((pid, idx) => {
      const share = baseShare + (idx < remainder ? 1 : 0);
      const cur = pData.get(pid);
      if (cur) {
        cur.items.push({
          name: item.name,
          sharePaise: share,
          isShared: n > 1,
        });
        cur.foodSubtotalPaise += share;
      }
    });
  });

  // 2. Identify active diners (participants who had at least 1 item or all participants if unassigned)
  const activeParticipants = participants.filter((p) => {
    const data = pData.get(p.id);
    return data && data.foodSubtotalPaise > 0;
  });

  const totalAssignedFoodPaise = activeParticipants.reduce(
    (acc, p) => acc + (pData.get(p.id)?.foodSubtotalPaise || 0),
    0
  );

  // 3. Distribute extra fees (taxes, service charge, tips - discount)
  if (extraFeesPaise !== 0 && activeParticipants.length > 0) {
    if (taxSplitMode === 'proportional' && totalAssignedFoodPaise > 0) {
      let allocatedFees = 0;
      const sortedActive = [...activeParticipants].sort(
        (a, b) =>
          (pData.get(b.id)?.foodSubtotalPaise || 0) - (pData.get(a.id)?.foodSubtotalPaise || 0)
      );

      sortedActive.forEach((p, idx) => {
        const cur = pData.get(p.id)!;
        if (idx === sortedActive.length - 1) {
          // Last participant absorbs any rounding dust
          cur.taxSharePaise = extraFeesPaise - allocatedFees;
        } else {
          const ratio = cur.foodSubtotalPaise / totalAssignedFoodPaise;
          const share = Math.round(extraFeesPaise * ratio);
          cur.taxSharePaise = share;
          allocatedFees += share;
        }
      });
    } else {
      // Equal tax split among active diners
      const n = activeParticipants.length;
      const baseFee = Math.floor(extraFeesPaise / n);
      const remFee = extraFeesPaise - baseFee * n;

      activeParticipants.forEach((p, idx) => {
        const cur = pData.get(p.id)!;
        cur.taxSharePaise = baseFee + (idx < remFee ? 1 : 0);
      });
    }
  }

  // 4. Assemble summaries
  let totalCalculatedPaise = 0;
  const participantSummaries = participants.map((p) => {
    const cur = pData.get(p.id)!;
    const totalOwedPaise = cur.foodSubtotalPaise + cur.taxSharePaise;
    totalCalculatedPaise += totalOwedPaise;

    return {
      participantId: p.id,
      participantName: p.name,
      items: cur.items,
      foodSubtotalPaise: cur.foodSubtotalPaise,
      taxSharePaise: cur.taxSharePaise,
      totalOwedPaise,
    };
  });

  return {
    participantSummaries,
    totalFoodPaise,
    totalCalculatedPaise,
    unassignedItems,
  };
}

