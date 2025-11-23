import Stripe from 'stripe';

export interface CreatePaymentIntentParams {
  amount: number; // in cents
  currency: string;
  metadata?: Record<string, string>;
}

export interface PaymentIntentResult {
  id: string;
  clientSecret: string;
}

export class StripeService {
  private stripe: Stripe;

  constructor(secretKey: string, fetchImpl?: typeof globalThis.fetch) {
    const config: Stripe.StripeConfig = {
      apiVersion: '2024-12-18.acacia',
      typescript: true,
    };
    
    // For Cloudflare Workers, explicitly use the fetch implementation
    // According to Stripe docs, createFetchHttpClient() without args uses global fetch
    // This is the recommended approach for Cloudflare Workers
    if (typeof Stripe.createFetchHttpClient === 'function') {
      try {
        // Call createFetchHttpClient() without arguments - it uses global fetch in Workers
        config.httpClient = Stripe.createFetchHttpClient();
        console.log('[STRIPE] Using createFetchHttpClient() for Workers compatibility');
      } catch (error) {
        console.error('[STRIPE] Error creating fetch HTTP client:', error);
        // Continue without custom httpClient - Stripe SDK should auto-detect
      }
    } else {
      console.log('[STRIPE] createFetchHttpClient not available, using default');
    }
    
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
      console.error('[STRIPE] Direct fetch failed, falling back to SDK:', fetchError);
      
      // Fallback to SDK if direct fetch fails
      try {
        console.log('[STRIPE] Falling back to SDK method...');
        const paymentIntent = await this.stripe.paymentIntents.create({
          amount: params.amount,
          currency: params.currency.toLowerCase(),
          metadata: params.metadata || {},
          automatic_payment_methods: {
            enabled: true,
          },
        });
        
        console.log('[STRIPE] PaymentIntent received from Stripe SDK:', {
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
      } catch (error) {
        console.error('[STRIPE] Both direct fetch and SDK failed:', error);
        if (error instanceof Error) {
          console.error('[STRIPE] Error details:', {
            message: error.message,
            name: error.name,
            stack: error.stack
          });
        }
        throw error;
      }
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
   * Verify webhook signature
   */
  verifyWebhookSignature(
    payload: string | Buffer,
    signature: string,
    webhookSecret: string
  ): Stripe.Event {
    return this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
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

