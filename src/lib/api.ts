import {
  ActivityLog,
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  PackingItem,
  SettlementRecord,
  SplitMethod,
  Trip,
  TripParticipant,
  User,
} from '../types';

const TOKEN_KEY = 'tripsplit_auth_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string): void {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeStoredToken(): void {
  localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`/api${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorMsg = 'An error occurred';
    try {
      const errorData = await response.json();
      errorMsg = errorData.error || errorMsg;
    } catch {
      errorMsg = response.statusText || errorMsg;
    }
    throw new Error(errorMsg);
  }

  return response.json();
}

export const api = {
  auth: {
    async register(data: {
      fullName: string;
      email: string;
      password: string;
      confirmPassword: string;
    }): Promise<{ token: string; user: User }> {
      const res = await request<{ token: string; user: User }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setStoredToken(res.token);
      return res;
    },

    async login(data: { email: string; password: string }): Promise<{ token: string; user: User }> {
      const res = await request<{ token: string; user: User }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      setStoredToken(res.token);
      return res;
    },

    async me(): Promise<{ user: User }> {
      return request<{ user: User }>('/auth/me');
    },

    async logout(): Promise<void> {
      try {
        await request('/auth/logout', { method: 'POST' });
      } finally {
        removeStoredToken();
      }
    },

    async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
      return request('/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
    },
  },

  trips: {
    async list(): Promise<{
      trips: (Trip & {
        participantCount: number;
        totalExpenditurePaise: number;
        expenseCount: number;
      })[];
    }> {
      return request('/trips');
    },

    async get(id: string): Promise<{
      trip: Trip;
      participants: TripParticipant[];
      expenses: Expense[];
      settlements: SettlementRecord[];
      activityLogs: ActivityLog[];
      packingItems: PackingItem[];
    }> {
      return request(`/trips/${id}`);
    },

    async create(data: {
      title: string;
      destination: string;
      startDate?: string;
      endDate?: string;
      participantNames: string[];
      razorpay_order_id?: string;
      razorpay_payment_id?: string;
      razorpay_signature?: string;
    }): Promise<{ trip: Trip; participants: TripParticipant[] }> {
      return request('/trips', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async createWithPayment(data: {
      title: string;
      destination: string;
      startDate?: string;
      endDate?: string;
      participantNames: string[];
      razorpay_order_id: string;
      razorpay_payment_id: string;
      razorpay_signature: string;
    }): Promise<{ trip: Trip; participants: TripParticipant[] }> {
      return request('/trips/create-with-payment', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async createWithUpi(data: {
      title: string;
      destination: string;
      startDate?: string;
      endDate?: string;
      participantNames: string[];
      utrNumber: string;
      receiverUpiId?: string;
    }): Promise<{ trip: Trip; participants: TripParticipant[] }> {
      return request('/trips/create-with-upi', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async update(id: string, updates: Partial<Trip>): Promise<{ trip: Trip }> {
      return request(`/trips/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(updates),
      });
    },

    async delete(id: string): Promise<{ success: boolean }> {
      return request(`/trips/${id}`, {
        method: 'DELETE',
      });
    },
  },

  participants: {
    async add(
      tripId: string,
      data: { name: string; email?: string }
    ): Promise<{ participant: TripParticipant }> {
      return request(`/trips/${tripId}/participants`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async remove(tripId: string, participantId: string): Promise<{ success: boolean }> {
      return request(`/trips/${tripId}/participants/${participantId}`, {
        method: 'DELETE',
      });
    },

    async updateUpi(
      tripId: string,
      participantId: string,
      upiId: string
    ): Promise<{ participant: TripParticipant }> {
      return request(`/trips/${tripId}/participants/${participantId}/upi`, {
        method: 'PATCH',
        body: JSON.stringify({ upiId }),
      });
    },
  },

  invites: {
    async getPreview(token: string): Promise<{
      trip: Partial<Trip>;
      participants: { id: string; name: string; hasAccount: boolean }[];
      currentUser: User | null;
    }> {
      return request(`/invite/${token}`);
    },

    async join(
      token: string,
      claimParticipantId?: string
    ): Promise<{ success: boolean; tripId: string; participant: TripParticipant }> {
      return request(`/invite/${token}/join`, {
        method: 'POST',
        body: JSON.stringify({ claimParticipantId }),
      });
    },
  },

  expenses: {
    async create(
      tripId: string,
      data: {
        title: string;
        amountPaise: number;
        category: ExpenseCategory;
        paidByParticipantId: string;
        date: string;
        description?: string;
        splitMethod: SplitMethod;
        splits: Omit<ExpenseSplit, 'id' | 'expenseId'>[];
      }
    ): Promise<{ expense: Expense }> {
      return request(`/trips/${tripId}/expenses`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async update(
      tripId: string,
      expenseId: string,
      data: {
        title?: string;
        amountPaise?: number;
        category?: ExpenseCategory;
        paidByParticipantId?: string;
        date?: string;
        description?: string;
        splitMethod?: SplitMethod;
        splits?: Omit<ExpenseSplit, 'id' | 'expenseId'>[];
      }
    ): Promise<{ expense: Expense }> {
      return request(`/trips/${tripId}/expenses/${expenseId}`, {
        method: 'PATCH',
        body: JSON.stringify(data),
      });
    },

    async delete(tripId: string, expenseId: string): Promise<{ success: boolean }> {
      return request(`/trips/${tripId}/expenses/${expenseId}`, {
        method: 'DELETE',
      });
    },
  },

  settlements: {
    async create(
      tripId: string,
      data: {
        fromParticipantId: string;
        toParticipantId: string;
        amountPaise: number;
        note?: string;
      }
    ): Promise<{ settlement: SettlementRecord }> {
      return request(`/trips/${tripId}/settlements`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async delete(tripId: string, settlementId: string): Promise<{ success: boolean }> {
      return request(`/trips/${tripId}/settlements/${settlementId}`, {
        method: 'DELETE',
      });
    },
  },

  activity: {
    async listRecent(): Promise<{ logs: ActivityLog[] }> {
      return request('/activity');
    },
  },

  packing: {
    async list(tripId: string): Promise<{ items: PackingItem[] }> {
      return request(`/trips/${tripId}/packing`);
    },

    async create(
      tripId: string,
      data: {
        title: string;
        category?: PackingItem['category'];
        assignedToParticipantId?: string;
      }
    ): Promise<{ item: PackingItem }> {
      return request(`/trips/${tripId}/packing`, {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },

    async toggle(tripId: string, itemId: string): Promise<{ item: PackingItem }> {
      return request(`/trips/${tripId}/packing/${itemId}/toggle`, {
        method: 'PATCH',
      });
    },

    async delete(tripId: string, itemId: string): Promise<{ success: boolean }> {
      return request(`/trips/${tripId}/packing/${itemId}`, {
        method: 'DELETE',
      });
    },

    async addPresets(
      tripId: string,
      presetType: 'roadtrip' | 'beach' | 'essentials'
    ): Promise<{ items: PackingItem[] }> {
      return request(`/trips/${tripId}/packing/presets`, {
        method: 'POST',
        body: JSON.stringify({ presetType }),
      });
    },
  },

  bills: {
    async scan(data: {
      imageBase64?: string;
      mimeType?: string;
      useSample?: boolean;
    }): Promise<{
      success: boolean;
      bill: {
        restaurantName: string;
        currency: string;
        items: { name: string; quantity: number; price: number }[];
        tax: number;
        serviceCharge: number;
        discount: number;
        grandTotal: number;
      };
    }> {
      return request('/scan-bill', {
        method: 'POST',
        body: JSON.stringify(data),
      });
    },
  },

  payments: {
    async getConfig(): Promise<{
      razorpayKeyId: string;
      isConfigured: boolean;
      feeAmountPaise: number;
      currency: string;
      merchantUpiId: string;
      merchantName: string;
      googleMapsApiKey: string;
    }> {
      return request('/payments/config');
    },

    async createOrder(data?: { title?: string }): Promise<{
      orderId: string;
      amount: number;
      currency: string;
      keyId: string;
    }> {
      return request('/payments/create-order', {
        method: 'POST',
        body: JSON.stringify(data || {}),
      });
    },
  },
};
