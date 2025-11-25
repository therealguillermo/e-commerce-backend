import type { Address } from '../../lib/validation/schemas';
import { getStripeService } from '../../payments/services/stripe-service';

/**
 * Calculate sales tax for an order
 * 
 * Options:
 * 1. Use Stripe Tax API (automatic_tax) - requires Stripe Tax setup
 * 2. Manual calculation based on address (simplified, US-only)
 * 3. Return 0 if tax calculation is not available
 * 
 * @param subtotalCents - Order subtotal in cents
 * @param shippingAddress - Shipping address for tax calculation
 * @param currencyCode - Currency code (default: USD)
 * @param env - Environment variables (for Stripe service)
 * @returns Tax amount in cents
 */
export async function calculateSalesTax(
  subtotalCents: number,
  shippingAddress: Address,
  currencyCode: string = 'USD',
  env?: any
): Promise<number> {
  // If Stripe is configured, try to use Stripe Tax API
  if (env?.STRIPE_SECRET_KEY) {
    try {
      const stripeService = getStripeService(env);
      
      // Note: Stripe Tax requires automatic_tax to be enabled on PaymentIntent
      // For now, we'll use a simplified approach:
      // - If you have Stripe Tax enabled, it will calculate automatically when creating PaymentIntent
      // - Otherwise, we'll use manual calculation or return 0
      
      // For manual calculation (US states only - simplified)
      // In production, you should use Stripe Tax API, TaxJar, or Avalara
      if (shippingAddress.country === 'US' || shippingAddress.country === 'USA') {
        return calculateUSTax(subtotalCents, shippingAddress.state);
      }
      
      // For other countries, return 0 (you should integrate with a tax service)
      return 0;
    } catch (error) {
      console.error('[TAX] Error calculating tax with Stripe:', error);
      // Fall back to manual calculation
      if (shippingAddress.country === 'US' || shippingAddress.country === 'USA') {
        return calculateUSTax(subtotalCents, shippingAddress.state);
      }
      return 0;
    }
  }
  
  // No Stripe configured - use manual calculation for US
  if (shippingAddress.country === 'US' || shippingAddress.country === 'USA') {
    return calculateUSTax(subtotalCents, shippingAddress.state);
  }
  
  // Default: no tax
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
 * Calculate Stripe processing fee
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

