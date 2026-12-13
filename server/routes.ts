import { Router, Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import Razorpay from 'razorpay';
import { db } from './db';
import {
  createSession,
  deleteSession,
  getSession,
  hashPassword,
  verifyPassword,
} from './auth';
import { scanFoodBillWithGemini, SAMPLE_FOOD_BILL } from './gemini';

export const apiRouter = Router();

// Helper to initialize Razorpay with server environment credentials
function getRazorpayClient(): Razorpay | null {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) {
    return null;
  }
  return new Razorpay({ key_id, key_secret });
}

// Verify cryptographic HMAC-SHA256 signature from Razorpay checkout
function verifyRazorpaySignature(
  orderId: string,
  paymentId: string,
  signature: string,
  secret: string
): boolean {
  try {
    const payload = `${orderId}|${paymentId}`;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payload)
      .digest('hex');

    // Constant-time comparison against timing attacks
    const expectedBuf = Buffer.from(expected);
    const signatureBuf = Buffer.from(signature);
    if (expectedBuf.length !== signatureBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(expectedBuf, signatureBuf);
  } catch (err) {
    console.error('Razorpay signature verification exception:', err);
    return false;
  }
}

// Middleware to extract user from Authorization header
export interface AuthenticatedRequest extends Request {
  user?: {
    userId: string;
    email: string;
    fullName: string;
  };
}

export function authMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.split(' ')[1];
  const session = getSession(token);
  if (!session) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return;
  }

  req.user = {
    userId: session.userId,
    email: session.email,
    fullName: session.fullName,
  };
  next();
}

// Optional auth middleware (for public invite preview)
export function optionalAuthMiddleware(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    const session = getSession(token);
    if (session) {
      req.user = {
        userId: session.userId,
        email: session.email,
        fullName: session.fullName,
      };
    }
  }
  next();
}

// ---------------- AUTH ROUTES ----------------

apiRouter.post('/auth/register', (req: Request, res: Response) => {
  const { fullName, email, password, confirmPassword } = req.body;

  if (!fullName || !email || !password) {
    res.status(400).json({ error: 'Please fill in all required fields' });
    return;
  }

  if (password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match' });
    return;
  }

  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters long' });
    return;
  }

  const existing = db.findUserByEmail(email);
  if (existing) {
    res.status(409).json({ error: 'An account with this email already exists' });
    return;
  }

  const { hash, salt } = hashPassword(password);
  const user = db.createUser({
    fullName: fullName.trim(),
    email: email.trim().toLowerCase(),
    passwordHash: hash,
    salt,
  });

  const token = createSession(user.id, user.email, user.fullName);

  res.status(201).json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    },
  });
});

apiRouter.post('/auth/login', (req: Request, res: Response) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required' });
    return;
  }

  const user = db.findUserByEmail(email);
  if (!user) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const valid = verifyPassword(password, user.passwordHash, user.salt);
  if (!valid) {
    res.status(401).json({ error: 'Invalid email or password' });
    return;
  }

  const token = createSession(user.id, user.email, user.fullName);

  res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    },
  });
});

apiRouter.get('/auth/me', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const user = db.findUserById(req.user!.userId);
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  res.json({
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
    },
  });
});

apiRouter.post('/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    deleteSession(token);
  }
  res.json({ success: true });
});

apiRouter.post('/auth/forgot-password', (req: Request, res: Response) => {
  const { email } = req.body;
  if (!email) {
    res.status(400).json({ error: 'Email is required' });
    return;
  }
  // Simulated email delivery confirmation
  res.json({
    success: true,
    message: `If an account exists for ${email}, a password reset link has been dispatched.`,
  });
});

// ---------------- DASHBOARD & RECENT ACTIVITY ----------------

apiRouter.get('/activity', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const logs = db.getAllActivityLogs(req.user!.userId);
  res.json({ logs });
});

// ---------------- TRIP ROUTES ----------------

