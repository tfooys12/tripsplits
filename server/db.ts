import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { hashPassword } from './auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../data');
const DB_FILE = path.join(DATA_DIR, 'tripsplit.json');

export interface DbUser {
  id: string;
  email: string;
  passwordHash: string;
  salt: string;
  fullName: string;
  avatarUrl?: string;
  createdAt: string;
}

export interface DbTrip {
  id: string;
  title: string;
  destination: string;
  status: 'upcoming' | 'ongoing' | 'completed';
  currency: string;
  startDate?: string;
  endDate?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  invitationToken: string;
  coverImage?: string;
  budgetPaise?: number;
}

export interface DbParticipant {
  id: string;
  tripId: string;
  userId?: string | null;
  name: string;
  email?: string | null;
  upiId?: string | null;
  isCreator: boolean;
  joinedAt: string;
}

export interface DbPackingItem {
  id: string;
  tripId: string;
  title: string;
  category: 'essentials' | 'electronics' | 'clothing' | 'medical' | 'entertainment' | 'other';
  assignedToParticipantId?: string | null;
  isPacked: boolean;
  createdAt: string;
}

export interface DbExpenseSplit {
  id: string;
  expenseId: string;
  participantId: string;
  sharePaise: number;
  splitValue?: number;
}

export interface DbExpense {
  id: string;
  tripId: string;
  title: string;
  amountPaise: number;
  category: 'fuel' | 'food' | 'accommodation' | 'transport' | 'shopping' | 'activities' | 'parking' | 'other';
  paidByParticipantId: string;
  date: string;
  description?: string;
  splitMethod: 'equal' | 'custom' | 'percentage' | 'shares';
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  splits: DbExpenseSplit[];
}

export interface DbSettlement {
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

export interface DbInvitation {
  id: string;
  tripId: string;
  token: string;
  inviterUserId: string;
  expiresAt: string;
  isUsed: boolean;
  createdAt: string;
}

export interface DbActivityLog {
  id: string;
  tripId: string;
  userId: string;
  userName: string;
  actionType: 'create_trip' | 'add_expense' | 'edit_expense' | 'delete_expense' | 'add_participant' | 'settlement';
  description: string;
  createdAt: string;
}

export interface DbPaymentOrder {
  id: string;
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  amountPaise: number;
  currency: string;
  userId: string;
  status: 'created' | 'paid' | 'failed';
  tripId?: string;
  createdAt: string;
  paidAt?: string;
}

export interface DatabaseSchema {
  users: DbUser[];
  trips: DbTrip[];
  participants: DbParticipant[];
  expenses: DbExpense[];
  settlements: DbSettlement[];
  invitations: DbInvitation[];
  activityLogs: DbActivityLog[];
  packingItems: DbPackingItem[];
  paymentOrders: DbPaymentOrder[];
}

class Database {
  private data: DatabaseSchema;

  constructor() {
    this.data = {
      users: [],
      trips: [],
      participants: [],
      expenses: [],
      settlements: [],
      invitations: [],
      activityLogs: [],
      packingItems: [],
      paymentOrders: [],
    };
    this.init();
  }

  private init() {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf-8');
        this.data = JSON.parse(raw);
        if (!this.data.packingItems) {
          this.data.packingItems = [];
        }
        if (!this.data.paymentOrders) {
          this.data.paymentOrders = [];
        }
        // Ensure Goa trip has budget and upi if missing
        const goa = this.data.trips.find((t) => t.id === 'trip_goa_2026');
        if (goa && !goa.budgetPaise) {
          goa.budgetPaise = 2500000;
        }
        const rahulP = this.data.participants.find((p) => p.name === 'Rahul');
        if (rahulP && !rahulP.upiId) rahulP.upiId = 'rahul@okhdfcbank';
        const avyaktP = this.data.participants.find((p) => p.name === 'Avyakt');
        if (avyaktP && !avyaktP.upiId) avyaktP.upiId = 'avyakt@okaxis';

        if (this.data.packingItems.length === 0) {
          this.seedDefaultPackingItems();
        }
        this.save();
        return;
      } catch (err) {
        console.error('Error loading database, creating fresh one:', err);
      }
    }

