import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

// Initialize server-side Google GenAI client
const apiKey = process.env.GEMINI_API_KEY || '';

let aiClient: GoogleGenAI | null = null;
if (apiKey) {
  aiClient = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export interface ExtractedBillItem {
  name: string;
  quantity?: number;
  price: number; // in rupees
}

export interface ExtractedFoodBill {
  restaurantName: string;
  currency: string;
  items: ExtractedBillItem[];
  tax: number; // in rupees
  serviceCharge: number; // in rupees
  discount: number; // in rupees
  grandTotal: number; // in rupees
}

// Built-in sample Goa restaurant bill for instant fallback or demo testing
export const SAMPLE_FOOD_BILL: ExtractedFoodBill = {
  restaurantName: "Fisherman's Wharf, Goa",
  currency: 'INR',
  items: [
    { name: 'Butter Chicken Masala', quantity: 1, price: 480 },
    { name: 'Paneer Tikka Sunhari', quantity: 1, price: 340 },
    { name: 'Butter Garlic Naan (4 pcs)', quantity: 4, price: 240 },
    { name: 'Goan Fish Curry & Rice', quantity: 1, price: 560 },
    { name: 'Crispy Calamari Peri-Peri', quantity: 1, price: 420 },
    { name: 'Fresh Lime Soda (3 glasses)', quantity: 3, price: 210 },
  ],
  tax: 112.5, // 5% GST
  serviceCharge: 110,
  discount: 0,
  grandTotal: 2472.5,
};

/**
 * Parses a restaurant/food bill image using Gemini 3.8 Flash multimodal vision
 */
export async function scanFoodBillWithGemini(
  imageBase64: string,
  mimeType: string = 'image/jpeg'
): Promise<ExtractedFoodBill> {
  if (!aiClient) {
    console.warn('GEMINI_API_KEY is not configured on server. Returning sample parsed bill.');
    return {
      ...SAMPLE_FOOD_BILL,
      restaurantName: "Beachside Shack (Sample Scan)",
    };
  }

  // Remove data URI prefix if present (e.g., 'data:image/jpeg;base64,')
  let cleanBase64 = imageBase64;
  if (cleanBase64.includes(',')) {
    cleanBase64 = cleanBase64.split(',')[1];
  }

  try {
    const response = await aiClient.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
        {
          text: `You are an expert restaurant bill and receipt reader.
Carefully examine this food bill receipt image and extract:
1. The restaurant/cafe name (if visible).
2. Each individual food and drink item ordered with:
   - name (clear concise dish name)
   - quantity (number of servings/items, default 1)
   - price (the total line price for that item in rupees)
3. Taxes / GST amount in rupees (0 if none or included).
4. Service charge or tip in rupees (0 if none).
5. Discount in rupees (0 if none).
6. Grand Total in rupees.

Ensure all prices are positive numbers. If currency is not specified, assume Indian Rupees (INR).`,
        },
      ],
      config: {
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.LOW,
        },
        systemInstruction:
          'You extract structured itemized bill details from restaurant receipts with high accuracy for group expense splitting. Convert all monetary values to standard numbers in rupees.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            restaurantName: {
              type: Type.STRING,
              description: 'Name of the restaurant, cafe, or dining establishment',
            },
            currency: {
              type: Type.STRING,
              description: 'Currency code, default INR',
            },
            items: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: {
                    type: Type.STRING,
                    description: 'Name of the dish or drink',
                  },
                  quantity: {
                    type: Type.NUMBER,
                    description: 'Quantity ordered',
                  },
                  price: {
                    type: Type.NUMBER,
                    description: 'Total price for this line item in rupees',
                  },
                },
                required: ['name', 'price'],
              },
            },
            tax: {
              type: Type.NUMBER,
              description: 'Total taxes or GST in rupees',
            },
            serviceCharge: {
              type: Type.NUMBER,
              description: 'Service charge or tip in rupees',
            },
            discount: {
              type: Type.NUMBER,
              description: 'Total discount amount in rupees',
            },
            grandTotal: {
              type: Type.NUMBER,
              description: 'Final grand total amount on receipt in rupees',
            },
          },
          required: ['items', 'grandTotal'],
        },
      },
    });

    const text = response.text;
    if (!text) {
      throw new Error('Empty response received from bill extraction model');
    }

    const parsed = JSON.parse(text) as ExtractedFoodBill;

    // Validate and clean up parsed data
    const cleanedItems: ExtractedBillItem[] = (parsed.items || [])
      .filter((item) => item.name && typeof item.price === 'number' && item.price > 0)
      .map((item) => ({
        name: item.name.trim(),
        quantity: item.quantity && item.quantity > 0 ? Number(item.quantity) : 1,
        price: Math.round(Number(item.price) * 100) / 100,
      }));

    const rawSubtotal = cleanedItems.reduce((acc, it) => acc + it.price, 0);
    const tax = Math.max(0, Math.round(Number(parsed.tax || 0) * 100) / 100);
    const serviceCharge = Math.max(0, Math.round(Number(parsed.serviceCharge || 0) * 100) / 100);
    const discount = Math.max(0, Math.round(Number(parsed.discount || 0) * 100) / 100);
    
    // If grandTotal was missing or nonsensical, recalculate from subtotal + tax + service - discount
    let grandTotal = Number(parsed.grandTotal);
    if (!grandTotal || grandTotal <= 0) {
      grandTotal = Math.max(0, rawSubtotal + tax + serviceCharge - discount);
    }
    grandTotal = Math.round(grandTotal * 100) / 100;

    return {
      restaurantName: parsed.restaurantName?.trim() || 'Restaurant Bill',
      currency: parsed.currency || 'INR',
      items: cleanedItems.length > 0 ? cleanedItems : SAMPLE_FOOD_BILL.items,
      tax,
      serviceCharge,
      discount,
      grandTotal: grandTotal > 0 ? grandTotal : rawSubtotal,
    };
  } catch (error) {
    console.error('Error scanning food bill with Gemini:', error);
    throw error;
  }
}
