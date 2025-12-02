import type { Address } from '../../lib/validation/schemas';
import { getStripeService } from '../../payments/services/stripe-service';
import type { Database } from '../../lib/database/db';
import { tenantTaxSettings, tenantPaymentSettings } from '../../db/schema';
import { eq } from 'drizzle-orm';

/**
 * Get tenant tax settings, creating default if not exists
 * 
 * @param db - Database connection
 * @param tenantId - Tenant ID
 * @returns Tenant tax settings
 */
export async function getTenantTaxSettings(
  db: Database,
  tenantId: string,
  env?: any
): Promise<{ enabledStates: string[]; taxCalculationMethod: 'manual' | 'stripe_tax' }> {
  const settings = await db
    .select()
    .from(tenantTaxSettings)
    .where(eq(tenantTaxSettings.tenantId, tenantId))
    .limit(1);

  // Default: all US states enabled (backward compatibility)
  const allUSStates = [
    'AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'FL', 'GA',
    'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME', 'MD',
    'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ',
    'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY', 'DC'
  ];

  if (settings.length > 0 && settings[0]) {
    let taxMethod = settings[0].taxCalculationMethod || 'stripe_tax';
    
    // If Stripe Tax is requested but not available, fall back to manual
    if (taxMethod === 'stripe_tax' && !env?.STRIPE_SECRET_KEY) {
      console.warn(`[TAX] Stripe Tax requested but STRIPE_SECRET_KEY not available, falling back to manual`);
      taxMethod = 'manual';
    }
    
    return {
      enabledStates: settings[0].enabledStates.length === 0 ? allUSStates : settings[0].enabledStates,
      taxCalculationMethod: taxMethod as 'manual' | 'stripe_tax',
    };
  }

  // Default: Prefer Stripe Tax if Stripe is configured, otherwise manual
  // Stripe Tax is preferred because it:
  // 1. Keeps fees off tax (correct behavior)
  // 2. More accurate tax calculation
  // 3. Handles tax reporting
  const defaultMethod = env?.STRIPE_SECRET_KEY ? 'stripe_tax' : 'manual';

  return {
    enabledStates: allUSStates,
    taxCalculationMethod: defaultMethod,
  };
}

/**
 * Calculate sales tax for an order
 * 
 * Options:
 * 1. Use Stripe Tax API (automatic_tax) - requires Stripe Tax setup
 * 2. Manual calculation based on address (simplified, US-only)
 * 3. Return 0 if tax calculation is not available or state not enabled
 * 
 * @param subtotalCents - Order subtotal in cents
 * @param shippingAddress - Shipping address for tax calculation
 * @param tenantId - Tenant ID for tax settings lookup
 * @param db - Database connection
 * @param currencyCode - Currency code (default: USD)
 * @param env - Environment variables (for Stripe service)
 * @returns Tax amount in cents
 */
export async function calculateSalesTax(
  subtotalCents: number,
  shippingAddress: Address,
  tenantId: string,
  db: Database,
  currencyCode: string = 'USD',
  env?: any
): Promise<number> {
  // Get tenant tax settings
  const taxSettings = await getTenantTaxSettings(db, tenantId, env);

  // Check if tax should be calculated for this state
  // Empty array means all states are enabled (default behavior)
  const stateUpper = shippingAddress.state?.toUpperCase() || '';
  const isAllStatesEnabled = taxSettings.enabledStates.length === 0;
  const isStateEnabled = isAllStatesEnabled || taxSettings.enabledStates.includes(stateUpper);

  // If state is not enabled, return 0
  if (!isStateEnabled) {
    console.log(`[TAX] State ${stateUpper} not enabled for tenant ${tenantId}, returning 0 tax`);
    return 0;
  }

  // If Stripe Tax is configured and enabled, use it
  if (taxSettings.taxCalculationMethod === 'stripe_tax' && env?.STRIPE_SECRET_KEY) {
    try {
      const stripeService = getStripeService(env);
      // Note: Stripe Tax requires automatic_tax to be enabled on PaymentIntent
      // For now, we'll fall back to manual calculation
      // In the future, you can integrate Stripe Tax API here
      console.log('[TAX] Stripe Tax method selected, but using manual calculation for now');
    } catch (error) {
      console.error('[TAX] Error with Stripe Tax, falling back to manual:', error);
    }
  }

  // Manual calculation (US states only - simplified)
  // In production, you should use Stripe Tax API, TaxJar, or Avalara
  if (shippingAddress.country === 'US' || shippingAddress.country === 'USA') {
    return calculateUSTax(subtotalCents, shippingAddress.state);
  }

  // For other countries, return 0 (you should integrate with a tax service)
  return 0;
}

/**
 * Simplified US state tax calculation
 * 
 * NOTE: This is a simplified example. In production, you should:
 * - Use Stripe Tax API (recommended)
 * - Use a tax service like TaxJar or Avalara
 * - Maintain a database of tax rates by state/county/city
 * 
 * This function provides a basic example for US states only.
 * 
 * @param amountCents - Amount in cents
 * @param state - US state code (e.g., "CA", "NY")
 * @returns Tax amount in cents
 */