    this.seedDefaultData();
    this.save();
  }

  private save() {
    try {
      const tmp = `${DB_FILE}.tmp.${Date.now()}`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, DB_FILE);
    } catch (err) {
      console.error('Error saving database:', err);
    }
  }

  private seedDefaultData() {
    // Demo user: Rahul
    const rahulCreds = hashPassword('rahul123');
    const rahul: DbUser = {
      id: 'usr_rahul',
      email: 'rahul@example.com',
      passwordHash: rahulCreds.hash,
      salt: rahulCreds.salt,
      fullName: 'Rahul Sharma',
      avatarUrl: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=120&auto=format&fit=crop&q=80',
      createdAt: new Date('2026-11-01T08:00:00Z').toISOString(),
    };

    // Demo user: Avyakt (matching user email in metadata)
    const avyaktCreds = hashPassword('avyakt123');
    const avyakt: DbUser = {
      id: 'usr_avyakt',
      email: 'avyaktn@gmail.com',
      passwordHash: avyaktCreds.hash,
      salt: avyaktCreds.salt,
      fullName: 'Avyakt Narayanan',
      avatarUrl: 'https://images.unsplash.com/photo-1570295999919-56ceb5ecca61?w=120&auto=format&fit=crop&q=80',
      createdAt: new Date('2026-11-01T08:00:00Z').toISOString(),
    };

    const tripId = 'trip_goa_2026';
    const goaTrip: DbTrip = {
      id: tripId,
      title: 'Goa Adventure 2026',
      destination: 'Goa, India',
      status: 'ongoing',
      currency: 'INR',
      startDate: '2026-11-08',
      endDate: '2026-11-13',
      createdBy: rahul.id,
      createdAt: new Date('2026-11-08T09:00:00Z').toISOString(),
      updatedAt: new Date().toISOString(),
      invitationToken: 'goa-invite-friends-2026',
      coverImage: '/src/assets/images/goa_coastal_beach_1794329229038.jpg',
    };

    // 5 participants from prompt
    const pRahul: DbParticipant = {
      id: 'part_rahul',
      tripId,
      userId: rahul.id,
      name: 'Rahul',
      email: 'rahul@example.com',
      isCreator: true,
      joinedAt: new Date('2026-11-08T09:00:00Z').toISOString(),
    };

    const pAvyakt: DbParticipant = {
      id: 'part_avyakt',
      tripId,
      userId: avyakt.id,
      name: 'Avyakt',
      email: 'avyaktn@gmail.com',
      isCreator: false,
      joinedAt: new Date('2026-11-08T09:05:00Z').toISOString(),
    };

    const pKaran: DbParticipant = {
      id: 'part_karan',
      tripId,
      userId: null,
      name: 'Karan',
      email: null,
      isCreator: false,
      joinedAt: new Date('2026-11-08T09:10:00Z').toISOString(),
    };

    const pAditya: DbParticipant = {
      id: 'part_aditya',
      tripId,
      userId: null,
      name: 'Aditya',
      email: null,
      isCreator: false,
      joinedAt: new Date('2026-11-08T09:10:00Z').toISOString(),
    };

    const pRohan: DbParticipant = {
      id: 'part_rohan',
      tripId,
      userId: null,
      name: 'Rohan',
      email: null,
      isCreator: false,
      joinedAt: new Date('2026-11-08T09:10:00Z').toISOString(),
    };

    const participants = [pRahul, pAvyakt, pKaran, pAditya, pRohan];
    const all5Ids = participants.map((p) => p.id);

    // Initial expenses matching the user's prompt:
    // 1. Petrol: ₹5,000 (Equal split: ₹1,000 each)
    const exp1: DbExpense = {
      id: 'exp_petrol',
      tripId,
      title: 'Petrol / Fuel',
      amountPaise: 500000,
      category: 'fuel',
      paidByParticipantId: pRahul.id,
      date: '2026-11-08T10:30:00Z',
      description: 'Highway petrol station refill',
      splitMethod: 'equal',
      createdByUserId: rahul.id,
      createdAt: new Date('2026-11-08T10:35:00Z').toISOString(),
      updatedAt: new Date('2026-11-08T10:35:00Z').toISOString(),
      splits: all5Ids.map((id) => ({
        id: `split_petrol_${id}`,
        expenseId: 'exp_petrol',
        participantId: id,
        sharePaise: 100000,
      })),
    };

    // 2. Hotel: ₹8,000 (Custom split from prompt: Rahul ₹3,000, Avyakt ₹2,000, Karan ₹1,000, Aditya ₹1,000, Rohan ₹1,000)
    const exp2: DbExpense = {
      id: 'exp_hotel',
      tripId,
      title: 'Beach Resort Hotel',
      amountPaise: 800000,
      category: 'accommodation',
      paidByParticipantId: pAvyakt.id,
      date: '2026-11-08T14:00:00Z',
      description: 'Sea-facing rooms advance payment',
      splitMethod: 'custom',
      createdByUserId: avyakt.id,
      createdAt: new Date('2026-11-08T14:15:00Z').toISOString(),
      updatedAt: new Date('2026-11-08T14:15:00Z').toISOString(),
      splits: [
        { id: 'split_h_1', expenseId: 'exp_hotel', participantId: pRahul.id, sharePaise: 300000, splitValue: 300000 },
        { id: 'split_h_2', expenseId: 'exp_hotel', participantId: pAvyakt.id, sharePaise: 200000, splitValue: 200000 },
        { id: 'split_h_3', expenseId: 'exp_hotel', participantId: pKaran.id, sharePaise: 100000, splitValue: 100000 },
        { id: 'split_h_4', expenseId: 'exp_hotel', participantId: pAditya.id, sharePaise: 100000, splitValue: 100000 },
        { id: 'split_h_5', expenseId: 'exp_hotel', participantId: pRohan.id, sharePaise: 100000, splitValue: 100000 },
      ],
    };

    // 3. Food: ₹2,000 (Equal split: ₹400 each)
    const exp3: DbExpense = {
      id: 'exp_food',
      tripId,
      title: 'Seafood Shack Lunch',
      amountPaise: 200000,
      category: 'food',
      paidByParticipantId: pAvyakt.id,
      date: '2026-11-09T13:30:00Z',
      description: 'Fish thali and coconut water',
      splitMethod: 'equal',
      createdByUserId: avyakt.id,
      createdAt: new Date('2026-11-09T14:00:00Z').toISOString(),
      updatedAt: new Date('2026-11-09T14:00:00Z').toISOString(),
      splits: all5Ids.map((id) => ({
        id: `split_food_${id}`,
        expenseId: 'exp_food',
        participantId: id,
        sharePaise: 40000,
      })),
    };

    // 4. Parking: ₹300 (Equal split: ₹60 each)
    const exp4: DbExpense = {
      id: 'exp_parking',
      tripId,
      title: 'Beach Parking & Toll',
      amountPaise: 30000,
      category: 'parking',
      paidByParticipantId: pKaran.id,
      date: '2026-11-09T16:00:00Z',
      description: 'Baga beach toll and parking fee',
      splitMethod: 'equal',
      createdByUserId: rahul.id,
      createdAt: new Date('2026-11-09T16:10:00Z').toISOString(),
      updatedAt: new Date('2026-11-09T16:10:00Z').toISOString(),
      splits: all5Ids.map((id) => ({
        id: `split_parking_${id}`,
        expenseId: 'exp_parking',
        participantId: id,
        sharePaise: 6000,
      })),
    };

    // 5. Shopping: ₹1,000 (Percentage split: Rahul 40%, Avyakt 30%, Karan 20%, Aditya 10%)
    const exp5: DbExpense = {
      id: 'exp_shopping',
      tripId,
      title: 'Flea Market Souvenirs',
      amountPaise: 100000,
      category: 'shopping',
      paidByParticipantId: pRohan.id,
      date: '2026-11-09T19:00:00Z',
      description: 'Spices and shirts at Anjuna',
      splitMethod: 'percentage',
      createdByUserId: rahul.id,
      createdAt: new Date('2026-11-09T19:30:00Z').toISOString(),
      updatedAt: new Date('2026-11-09T19:30:00Z').toISOString(),
      splits: [
        { id: 'split_s_1', expenseId: 'exp_shopping', participantId: pRahul.id, sharePaise: 40000, splitValue: 40 },
        { id: 'split_s_2', expenseId: 'exp_shopping', participantId: pAvyakt.id, sharePaise: 30000, splitValue: 30 },
        { id: 'split_s_3', expenseId: 'exp_shopping', participantId: pKaran.id, sharePaise: 20000, splitValue: 20 },
        { id: 'split_s_4', expenseId: 'exp_shopping', participantId: pAditya.id, sharePaise: 10000, splitValue: 10 },
      ],
    };

    // 6. Activities: ₹1,500 (Share-based split: Rahul 2 shares, Avyakt 1 share, Karan 1 share -> Rahul ₹750, Avyakt ₹375, Karan ₹375)
    const exp6: DbExpense = {
      id: 'exp_activities',
      tripId,
      title: 'Water Sports & Parasailing',
      amountPaise: 150000,
      category: 'activities',
      paidByParticipantId: pAditya.id,
      date: '2026-11-10T07:30:00Z',
      description: 'Morning jet ski and boat ride',
      splitMethod: 'shares',
      createdByUserId: rahul.id,
      createdAt: new Date('2026-11-10T08:00:00Z').toISOString(),
      updatedAt: new Date('2026-11-10T08:00:00Z').toISOString(),
      splits: [
        { id: 'split_act_1', expenseId: 'exp_activities', participantId: pRahul.id, sharePaise: 75000, splitValue: 2 },
        { id: 'split_act_2', expenseId: 'exp_activities', participantId: pAvyakt.id, sharePaise: 37500, splitValue: 1 },
        { id: 'split_act_3', expenseId: 'exp_activities', participantId: pKaran.id, sharePaise: 37500, splitValue: 1 },
      ],
    };

    this.data.users = [rahul, avyakt];
    this.data.trips = [goaTrip];
    this.data.participants = participants;
    this.data.expenses = [exp1, exp2, exp3, exp4, exp5, exp6];
    this.data.settlements = [];
    this.data.invitations = [
      {
        id: 'inv_goa_default',
        tripId,
        token: 'goa-invite-friends-2026',
        inviterUserId: rahul.id,
        expiresAt: new Date('2026-12-31T23:59:59Z').toISOString(),
        isUsed: false,
        createdAt: new Date('2026-11-08T09:00:00Z').toISOString(),
      },
    ];
    this.data.activityLogs = [
      {
        id: 'act_1',
        tripId,
        userId: rahul.id,
        userName: 'Rahul',
        actionType: 'create_trip',
        description: 'Created trip "Goa Adventure 2026"',
        createdAt: new Date('2026-11-08T09:00:00Z').toISOString(),
      },
      {
        id: 'act_2',
        tripId,
        userId: rahul.id,
        userName: 'Rahul',
        actionType: 'add_expense',
        description: 'Added Petrol (₹5,000)',
        createdAt: new Date('2026-11-08T10:35:00Z').toISOString(),
      },
      {
        id: 'act_3',
        tripId,
        userId: avyakt.id,
        userName: 'Avyakt',
        actionType: 'add_expense',
        description: 'Added Beach Resort Hotel (₹8,000)',
        createdAt: new Date('2026-11-08T14:15:00Z').toISOString(),
      },
    ];
  }

  // --- Users ---
  findUserByEmail(email: string): DbUser | undefined {
    return this.data.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
  }

  findUserById(id: string): DbUser | undefined {
    return this.data.users.find((u) => u.id === id);
  }

  createUser(user: Omit<DbUser, 'id' | 'createdAt'>): DbUser {
    const newUser: DbUser = {
      ...user,
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    this.data.users.push(newUser);
    this.save();
    return newUser;
  }

  // --- Trips ---
  listTrips(userId?: string): DbTrip[] {
    if (!userId) return this.data.trips;
    // Return trips where user is creator OR participant
    const userParticipantTripIds = new Set(
      this.data.participants.filter((p) => p.userId === userId).map((p) => p.tripId)
    );
    return this.data.trips.filter(
      (t) => t.createdBy === userId || userParticipantTripIds.has(t.id)
    );
  }

  findTripById(id: string): DbTrip | undefined {
    return this.data.trips.find((t) => t.id === id);
  }

  findTripByInviteToken(token: string): { trip: DbTrip; invitation?: DbInvitation } | null {
    const invitation = this.data.invitations.find((i) => i.token === token);
    const trip = this.data.trips.find(
      (t) => t.invitationToken === token || (invitation && t.id === invitation.tripId)
    );
    if (!trip) return null;
    return { trip, invitation };
  }

  createTrip(
    tripData: Omit<DbTrip, 'id' | 'createdAt' | 'updatedAt' | 'invitationToken'>,
    initialParticipantNames: string[]
  ): { trip: DbTrip; participants: DbParticipant[] } {
    const tripId = `trip_${crypto.randomBytes(8).toString('hex')}`;
    const token = crypto.randomBytes(12).toString('hex');
    const now = new Date().toISOString();

    const newTrip: DbTrip = {
      ...tripData,
      id: tripId,
      invitationToken: token,
      createdAt: now,
      updatedAt: now,
    };
    this.data.trips.push(newTrip);

    // Creator participant
    const creatorUser = this.findUserById(tripData.createdBy);
    const creatorParticipant: DbParticipant = {
      id: `part_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      userId: tripData.createdBy,
      name: creatorUser ? creatorUser.fullName : 'Trip Creator',
      email: creatorUser?.email || null,
      isCreator: true,
      joinedAt: now,
    };
    const createdParticipants: DbParticipant[] = [creatorParticipant];

    // Other initial participants
    initialParticipantNames.forEach((name) => {
      const cleanName = name.trim();
      if (cleanName && cleanName.toLowerCase() !== creatorParticipant.name.toLowerCase()) {
        createdParticipants.push({
          id: `part_${crypto.randomBytes(6).toString('hex')}`,
          tripId,
          userId: null,
          name: cleanName,
          email: null,
          isCreator: false,
          joinedAt: now,
        });
      }
    });

    this.data.participants.push(...createdParticipants);

    // Create invitation record
    this.data.invitations.push({
      id: `inv_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      token,
      inviterUserId: tripData.createdBy,
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
      isUsed: false,
      createdAt: now,
    });

    // Activity log
    this.data.activityLogs.push({
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      userId: tripData.createdBy,
      userName: creatorParticipant.name,
      actionType: 'create_trip',
      description: `Created trip "${newTrip.title}" to ${newTrip.destination}`,
      createdAt: now,
    });

    this.save();
    return { trip: newTrip, participants: createdParticipants };
  }

  updateTrip(id: string, updates: Partial<DbTrip>): DbTrip | null {
    const trip = this.findTripById(id);
    if (!trip) return null;
    Object.assign(trip, updates, { updatedAt: new Date().toISOString() });
    this.save();
    return trip;
  }

  deleteTrip(id: string): boolean {
    const initialLen = this.data.trips.length;
    this.data.trips = this.data.trips.filter((t) => t.id !== id);
    if (this.data.trips.length === initialLen) return false;

    this.data.participants = this.data.participants.filter((p) => p.tripId !== id);
    this.data.expenses = this.data.expenses.filter((e) => e.tripId !== id);
    this.data.settlements = this.data.settlements.filter((s) => s.tripId !== id);
    this.data.invitations = this.data.invitations.filter((i) => i.tripId !== id);
    this.data.activityLogs = this.data.activityLogs.filter((a) => a.tripId !== id);
    this.save();
    return true;
  }

  // --- Participants ---
  listParticipants(tripId: string): DbParticipant[] {
    return this.data.participants.filter((p) => p.tripId === tripId);
  }

  addParticipant(tripId: string, name: string, email?: string, userId?: string): DbParticipant {
    const newPart: DbParticipant = {
      id: `part_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      userId: userId || null,
      name: name.trim(),
      email: email?.trim() || null,
      isCreator: false,
      joinedAt: new Date().toISOString(),
    };
    this.data.participants.push(newPart);
    this.save();
    return newPart;
  }

  linkParticipantToUser(participantId: string, userId: string, email: string): DbParticipant | null {
    const part = this.data.participants.find((p) => p.id === participantId);
    if (!part) return null;
    part.userId = userId;
    part.email = email;
    this.save();
    return part;
  }

  removeParticipant(participantId: string): { success: boolean; reason?: string } {
    const part = this.data.participants.find((p) => p.id === participantId);
    if (!part) return { success: false, reason: 'Participant not found' };
    if (part.isCreator) return { success: false, reason: 'Cannot remove trip creator' };

    // Check if participant has expenses or splits
    const hasPaid = this.data.expenses.some((e) => e.paidByParticipantId === participantId);
    const hasSplits = this.data.expenses.some((e) =>
      e.splits.some((s) => s.participantId === participantId)
    );

    if (hasPaid || hasSplits) {
      return {
        success: false,
        reason: 'Cannot remove a participant with recorded expenses or shares. Please settle or delete their expenses first.',
      };
    }

    this.data.participants = this.data.participants.filter((p) => p.id !== participantId);
    this.save();
    return { success: true };
  }

  // --- Expenses ---
  listExpenses(tripId: string): DbExpense[] {
    return this.data.expenses.filter((e) => e.tripId === tripId);
  }

  findExpenseById(id: string): DbExpense | undefined {
    return this.data.expenses.find((e) => e.id === id);
  }

  createExpense(
    expenseData: Omit<DbExpense, 'id' | 'createdAt' | 'updatedAt' | 'splits'>,
    splits: Omit<DbExpenseSplit, 'id' | 'expenseId'>[],
    userName: string
  ): DbExpense {
    const expenseId = `exp_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    const formattedSplits: DbExpenseSplit[] = splits.map((s) => ({
      ...s,
      id: `split_${crypto.randomBytes(6).toString('hex')}`,
      expenseId,
    }));

    const newExpense: DbExpense = {
      ...expenseData,
      id: expenseId,
      createdAt: now,
      updatedAt: now,
      splits: formattedSplits,
    };

    this.data.expenses.push(newExpense);

    this.data.activityLogs.push({
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      tripId: expenseData.tripId,
      userId: expenseData.createdByUserId,
      userName,
      actionType: 'add_expense',
      description: `Added "${newExpense.title}" (₹${(newExpense.amountPaise / 100).toLocaleString('en-IN')})`,
      createdAt: now,
    });

    this.save();
    return newExpense;
  }

  updateExpense(
    id: string,
    updates: Partial<Omit<DbExpense, 'id' | 'tripId' | 'splits'>>,
    splits: Omit<DbExpenseSplit, 'id' | 'expenseId'>[] | undefined,
    userName: string
  ): DbExpense | null {
    const exp = this.findExpenseById(id);
    if (!exp) return null;

    Object.assign(exp, updates, { updatedAt: new Date().toISOString() });

    if (splits) {
      exp.splits = splits.map((s) => ({
        ...s,
        id: `split_${crypto.randomBytes(6).toString('hex')}`,
        expenseId: id,
      }));
    }

    this.data.activityLogs.push({
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      tripId: exp.tripId,
      userId: exp.createdByUserId,
      userName,
      actionType: 'edit_expense',
      description: `Updated "${exp.title}" (₹${(exp.amountPaise / 100).toLocaleString('en-IN')})`,
      createdAt: new Date().toISOString(),
    });

    this.save();
    return exp;
  }

  deleteExpense(id: string, userName: string): boolean {
    const exp = this.findExpenseById(id);
    if (!exp) return false;

    this.data.expenses = this.data.expenses.filter((e) => e.id !== id);

    this.data.activityLogs.push({
      id: `act_${crypto.randomBytes(6).toString('hex')}`,
      tripId: exp.tripId,
      userId: exp.createdByUserId,
      userName,
      actionType: 'delete_expense',
      description: `Deleted "${exp.title}"`,
      createdAt: new Date().toISOString(),
    });

    this.save();
    return true;
  }

  // --- Settlements ---
  listSettlements(tripId: string): DbSettlement[] {
    return this.data.settlements.filter((s) => s.tripId === tripId);
  }

  createSettlement(
    tripId: string,
    fromParticipantId: string,
    toParticipantId: string,
    amountPaise: number,
    note?: string,
    isCompleted: boolean = true,
    userName?: string
  ): DbSettlement {
    const now = new Date().toISOString();
    const settlement: DbSettlement = {
      id: `settle_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      fromParticipantId,
      toParticipantId,
      amountPaise,
      isCompleted,
      completedAt: isCompleted ? now : undefined,
      note,
      createdAt: now,
    };

    this.data.settlements.push(settlement);

    const fromP = this.data.participants.find((p) => p.id === fromParticipantId);
    const toP = this.data.participants.find((p) => p.id === toParticipantId);

    if (userName && fromP && toP) {
      this.data.activityLogs.push({
        id: `act_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        userId: fromP.userId || 'system',
        userName,
        actionType: 'settlement',
        description: `Settled ₹${(amountPaise / 100).toLocaleString('en-IN')} from ${fromP.name} to ${toP.name}`,
        createdAt: now,
      });
    }

    this.save();
    return settlement;
  }

  deleteSettlement(id: string): boolean {
    const len = this.data.settlements.length;
    this.data.settlements = this.data.settlements.filter((s) => s.id !== id);
    if (this.data.settlements.length === len) return false;
    this.save();
    return true;
  }

  // --- Activity Logs ---
  listActivityLogs(tripId: string): DbActivityLog[] {
    return this.data.activityLogs
      .filter((a) => a.tripId === tripId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getAllActivityLogs(userId: string): DbActivityLog[] {
    const userTripIds = new Set(this.listTrips(userId).map((t) => t.id));
    return this.data.activityLogs
      .filter((a) => userTripIds.has(a.tripId))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 15);
  }

  // --- Participant UPI ---
  updateParticipantUpi(participantId: string, upiId: string): DbParticipant | null {
    const part = this.data.participants.find((p) => p.id === participantId);
    if (!part) return null;
    part.upiId = upiId.trim() || null;
    this.save();
    return part;
  }

  // --- Packing Items ---
  seedDefaultPackingItems(): void {
    const tripId = 'trip_goa_2026';
    const now = new Date().toISOString();
    const rahulP = this.data.participants.find((p) => p.name === 'Rahul');
    const avyaktP = this.data.participants.find((p) => p.name === 'Avyakt');
    const karanP = this.data.participants.find((p) => p.name === 'Karan');

    this.data.packingItems.push(
      {
        id: `pack_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        title: 'Car Aux Cable & Fast Multi-Charger',
        category: 'electronics',
        assignedToParticipantId: karanP?.id || null,
        isPacked: true,
        createdAt: now,
      },
      {
        id: `pack_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        title: 'Emergency Medical Kit & Bandages',
        category: 'medical',
        assignedToParticipantId: avyaktP?.id || null,
        isPacked: true,
        createdAt: now,
      },
      {
        id: `pack_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        title: 'Waterproof Bluetooth Party Speaker',
        category: 'electronics',
        assignedToParticipantId: rahulP?.id || null,
        isPacked: false,
        createdAt: now,
      },
      {
        id: `pack_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        title: 'High SPF Sunscreen & Aloe Gel',
        category: 'essentials',
        assignedToParticipantId: null,
        isPacked: true,
        createdAt: now,
      },
      {
        id: `pack_${crypto.randomBytes(6).toString('hex')}`,
        tripId,
        title: 'UNO Cards & Board Games',
        category: 'entertainment',
        assignedToParticipantId: null,
        isPacked: false,
        createdAt: now,
      }
    );
  }

  listPackingItems(tripId: string): DbPackingItem[] {
    if (!this.data.packingItems) this.data.packingItems = [];
    return this.data.packingItems
      .filter((p) => p.tripId === tripId)
      .sort((a, b) => (a.isPacked === b.isPacked ? 0 : a.isPacked ? 1 : -1));
  }

  createPackingItem(
    tripId: string,
    title: string,
    category: DbPackingItem['category'],
    assignedToParticipantId?: string
  ): DbPackingItem {
    if (!this.data.packingItems) this.data.packingItems = [];
    const item: DbPackingItem = {
      id: `pack_${crypto.randomBytes(6).toString('hex')}`,
      tripId,
      title: title.trim(),
      category: category || 'essentials',
      assignedToParticipantId: assignedToParticipantId || null,
      isPacked: false,
      createdAt: new Date().toISOString(),
    };
    this.data.packingItems.push(item);
    this.save();
    return item;
  }

  togglePackingItem(itemId: string): DbPackingItem | null {
    if (!this.data.packingItems) this.data.packingItems = [];
    const item = this.data.packingItems.find((p) => p.id === itemId);
    if (!item) return null;
    item.isPacked = !item.isPacked;
    this.save();
    return item;
  }

  deletePackingItem(itemId: string): boolean {
    if (!this.data.packingItems) this.data.packingItems = [];
    const len = this.data.packingItems.length;
    this.data.packingItems = this.data.packingItems.filter((p) => p.id !== itemId);
    if (this.data.packingItems.length === len) return false;
    this.save();
    return true;
  }

  addPresetPackingItems(
    tripId: string,
    presetType: 'roadtrip' | 'beach' | 'essentials'
  ): DbPackingItem[] {
    if (!this.data.packingItems) this.data.packingItems = [];
    const now = new Date().toISOString();

    const presetsMap: Record<string, { title: string; category: DbPackingItem['category'] }[]> = {
      roadtrip: [
        { title: 'Tire Pressure Gauge & Jumper Cables', category: 'essentials' },
        { title: 'Power Bank (20,000mAh)', category: 'electronics' },
        { title: 'Highway Snacks & Energy Drinks', category: 'essentials' },
        { title: 'Car Sunshades & Cushions', category: 'clothing' },
      ],
      beach: [
        { title: 'Beach Towels & Mats', category: 'essentials' },
        { title: 'UV Sunglasses & Caps', category: 'clothing' },
        { title: 'Waterproof Phone Pouches', category: 'electronics' },
        { title: 'Frisbee & Beach Ball', category: 'entertainment' },
      ],
      essentials: [
        { title: 'First Aid Kit & Motion Sickness Pills', category: 'medical' },
        { title: 'Sanitizer & Wet Wipes', category: 'essentials' },
        { title: 'Universal Charging Adapter', category: 'electronics' },
        { title: 'Cash in Small Denominations', category: 'essentials' },
      ],
    };

    const toAdd = presetsMap[presetType] || presetsMap.essentials;
    const added: DbPackingItem[] = [];

    toAdd.forEach((preset) => {
      // Don't add duplicate titles
      const exists = this.data.packingItems.some(
        (p) => p.tripId === tripId && p.title.toLowerCase() === preset.title.toLowerCase()
      );
      if (!exists) {
        const item: DbPackingItem = {
          id: `pack_${crypto.randomBytes(6).toString('hex')}`,
          tripId,
          title: preset.title,
          category: preset.category,
          assignedToParticipantId: null,
          isPacked: false,
          createdAt: now,
        };
        this.data.packingItems.push(item);
        added.push(item);
      }
    });

    this.save();
    return added;
  }

  createPaymentOrder(order: DbPaymentOrder): DbPaymentOrder {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    this.data.paymentOrders.push(order);
    this.save();
    return order;
  }

  findPaymentOrderByOrderId(orderId: string): DbPaymentOrder | undefined {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    return this.data.paymentOrders.find(
      (p) => p.razorpayOrderId === orderId || p.id === orderId
    );
  }

  isOrderFulfilled(orderId: string): boolean {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    const order = this.data.paymentOrders.find(
      (p) =>
        (p.razorpayOrderId === orderId || p.id === orderId) &&
        p.status === 'paid' &&
        !!p.tripId
    );
    return !!order;
  }

  markPaymentOrderFulfilled(orderId: string, paymentId: string, tripId: string): boolean {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    let order = this.data.paymentOrders.find(
      (p) => p.razorpayOrderId === orderId || p.id === orderId
    );
    const now = new Date().toISOString();
    if (order) {
      order.status = 'paid';
      order.razorpayPaymentId = paymentId;
      order.tripId = tripId;
      order.paidAt = now;
    } else {
      order = {
        id: orderId,
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        amountPaise: 1000,
        currency: 'INR',
        userId: '',
        status: 'paid',
        tripId,
        createdAt: now,
        paidAt: now,
      };
      this.data.paymentOrders.push(order);
    }
    this.save();
    return true;
  }

  isUtrUsed(utr: string): boolean {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    const cleanUtr = utr.trim().toLowerCase();
    return this.data.paymentOrders.some(
      (p) =>
        p.status === 'paid' &&
        !!p.tripId &&
        ((p.razorpayPaymentId && p.razorpayPaymentId.toLowerCase() === cleanUtr) ||
          p.id.toLowerCase() === cleanUtr ||
          p.razorpayOrderId.toLowerCase() === `upi_${cleanUtr}`)
    );
  }

  recordUpiPayment(utr: string, userId: string, tripId: string, amountPaise: number = 1000): DbPaymentOrder {
    if (!this.data.paymentOrders) this.data.paymentOrders = [];
    const cleanUtr = utr.trim();
    const now = new Date().toISOString();
    const order: DbPaymentOrder = {
      id: `upi_${cleanUtr}`,
      razorpayOrderId: `upi_${cleanUtr}`,
      razorpayPaymentId: cleanUtr,
      amountPaise,
      currency: 'INR',
      userId,
      status: 'paid',
      tripId,
      createdAt: now,
      paidAt: now,
    };
    this.data.paymentOrders.push(order);
    this.save();
    return order;
  }
}

export const db = new Database();
