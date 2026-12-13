export type SplitMethod = 'equal' | 'custom' | 'percentage' | 'shares';

export type ExpenseCategory =
  | 'fuel'
  | 'food'
  | 'accommodation'
  | 'transport'
  | 'shopping'
  | 'activities'
  | 'parking'
  | 'other';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface TripParticipant {
  id: string;
  tripId: string;
  userId?: string | null;
  name: string;
  email?: string | null;
  upiId?: string | null;
  isCreator: boolean;
  joinedAt: string;
}

export interface PackingItem {
  id: string;
  tripId: string;
  title: string;
  category: 'essentials' | 'electronics' | 'clothing' | 'medical' | 'entertainment' | 'other';
  assignedToParticipantId?: string | null;
  isPacked: boolean;
  createdAt: string;
}

export interface ExpenseSplit {
  id: string;
  expenseId: string;
  participantId: string;
  sharePaise: number; // Integer minor currency units (paise)
  splitValue?: number; // e.g., percentage, share weight, or custom amount
}

export interface Expense {
  id: string;
  tripId: string;
  title: string;
  amountPaise: number; // Integer minor units (e.g. 500000 = ₹5,000.00)
  category: ExpenseCategory;
  paidByParticipantId: string;
  date: string;
  description?: string;
  splitMethod: SplitMethod;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  splits: ExpenseSplit[];
}

export interface SettlementRecord {
  id: string;
  tripId: string;
  fromParticipantId: string;
  toParticipantId: string;
  amountPaise: number;
  isCompleted: boolean;
  completedAt?: string;
  note?: string;
  createdAt: string;
}

export interface Trip {
  id: string;
  title: string;
  destination: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  currency: string; // 'INR'
  startDate?: string;
  endDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  invitationToken: string;
  coverImage?: string;
  budgetPaise?: number;
}

export interface ActivityLog {
  id: string;
  tripId: string;
  userId: string;
  userName: string;
  actionType: 'create_trip' | 'add_expense' | 'edit_expense' | 'delete_expense' | 'add_participant' | 'settlement';
  description: string;
  createdAt: string;
}

export interface ParticipantFinancials {
  participantId: string;
  name: string;
  email?: string | null;
  userId?: string | null;
  paidPaise: number;
  sharePaise: number;
  settlementsPaidPaise: number;
  settlementsReceivedPaise: number;
  netBalancePaise: number; // (paid + settlementsPaid) - (share + settlementsReceived)
  status: 'owes' | 'receives' | 'settled';
}

export interface SuggestedSettlement {
  fromParticipantId: string;
  fromName: string;
  toParticipantId: string;
  toName: string;
  amountPaise: number;
}

export interface FoodBillParsedItem {
  id: string;
  name: string;
  quantity: number;
  pricePaise: number;
  participantIds: string[]; // participants who had this item
}

export interface FoodBillData {
  restaurantName: string;
  currency: string;
  items: FoodBillParsedItem[];
  taxPaise: number;
  serviceChargePaise: number;
  discountPaise: number;
  grandTotalPaise: number;
  paidByParticipantId: string;
  taxSplitMode: 'proportional' | 'equal';
}

export interface FoodBillParticipantSummary {
  participantId: string;
  participantName: string;
  items: { name: string; sharePaise: number; isShared: boolean }[];
  foodSubtotalPaise: number;
  taxSharePaise: number;
  totalOwedPaise: number;
}