function calculateUSTax(amountCents: number, state: string): number {
  // Simplified tax rates by state (as of 2024)
  // These are approximate state sales tax rates
  // In production, you need to account for:
  // - State tax
  // - County tax
  // - City tax
  // - Special district taxes
  // - Product-specific exemptions
  
  const stateTaxRates: Record<string, number> = {
    'AL': 0.04, // Alabama
    'AK': 0.00, // Alaska (varies by locality)
    'AZ': 0.056, // Arizona
    'AR': 0.065, // Arkansas
    'CA': 0.0725, // California
    'CO': 0.029, // Colorado
    'CT': 0.0635, // Connecticut
    'DE': 0.00, // Delaware
    'FL': 0.06, // Florida
    'GA': 0.04, // Georgia
    'HI': 0.04, // Hawaii
    'ID': 0.06, // Idaho
    'IL': 0.0625, // Illinois
    'IN': 0.07, // Indiana
    'IA': 0.06, // Iowa
    'KS': 0.065, // Kansas
    'KY': 0.06, // Kentucky
    'LA': 0.0445, // Louisiana
    'ME': 0.055, // Maine
    'MD': 0.06, // Maryland
    'MA': 0.0625, // Massachusetts
    'MI': 0.06, // Michigan
    'MN': 0.06875, // Minnesota
    'MS': 0.07, // Mississippi
    'MO': 0.04225, // Missouri
    'MT': 0.00, // Montana
    'NE': 0.055, // Nebraska
    'NV': 0.0685, // Nevada
    'NH': 0.00, // New Hampshire
    'NJ': 0.06625, // New Jersey
    'NM': 0.05125, // New Mexico
    'NY': 0.04, // New York (varies by locality)
    'NC': 0.0475, // North Carolina
    'ND': 0.05, // North Dakota
    'OH': 0.0575, // Ohio
    'OK': 0.045, // Oklahoma
    'OR': 0.00, // Oregon
    'PA': 0.06, // Pennsylvania
    'RI': 0.07, // Rhode Island
    'SC': 0.06, // South Carolina
    'SD': 0.045, // South Dakota
    'TN': 0.07, // Tennessee
    'TX': 0.0625, // Texas
    'UT': 0.061, // Utah
    'VT': 0.06, // Vermont
    'VA': 0.053, // Virginia
    'WA': 0.065, // Washington
    'WV': 0.06, // West Virginia
    'WI': 0.05, // Wisconsin
    'WY': 0.04, // Wyoming
    'DC': 0.06, // District of Columbia
  };
  
  const stateUpper = state.toUpperCase();
  const taxRate = stateTaxRates[stateUpper] || 0;
  
  // Calculate tax amount in cents (round to nearest cent)
  const taxAmount = Math.round(amountCents * taxRate);
  
  return taxAmount;
}

/**
 * Get tenant payment settings, creating default if not exists
 * 
 * @param db - Database connection
 * @param tenantId - Tenant ID
 * @returns Tenant payment settings
 */
export async function getTenantPaymentSettings(
  db: Database,
  tenantId: string
): Promise<{ stripeFeeHandling: 'tenant_absorbs' | 'customer_pays' }> {
  const settings = await db
    .select()
    .from(tenantPaymentSettings)
    .where(eq(tenantPaymentSettings.tenantId, tenantId))
    .limit(1);

  if (settings.length > 0 && settings[0]) {
    return {
      stripeFeeHandling: (settings[0].stripeFeeHandling || 'tenant_absorbs') as 'tenant_absorbs' | 'customer_pays',
    };
  }

  // Default: tenant absorbs fees (backward compatibility)
  return {
    stripeFeeHandling: 'tenant_absorbs',
  };
}

/**
 * Calculate Stripe processing fee when customer pays
 * Accounts for fee being calculated on the total payment amount (circular dependency)
 * 
 * Formula: paymentAmount = (orderTotal + 30) / (1 - 0.029)
 * 
 * When customer pays fee, Stripe calculates fee on the payment amount.
 * So: paymentAmount = orderTotal + fee
 * And: fee = (paymentAmount * 0.029) + 30
 * Solving: paymentAmount = (orderTotal + 30) / (1 - 0.029)
 * 
 * @param orderTotalCents - Order total in cents (subtotal + tax + shipping - discount)
 * @returns Object with fee amount and final payment amount
 */
export function calculateStripeFeeWithCustomerPays(orderTotalCents: number): {
  feeCents: number;
  paymentAmountCents: number;
} {
  // When customer pays fee, Stripe calculates fee on the payment amount
  // So: paymentAmount = orderTotal + fee
  // And: fee = (paymentAmount * 0.029) + 30
  // Solving: paymentAmount = (orderTotal + 30) / (1 - 0.029)
  const paymentAmountCents = Math.ceil((orderTotalCents + 30) / 0.971);
  
  // Calculate actual fee on the payment amount
  const feeCents = Math.round(paymentAmountCents * 0.029) + 30;
  
  return {
    feeCents,
    paymentAmountCents,
  };
}

/**
 * Calculate Stripe processing fee (standard calculation)
 * Use this when tenant absorbs the fee
 * Standard Stripe fee: 2.9% + $0.30 per transaction
 * 
 * @param amountCents - Transaction amount in cents
 * @returns Stripe fee in cents
 */
export function calculateStripeFee(amountCents: number): number {
  // Stripe fee: 2.9% + $0.30
  const percentageFee = Math.round(amountCents * 0.029); // 2.9%
  const flatFee = 30; // $0.30 in cents
  return percentageFee + flatFee;
}


