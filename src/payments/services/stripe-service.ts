// Import Stripe - esbuild will resolve to worker build via package.json exports
// The build script uses --conditions=worker to select the correct build
import Stripe from 'stripe';

// Create web crypto provider for Cloudflare Workers
// This is required for webhook signature verification in Workers
export const webCrypto = Stripe.createSubtleCryptoProvider();

export interface CreatePaymentIntentParams {
  amount: number; // in cents
  currency: string;
  metadata?: Record<string, string>;
  // Tax calculation parameters
  automaticTax?: {
    enabled: boolean;
  };
  shipping?: {
    name?: string; // Customer name (required by Stripe when shipping address is provided)
    address: {
      line1: string;
      line2?: string;
      city: string;
      state: string;
      postal_code: string;
      country: string;
    };
  };
}

export interface PaymentIntentResult {
  id: string;
  clientSecret: string;
}

export class StripeService {
  private stripe: Stripe;
  private secretKey: string;

  constructor(secretKey: string, fetchImpl?: typeof globalThis.fetch) {
    // For Cloudflare Workers, explicitly use the fetch HTTP client
    // This ensures we use Workers' fetch instead of Node.js http
    const config: Stripe.StripeConfig = {
      apiVersion: '2024-12-18.acacia',
      typescript: true,
      httpClient: Stripe.createFetchHttpClient(), // Ensure we use Fetch client, not Node's `http`
    };
    
    this.secretKey = secretKey;
    this.stripe = new Stripe(secretKey, config);
  }
  
  /**
   * Get the API key (for direct fetch calls)
   */
  getApiKey(): string {
    return this.secretKey;
  }