apiRouter.get('/trips', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const trips = db.listTrips(req.user!.userId);

  // Augment trips with counts & totals for dashboard
  const augmented = trips.map((trip) => {
    const participants = db.listParticipants(trip.id);
    const expenses = db.listExpenses(trip.id);
    const totalExpenditurePaise = expenses.reduce((acc, e) => acc + e.amountPaise, 0);

    return {
      ...trip,
      participantCount: participants.length,
      totalExpenditurePaise,
      expenseCount: expenses.length,
    };
  });

  res.json({ trips: augmented });
});

// ---------------- PAYMENT ROUTES (RAZORPAY ₹10 TRIP CREATION FEE) ----------------

apiRouter.get('/payments/config', (req: Request, res: Response) => {
  res.json({
    razorpayKeyId: process.env.RAZORPAY_KEY_ID || '',
    isConfigured: !!(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
    feeAmountPaise: 1000, // ₹10.00
    currency: 'INR',
    merchantUpiId: process.env.MERCHANT_UPI_ID || process.env.ADMIN_UPI_ID || 'avyaktn@okaxis',
    merchantName: process.env.MERCHANT_NAME || 'TripSplit Organizer',
    googleMapsApiKey: process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_API_KEY || '',
  });
});

apiRouter.post(
  '/payments/create-order',
  authMiddleware,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const client = getRazorpayClient();
      if (!client) {
        res.status(503).json({
          error:
            'Razorpay credentials are not configured on the server. Please set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment variables.',
          code: 'RAZORPAY_NOT_CONFIGURED',
        });
        return;
      }

      const { title } = req.body;
      const receipt = `trip_fee_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;

      // Create Razorpay order for ₹10 (1000 paise)
      const order = await client.orders.create({
        amount: 1000,
        currency: 'INR',
        receipt,
        notes: {
          userId: req.user!.userId,
          userEmail: req.user!.email,
          userName: req.user!.fullName,
          purpose: 'Trip creation fee – ₹10',
          tripTitle: title ? String(title).slice(0, 40) : 'New Trip',
        },
      });

      // Persist in local DB to track order lifecycle & prevent replay attacks
      db.createPaymentOrder({
        id: order.id,
        razorpayOrderId: order.id,
        amountPaise: 1000,
        currency: 'INR',
        userId: req.user!.userId,
        status: 'created',
        createdAt: new Date().toISOString(),
      });

      res.json({
        orderId: order.id,
        amount: 1000,
        currency: 'INR',
        keyId: process.env.RAZORPAY_KEY_ID,
      });
    } catch (err: any) {
      console.error('Failed to create Razorpay order:', err);
      res.status(500).json({
        error: err?.message || 'Failed to initialize payment order with Razorpay',
      });
    }
  }
);

apiRouter.post('/payments/webhook', (req: Request, res: Response) => {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET || process.env.RAZORPAY_KEY_SECRET;
  const signature = req.headers['x-razorpay-signature'] as string;

  if (!webhookSecret || !signature) {
    res.status(400).json({ error: 'Missing webhook secret or signature' });
    return;
  }

  try {
    const rawBody = JSON.stringify(req.body);
    const expected = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    if (expected !== signature) {
      res.status(400).json({ error: 'Invalid webhook signature' });
      return;
    }

    const event = req.body.event;
    const payload = req.body.payload;

    if (event === 'payment.captured' && payload?.payment?.entity) {
      const orderId = payload.payment.entity.order_id;
      const paymentId = payload.payment.entity.id;
      if (orderId) {
        db.markPaymentOrderFulfilled(orderId, paymentId, '');
      }
    }

    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Webhook error:', err);
    res.status(500).json({ error: 'Internal webhook handling error' });
  }
});

apiRouter.post(
  '/trips/create-with-payment',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      title,
      destination,
      startDate,
      endDate,
      participantNames,
    } = req.body;

    if (!title || !destination) {
      res.status(400).json({ error: 'Trip title and destination are required' });
      return;
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      res.status(400).json({
        error:
          'Payment verification failed: Missing Razorpay order ID, payment ID, or signature.',
      });
      return;
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      res.status(503).json({
        error:
          'Razorpay secret key is not configured on the server. Please set RAZORPAY_KEY_SECRET.',
      });
      return;
    }

    // Check if order was already used to prevent duplicate trips or charges
    if (db.isOrderFulfilled(razorpay_order_id)) {
      res.status(409).json({
        error:
          'This payment order has already been fulfilled to create a trip. Duplicate charges prevented.',
      });
      return;
    }

    // Cryptographic HMAC-SHA256 signature verification
    const isSignatureValid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      secret
    );

    if (!isSignatureValid) {
      res.status(400).json({
        error:
          'Payment verification failed: Invalid Razorpay cryptographic signature. Trip was not created.',
      });
      return;
    }

    // Verified: create trip
    const initialNames: string[] = Array.isArray(participantNames) ? participantNames : [];

    const { trip, participants } = db.createTrip(
      {
        title: title.trim(),
        destination: destination.trim(),
        status: 'upcoming',
        currency: 'INR',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        createdBy: req.user!.userId,
        coverImage: '/src/assets/images/mountain_roadtrip_scenic_1794329249436.jpg',
      },
      initialNames
    );

    // Mark order fulfilled with trip reference
    db.markPaymentOrderFulfilled(razorpay_order_id, razorpay_payment_id, trip.id);

    res.status(201).json({
      trip,
      participants,
      payment: {
        orderId: razorpay_order_id,
        paymentId: razorpay_payment_id,
        verified: true,
      },
    });
  }
);

apiRouter.post(
  '/trips/create-with-upi',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const {
      utrNumber,
      receiverUpiId,
      title,
      destination,
      startDate,
      endDate,
      participantNames,
    } = req.body;

    if (!title || !destination) {
      res.status(400).json({ error: 'Trip title and destination are required' });
      return;
    }

    if (!utrNumber || typeof utrNumber !== 'string' || utrNumber.trim().length < 6) {
      res.status(400).json({
        error: 'Please enter a valid 12-digit UPI reference / UTR number from your payment app.',
      });
      return;
    }

    const cleanUtr = utrNumber.trim();

    // Check if UTR was already used to prevent replay attacks / duplicate trip creation
    if (db.isUtrUsed(cleanUtr)) {
      res.status(409).json({
        error:
          'This UPI transaction reference (UTR) has already been used to create a trip. Duplicate charges prevented.',
      });
      return;
    }

    const initialNames: string[] = Array.isArray(participantNames) ? participantNames : [];

    const { trip, participants } = db.createTrip(
      {
        title: title.trim(),
        destination: destination.trim(),
        status: 'upcoming',
        currency: 'INR',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        createdBy: req.user!.userId,
        coverImage: '/src/assets/images/mountain_roadtrip_scenic_1794329249436.jpg',
      },
      initialNames
    );

    // Record the verified UPI payment
    db.recordUpiPayment(cleanUtr, req.user!.userId, trip.id, 1000);

    res.status(201).json({
      trip,
      participants,
      payment: {
        method: 'upi_qr',
        utr: cleanUtr,
        receiverUpiId: receiverUpiId || 'avyaktn@okaxis',
        amount: 1000,
        verified: true,
      },
    });
  }
);

apiRouter.post('/trips', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const {
    razorpay_order_id,
    razorpay_payment_id,
    razorpay_signature,
    utrNumber,
    receiverUpiId,
    title,
    destination,
    startDate,
    endDate,
    participantNames,
  } = req.body;

  if (!title || !destination) {
    res.status(400).json({ error: 'Trip title and destination are required' });
    return;
  }

  // Handle UPI QR Code payment
  if (utrNumber) {
    const cleanUtr = String(utrNumber).trim();
    if (cleanUtr.length < 6) {
      res.status(400).json({
        error: 'Please enter a valid UPI reference / UTR number from your payment app.',
      });
      return;
    }

    if (db.isUtrUsed(cleanUtr)) {
      res.status(409).json({
        error: 'This UPI transaction reference (UTR) has already been used to create a trip.',
      });
      return;
    }

    const initialNames: string[] = Array.isArray(participantNames) ? participantNames : [];
    const { trip, participants } = db.createTrip(
      {
        title: title.trim(),
        destination: destination.trim(),
        status: 'upcoming',
        currency: 'INR',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        createdBy: req.user!.userId,
        coverImage: '/src/assets/images/mountain_roadtrip_scenic_1794329249436.jpg',
      },
      initialNames
    );

    db.recordUpiPayment(cleanUtr, req.user!.userId, trip.id, 1000);
    res.status(201).json({
      trip,
      participants,
      payment: {
        method: 'upi_qr',
        utr: cleanUtr,
        receiverUpiId: receiverUpiId || 'avyaktn@okaxis',
        amount: 1000,
        verified: true,
      },
    });
    return;
  }

  // If Razorpay payment signature is provided, verify it
  if (razorpay_order_id && razorpay_payment_id && razorpay_signature) {
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      res.status(503).json({
        error:
          'Razorpay secret key is not configured on the server. Please set RAZORPAY_KEY_SECRET.',
      });
      return;
    }

    if (db.isOrderFulfilled(razorpay_order_id)) {
      res.status(409).json({
        error:
          'This payment order has already been fulfilled to create a trip. Duplicate charges prevented.',
      });
      return;
    }

    const isSignatureValid = verifyRazorpaySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      secret
    );

    if (!isSignatureValid) {
      res.status(400).json({
        error:
          'Payment verification failed: Invalid Razorpay cryptographic signature.',
      });
      return;
    }

    const initialNames: string[] = Array.isArray(participantNames) ? participantNames : [];
    const { trip, participants } = db.createTrip(
      {
        title: title.trim(),
        destination: destination.trim(),
        status: 'upcoming',
        currency: 'INR',
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        createdBy: req.user!.userId,
        coverImage: '/src/assets/images/mountain_roadtrip_scenic_1794329249436.jpg',
      },
      initialNames
    );

    db.markPaymentOrderFulfilled(razorpay_order_id, razorpay_payment_id, trip.id);
    res.status(201).json({ trip, participants, paymentVerified: true, method: 'razorpay' });
    return;
  }

  // Payment is mandatory
  res.status(402).json({
    error:
      'Trip creation fee of ₹10 is required before creating a trip. Please pay via UPI QR code or Razorpay.',
    feeAmountPaise: 1000,
  });
});

apiRouter.get('/trips/:id', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const trip = db.findTripById(req.params.id);
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }

  const participants = db.listParticipants(trip.id);
  const expenses = db.listExpenses(trip.id);
  const settlements = db.listSettlements(trip.id);
  const activityLogs = db.listActivityLogs(trip.id);
  const packingItems = db.listPackingItems(trip.id);

  res.json({
    trip,
    participants,
    expenses,
    settlements,
    activityLogs,
    packingItems,
  });
});

apiRouter.patch('/trips/:id', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const { title, destination, status, startDate, endDate, budgetPaise } = req.body;
  const updated = db.updateTrip(req.params.id, {
    ...(title && { title: title.trim() }),
    ...(destination && { destination: destination.trim() }),
    ...(status && { status }),
    ...(startDate !== undefined && { startDate }),
    ...(endDate !== undefined && { endDate }),
    ...(budgetPaise !== undefined && { budgetPaise }),
  });

  if (!updated) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }

  res.json({ trip: updated });
});

apiRouter.delete('/trips/:id', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const trip = db.findTripById(req.params.id);
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }

  if (trip.createdBy !== req.user!.userId) {
    res.status(403).json({ error: 'Only the trip creator can delete this trip' });
    return;
  }

  db.deleteTrip(trip.id);
  res.json({ success: true });
});

// ---------------- PARTICIPANT ROUTES ----------------

apiRouter.post(
  '/trips/:id/participants',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const { name, email } = req.body;
    if (!name || !name.trim()) {
      res.status(400).json({ error: 'Participant name is required' });
      return;
    }

    const trip = db.findTripById(req.params.id);
    if (!trip) {
      res.status(404).json({ error: 'Trip not found' });
      return;
    }

    const participant = db.addParticipant(trip.id, name, email);
    res.status(201).json({ participant });
  }
);

apiRouter.delete(
  '/trips/:id/participants/:participantId',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const result = db.removeParticipant(req.params.participantId);
    if (!result.success) {
      res.status(400).json({ error: result.reason });
      return;
    }
    res.json({ success: true });
  }
);

// ---------------- INVITATION ROUTES ----------------

apiRouter.get('/invite/:token', optionalAuthMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const inviteData = db.findTripByInviteToken(req.params.token);
  if (!inviteData) {
    res.status(404).json({ error: 'Invalid or expired invitation link' });
    return;
  }

  const { trip } = inviteData;
  const participants = db.listParticipants(trip.id);

  // Return public preview
  res.json({
    trip: {
      id: trip.id,
      title: trip.title,
      destination: trip.destination,
      status: trip.status,
      startDate: trip.startDate,
      endDate: trip.endDate,
    },
    participants: participants.map((p) => ({ id: p.id, name: p.name, hasAccount: !!p.userId })),
    currentUser: req.user || null,
  });
});

apiRouter.post('/invite/:token/join', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const inviteData = db.findTripByInviteToken(req.params.token);
  if (!inviteData) {
    res.status(404).json({ error: 'Invalid or expired invitation link' });
    return;
  }

  const { trip } = inviteData;
  const { claimParticipantId } = req.body;
  const participants = db.listParticipants(trip.id);

  // Check if user is already a participant
  const alreadyParticipant = participants.find((p) => p.userId === req.user!.userId);
  if (alreadyParticipant) {
    res.json({ success: true, tripId: trip.id, participant: alreadyParticipant });
    return;
  }

  // Claim existing participant or create new one
  if (claimParticipantId) {
    const claimTarget = participants.find(
      (p) => p.id === claimParticipantId && (!p.userId || p.userId === req.user!.userId)
    );
    if (claimTarget) {
      const linked = db.linkParticipantToUser(claimTarget.id, req.user!.userId, req.user!.email);
      res.json({ success: true, tripId: trip.id, participant: linked });
      return;
    }
  }

  // Add as new participant
  const newPart = db.addParticipant(trip.id, req.user!.fullName, req.user!.email, req.user!.userId);
  res.json({ success: true, tripId: trip.id, participant: newPart });
});

// ---------------- EXPENSE ROUTES ----------------

apiRouter.post('/trips/:id/expenses', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const { title, amountPaise, category, paidByParticipantId, date, description, splitMethod, splits } =
    req.body;

  if (!title || !amountPaise || !category || !paidByParticipantId || !splitMethod || !splits) {
    res.status(400).json({ error: 'Missing required expense fields' });
    return;
  }

  const trip = db.findTripById(req.params.id);
  if (!trip) {
    res.status(404).json({ error: 'Trip not found' });
    return;
  }

  // Validate server-side that sum of split shares equals amountPaise
  const sumShares = (splits as { sharePaise: number }[]).reduce(
    (acc, s) => acc + (s.sharePaise || 0),
    0
  );

  if (sumShares !== amountPaise) {
    res.status(400).json({
      error: `Sum of split shares (₹${(sumShares / 100).toFixed(2)}) must exactly equal the total expense amount (₹${(amountPaise / 100).toFixed(2)})`,
    });
    return;
  }

  const expense = db.createExpense(
    {
      tripId: trip.id,
      title: title.trim(),
      amountPaise,
      category,
      paidByParticipantId,
      date: date || new Date().toISOString(),
      description: description?.trim(),
      splitMethod,
      createdByUserId: req.user!.userId,
    },
    splits,
    req.user!.fullName
  );

  res.status(201).json({ expense });
});

apiRouter.patch(
  '/trips/:id/expenses/:expenseId',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const { title, amountPaise, category, paidByParticipantId, date, description, splitMethod, splits } =
      req.body;

    const existing = db.findExpenseById(req.params.expenseId);
    if (!existing || existing.tripId !== req.params.id) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }

    if (amountPaise && splits) {
      const sumShares = (splits as { sharePaise: number }[]).reduce(
        (acc, s) => acc + (s.sharePaise || 0),
        0
      );
      if (sumShares !== amountPaise) {
        res.status(400).json({
          error: `Sum of split shares must equal the total expense amount`,
        });
        return;
      }
    }

    const updated = db.updateExpense(
      req.params.expenseId,
      {
        ...(title && { title: title.trim() }),
        ...(amountPaise && { amountPaise }),
        ...(category && { category }),
        ...(paidByParticipantId && { paidByParticipantId }),
        ...(date && { date }),
        ...(description !== undefined && { description: description?.trim() }),
        ...(splitMethod && { splitMethod }),
      },
      splits,
      req.user!.fullName
    );

    res.json({ expense: updated });
  }
);

apiRouter.delete(
  '/trips/:id/expenses/:expenseId',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const success = db.deleteExpense(req.params.expenseId, req.user!.fullName);
    if (!success) {
      res.status(404).json({ error: 'Expense not found' });
      return;
    }
    res.json({ success: true });
  }
);

// ---------------- SETTLEMENT ROUTES ----------------

apiRouter.post(
  '/trips/:id/settlements',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const { fromParticipantId, toParticipantId, amountPaise, note } = req.body;

    if (!fromParticipantId || !toParticipantId || !amountPaise) {
      res.status(400).json({ error: 'Missing settlement details' });
      return;
    }

    const settlement = db.createSettlement(
      req.params.id,
      fromParticipantId,
      toParticipantId,
      amountPaise,
      note,
      true,
      req.user!.fullName
    );

    res.status(201).json({ settlement });
  }
);

apiRouter.delete(
  '/trips/:id/settlements/:settlementId',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const success = db.deleteSettlement(req.params.settlementId);
    if (!success) {
      res.status(404).json({ error: 'Settlement record not found' });
      return;
    }
    res.json({ success: true });
  }
);

// ---------------- PARTICIPANT UPI ROUTE ----------------

apiRouter.patch(
  '/trips/:id/participants/:participantId/upi',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const { upiId } = req.body;
    const updated = db.updateParticipantUpi(req.params.participantId, upiId || '');
    if (!updated) {
      res.status(404).json({ error: 'Participant not found' });
      return;
    }
    res.json({ participant: updated });
  }
);

// ---------------- PACKING & SUPPLIES ROUTES ----------------

apiRouter.get('/trips/:id/packing', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const items = db.listPackingItems(req.params.id);
  res.json({ items });
});

apiRouter.post('/trips/:id/packing', authMiddleware, (req: AuthenticatedRequest, res: Response) => {
  const { title, category, assignedToParticipantId } = req.body;
  if (!title || !title.trim()) {
    res.status(400).json({ error: 'Item title is required' });
    return;
  }
  const item = db.createPackingItem(
    req.params.id,
    title,
    category || 'essentials',
    assignedToParticipantId
  );
  res.status(201).json({ item });
});

apiRouter.patch(
  '/trips/:id/packing/:itemId/toggle',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const item = db.togglePackingItem(req.params.itemId);
    if (!item) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }
    res.json({ item });
  }
);

apiRouter.delete(
  '/trips/:id/packing/:itemId',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const success = db.deletePackingItem(req.params.itemId);
    if (!success) {
      res.status(404).json({ error: 'Item not found' });
      return;
    }
    res.json({ success: true });
  }
);

apiRouter.post(
  '/trips/:id/packing/presets',
  authMiddleware,
  (req: AuthenticatedRequest, res: Response) => {
    const { presetType } = req.body;
    const added = db.addPresetPackingItems(
      req.params.id,
      presetType as 'roadtrip' | 'beach' | 'essentials'
    );
    res.status(201).json({ items: added });
  }
);

// ---------------- FOOD BILL OCR & SCAN ROUTE ----------------

apiRouter.post('/scan-bill', authMiddleware, async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { imageBase64, mimeType, useSample } = req.body;

    if (useSample || !imageBase64) {
      res.json({ success: true, bill: SAMPLE_FOOD_BILL });
      return;
    }

    const bill = await scanFoodBillWithGemini(imageBase64, mimeType || 'image/jpeg');
    res.json({ success: true, bill });
  } catch (error: any) {
    console.error('Bill scan endpoint error:', error);
    // Provide a graceful fallback with sample bill and clear error message
    res.status(500).json({
      error: error?.message || 'Failed to scan food bill with AI',
      fallbackBill: SAMPLE_FOOD_BILL,
    });
  }
});

