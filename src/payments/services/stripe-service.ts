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

export interface CreateConnectedAccountParams {
  email?: string;
  businessType?: Stripe.AccountCreateParams.BusinessType;
  country?: string;
  metadata?: Record<string, string>;
  defaultCurrency?: string;
  capabilities?: Partial<{
    transfers: boolean;
    cardPayments: boolean;
  }>;
}

export interface CreatePayoutParams {
  amount: number;
  currency: string;
  method?: 'standard' | 'instant';
  statementDescriptor?: string;
  description?: string;
  metadata?: Record<string, string>;
}

export class StripeApiError extends Error {
  status: number;
  detail: string;
  path: string;

  constructor(status: number, detail: string, path: string) {
    super(`Stripe API error (${status}) on ${path}`);
    this.status = status;
    this.detail = detail;
    this.path = path;
  }
}

export class StripeService {
  private stripe: Stripe;
  private secretKey: string;
  private apiBase = 'https://api.stripe.com';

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
   * Create a Stripe Standard connected account for the tenant
   */
  async createConnectedAccount(
    params: CreateConnectedAccountParams & { metadata: Record<string, string> }
  ): Promise<Stripe.Account> {
    const requestCardPayments = params.capabilities?.cardPayments ?? true;
    const requestTransfers = params.capabilities?.transfers ?? true;

    const body = new URLSearchParams({
      type: 'standard',
    });

    if (params.email) body.append('email', params.email);
    if (params.country) body.append('country', params.country);
    if (params.businessType) body.append('business_type', params.businessType);
    if (params.defaultCurrency) body.append('default_currency', params.defaultCurrency);

    if (requestCardPayments) {
      body.append('capabilities[card_payments][requested]', 'true');
    }
    if (requestTransfers) {
      body.append('capabilities[transfers][requested]', 'true');
    }

    Object.entries(params.metadata || {}).forEach(([key, value]) => {
      body.append(`metadata[${key}]`, value);
    });

    return await this.stripeFormRequest<Stripe.Account>('/v1/accounts', body);
  }

  async retrieveConnectedAccount(accountId: string): Promise<Stripe.Account> {
    return await this.stripeJsonRequest<Stripe.Account>(`/v1/accounts/${accountId}`);
  }

  async createConnectedAccountLink(params: {
    accountId: string;
    refreshUrl: string;
    returnUrl: string;
    type?: Stripe.AccountLinkCreateParams.Type;
    collect?: Stripe.AccountLinkCreateParams.Collect;
  }): Promise<Stripe.AccountLink> {
    const body = new URLSearchParams({
      account: params.accountId,
      refresh_url: params.refreshUrl,
      return_url: params.returnUrl,
      type: params.type ?? 'account_onboarding',
    });

    if (params.collect) {
      body.append('collect', params.collect);
    }

    return await this.stripeFormRequest<Stripe.AccountLink>('/v1/account_links', body);
  }

  async retrieveAccountBalance(accountId: string): Promise<Stripe.Balance> {
    return await this.stripeJsonRequest<Stripe.Balance>('/v1/balance', {
      stripeAccount: accountId,
    });
  }

  async listAccountPayouts(accountId: string, limit = 10): Promise<Stripe.ApiList<Stripe.Payout>> {
    const query = new URLSearchParams({
      limit: limit.toString(),
    });

    return await this.stripeJsonRequest<Stripe.ApiList<Stripe.Payout>>(
      `/v1/payouts?${query.toString()}`,
      {
        stripeAccount: accountId,
      }
    );
  }

  async listAccountTransactions(
    accountId: string,
    limit = 25
  ): Promise<Stripe.ApiList<Stripe.BalanceTransaction>> {
    const query = new URLSearchParams({
      limit: limit.toString(),
    });

    return await this.stripeJsonRequest<Stripe.ApiList<Stripe.BalanceTransaction>>(
      `/v1/balance_transactions?${query.toString()}`,
      {
        stripeAccount: accountId,
      }
    );
  }

  async createAccountPayout(accountId: string, params: CreatePayoutParams): Promise<Stripe.Payout> {
    const body = new URLSearchParams({
      amount: params.amount.toString(),
      currency: params.currency.toLowerCase(),
    });

    if (params.method) body.append('method', params.method);
    if (params.statementDescriptor) body.append('statement_descriptor', params.statementDescriptor);
    if (params.description) body.append('description', params.description);
    Object.entries(params.metadata || {}).forEach(([key, value]) => {
      body.append(`metadata[${key}]`, value);
    });

    return await this.stripeFormRequest<Stripe.Payout>('/v1/payouts', body, {
      stripeAccount: accountId,
    });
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

  private async stripeFormRequest<T>(
    path: string,
    body: URLSearchParams,
    options?: { stripeAccount?: string }
  ): Promise<T> {
    return await this.stripeRequest<T>(path, {
      method: 'POST',
      body,
      stripeAccount: options?.stripeAccount,
    });
  }

  private async stripeJsonRequest<T>(
    path: string,
    options?: { stripeAccount?: string }
  ): Promise<T> {
    return await this.stripeRequest<T>(path, {
      method: 'GET',
      stripeAccount: options?.stripeAccount,
    });
  }

  private async stripeRequest<T>(
    path: string,
    options: {
      method: 'GET' | 'POST';
      body?: URLSearchParams;
      stripeAccount?: string;
    }
  ): Promise<T> {
    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.secretKey}`,
    };

    if (options.method === 'POST') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }

    if (options.stripeAccount) {
      headers['Stripe-Account'] = options.stripeAccount;
    }

    const response = await fetch(`${this.apiBase}${path}`, {
      method: options.method,
      headers,
      body: options.body,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new StripeApiError(response.status, errorText, path);
    }

    return (await response.json()) as T;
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