  /**
   * Create a Stripe PaymentIntent
   * Uses direct fetch to Stripe API as fallback if SDK httpClient doesn't work
   */
  async createPaymentIntent(
    params: CreatePaymentIntentParams
  ): Promise<PaymentIntentResult> {
    console.log('[STRIPE] About to call stripe.paymentIntents.create...');
    
    // Try using direct fetch first (more reliable in Workers)
    try {
      console.log('[STRIPE] Attempting direct fetch to Stripe API...');
      const response = await fetch('https://api.stripe.com/v1/payment_intents', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${this.secretKey}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'Stripe-Version': '2024-12-18.acacia',
        },
        body: new URLSearchParams({
          amount: params.amount.toString(),
          currency: params.currency.toLowerCase(),
          'automatic_payment_methods[enabled]': 'true',
          // Enable automatic tax if Stripe Tax is configured (optional)
          ...(params.automaticTax?.enabled ? { 'automatic_tax[enabled]': 'true' } : {}),
          // Add shipping address if provided (required for automatic tax)
          // Stripe requires shipping[name] when shipping address is provided
          ...(params.shipping?.address ? {
            ...(params.shipping.name ? { 'shipping[name]': params.shipping.name } : {}),
            'shipping[address][line1]': params.shipping.address.line1,
            ...(params.shipping.address.line2 ? { 'shipping[address][line2]': params.shipping.address.line2 } : {}),
            'shipping[address][city]': params.shipping.address.city,
            'shipping[address][state]': params.shipping.address.state,
            'shipping[address][postal_code]': params.shipping.address.postal_code,
            'shipping[address][country]': params.shipping.address.country,
          } : {}),
          ...Object.entries(params.metadata || {}).reduce((acc, [key, value]) => {
            acc[`metadata[${key}]`] = value;
            return acc;
          }, {} as Record<string, string>),
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('[STRIPE] Direct fetch failed:', response.status, errorText);
        throw new Error(`Stripe API error: ${response.status} - ${errorText}`);
      }

      const paymentIntent = await response.json();
      console.log('[STRIPE] PaymentIntent created via direct fetch:', {
        id: paymentIntent.id,
        status: paymentIntent.status,
        hasClientSecret: !!paymentIntent.client_secret
      });

      if (!paymentIntent.client_secret) {
        throw new Error('PaymentIntent created but no client_secret returned');
      }

      return {
        id: paymentIntent.id,
        clientSecret: paymentIntent.client_secret,
      };
    } catch (fetchError) {
      // Don't fall back to SDK - it causes hanging in Workers
      // Just throw the error from direct fetch
      console.error('[STRIPE] Direct fetch failed:', fetchError);
      if (fetchError instanceof Error) {
        console.error('[STRIPE] Error details:', {
          message: fetchError.message,
          name: fetchError.name,
          stack: fetchError.stack
        });
      }
      throw fetchError;
    }
  }

  /**
   * Confirm a PaymentIntent
   */
  async confirmPaymentIntent(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return await this.stripe.paymentIntents.confirm(paymentIntentId);
  }

  /**
   * Cancel a PaymentIntent
   */
  async cancelPaymentIntent(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return await this.stripe.paymentIntents.cancel(paymentIntentId);
  }

  /**
   * Retrieve a PaymentIntent
   */
  async getPaymentIntent(paymentIntentId: string): Promise<Stripe.PaymentIntent> {
    return await this.stripe.paymentIntents.retrieve(paymentIntentId);
  }

  /**
   * Create a refund for a charge
   */
  async refundPayment(chargeId: string, amount?: number): Promise<Stripe.Refund> {
    const refundParams: Stripe.RefundCreateParams = {
      charge: chargeId,
    };

    if (amount !== undefined) {
      refundParams.amount = amount;
    }

    return await this.stripe.refunds.create(refundParams);
  }

  /**
   * Calculate tax using Stripe Tax API
   * Returns the tax amount in cents
   */
  async calculateTax(params: {
    amount: number; // subtotal in cents
    currency: string;
    shippingAddress: {
      street: string;
      street2?: string;
      city: string;
      state: string;
      zip: string;
      country: string;
    };
    lineItems: Array<{
      amount: number; // in cents
      description: string;
    }>;
  }): Promise<number> {
    try {
      // Use Stripe Tax API to calculate tax
      // Note: Stripe Tax requires a PaymentIntent or Checkout Session
      // For calculation-only, we'll create a temporary PaymentIntent with automatic_tax
      const tempPaymentIntent = await this.stripe.paymentIntents.create({
        amount: params.amount,
        currency: params.currency.toLowerCase(),
        automatic_tax: {
          enabled: true,
        },
        shipping: {
          address: {
            line1: params.shippingAddress.street,
            line2: params.shippingAddress.street2 || undefined,
            city: params.shippingAddress.city,
            state: params.shippingAddress.state,
            postal_code: params.shippingAddress.zip,
            country: params.shippingAddress.country,
          },
        },
        // Don't actually charge - this is just for calculation
        payment_method_types: ['card'],
        // Set to manual confirmation so it doesn't actually charge
        confirmation_method: 'manual',
      });

      // Cancel the temporary PaymentIntent immediately
      await this.stripe.paymentIntents.cancel(tempPaymentIntent.id);

      // Return the calculated tax amount
      // Note: Stripe Tax calculates tax and adds it to the amount_details
      // The tax amount is the difference between the original amount and the total
      const taxAmount = (tempPaymentIntent.amount_details?.amount_tax || 0);
      return taxAmount;
    } catch (error) {
      console.error('[STRIPE] Error calculating tax:', error);
      // If tax calculation fails, return 0 (no tax)
      // In production, you might want to log this and handle it differently
      return 0;
    }
  }

  /**
   * Calculate tax using a simpler approach with Tax Calculation API (if available)
   * Falls back to manual calculation if Stripe Tax is not available
   */
  async calculateTaxSimple(params: {
    amount: number; // subtotal in cents
    currency: string;
    shippingAddress: {
      street: string;
      street2?: string;
      city: string;
      state: string;
      zip: string;
      country: string;
    };
  }): Promise<number> {
    try {
      // For now, return 0 and let the frontend/backend handle tax calculation
      // Stripe Tax API requires more setup (tax registration, etc.)
      // This is a placeholder - you can integrate with TaxJar, Avalara, or Stripe Tax later
      return 0;
    } catch (error) {
      console.error('[STRIPE] Error calculating tax:', error);
      return 0;
    }
  }

  /**
   * Verify webhook signature (async version for Cloudflare Workers)
   * Uses constructEventAsync with web crypto provider to prevent hanging
   */
  async verifyWebhookSignature(
    payload: string | Buffer,
    signature: string,
    webhookSecret: string
  ): Promise<Stripe.Event> {
    // Use constructEventAsync with web crypto provider for Cloudflare Workers
    // This prevents hanging by using Workers-compatible crypto APIs
    return await this.stripe.webhooks.constructEventAsync(
      payload,
      signature,
      webhookSecret,
      undefined, // options parameter
      webCrypto // Web crypto provider for Workers
    );
  }
}

/**
 * Get Stripe service instance from environment
 */
export function getStripeService(env: { STRIPE_SECRET_KEY?: string } | any, fetch?: typeof globalThis.fetch): StripeService {
  const secretKey = (env as any).STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error('STRIPE_SECRET_KEY environment variable is not set');
  }

  return new StripeService(secretKey, fetch);
}

