import { OpenAPIHono, createRoute } from '@hono/zod-openapi';
import type { Context } from 'hono';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { createDb } from '../../lib/database/db';
import { FinanceSnapshot, tenantStripeAccounts, TenantStripeAccount } from '../../db/schema';
import { getStripeService, StripeApiError } from '../services/stripe-service';
import { authMiddleware } from '../../auth/middleware/auth';
import {
  TenantParamsSchema,
  CreateConnectedAccountSchema,
  StripeAccountResponseSchema,
  ErrorResponseSchema,
  CreateOnboardingLinkSchema,
  StripeOnboardingLinkResponseSchema,
  FinanceSnapshotResponseSchema,
  ForceRefreshQuerySchema,
  PayoutResponseSchema,
  CreatePayoutSchema,
} from '../../lib/validation/schemas';
import Stripe from 'stripe';

const SNAPSHOT_TTL_SECONDS = 60 * 5;

const app = new OpenAPIHono();

// Apply authentication middleware to all routes (like sites routes do)
app.use('*', authMiddleware);

const RefreshAccountQuerySchema = z.object({
  refresh: z
    .string()
    .optional()
    .transform((value) => value === 'true'),
});

const createAccountRoute = createRoute({
  method: 'post',
  path: '/tenants/{tenantId}/account',
  tags: ['Finance'],
  summary: 'Create Stripe connected account',
  description: 'Creates (or returns) the Stripe connected account for the tenant.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: CreateConnectedAccountSchema.optional(),
        },
      },
      required: false,
    },
  },
  responses: {
    201: {
      description: 'Connected account created successfully',
      content: {
        'application/json': {
          schema: StripeAccountResponseSchema,
        },
      },
    },
    200: {
      description: 'Connected account already existed (idempotent)',
      content: {
        'application/json': {
          schema: StripeAccountResponseSchema,
        },
      },
    },
    400: {
      description: 'Invalid request',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
    403: {
      description: 'Forbidden',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const getAccountRoute = createRoute({
  method: 'get',
  path: '/tenants/{tenantId}/account',
  tags: ['Finance'],
  summary: 'Get Stripe connected account',
  description: 'Returns the tenant Stripe connected account. Append ?refresh=true to pull fresh data.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    query: RefreshAccountQuerySchema,
  },
  responses: {
    200: {
      description: 'Connected account info',
      content: {
        'application/json': {
          schema: StripeAccountResponseSchema,
        },
      },
    },
    404: {
      description: 'Connection not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const createOnboardingLinkRoute = createRoute({
  method: 'post',
  path: '/tenants/{tenantId}/account/onboarding-link',
  tags: ['Finance'],
  summary: 'Generate Stripe onboarding link',
  description:
    'Creates a short-lived onboarding link for the connected account. Frontend should open it in a popup window.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: CreateOnboardingLinkSchema.optional(),
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Onboarding link created',
      content: {
        'application/json': {
          schema: StripeOnboardingLinkResponseSchema,
        },
      },
    },
    404: {
      description: 'Connected account not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const getFinanceSnapshotRoute = createRoute({
  method: 'get',
  path: '/tenants/{tenantId}/financials',
  tags: ['Finance'],
  summary: 'Get balances, payouts, and transactions',
  description:
    'Returns cached balances, payouts, and recent transactions. Use forceRefresh=true to pull directly from Stripe.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    query: ForceRefreshQuerySchema.optional(),
  },
  responses: {
    200: {
      description: 'Finance snapshot',
      content: {
        'application/json': {
          schema: FinanceSnapshotResponseSchema,
        },
      },
    },
    404: {
      description: 'Connected account not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

const createPayoutRoute = createRoute({
  method: 'post',
  path: '/tenants/{tenantId}/payouts',
  tags: ['Finance'],
  summary: 'Initiate payout',
  description: 'Creates a payout from the connected account balance.',
  security: [{ Bearer: [] }],
  request: {
    params: TenantParamsSchema,
    body: {
      content: {
        'application/json': {
          schema: CreatePayoutSchema,
        },
      },
    },
  },
  responses: {
    200: {
      description: 'Payout created',
      content: {
        'application/json': {
          schema: PayoutResponseSchema,
        },
      },
    },
    404: {
      description: 'Connected account not found',
      content: {
        'application/json': {
          schema: ErrorResponseSchema,
        },
      },
    },
  },
});

app.openapi(
  createAccountRoute,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const body = c.req.valid('json') ?? {};

      const guardResponse = ensureFinanceAccess(c, tenantId);
      if (guardResponse) return guardResponse;

      let record = await findAccountRecord(db, tenantId);
      const stripeService = getStripeService(c.env);

      if (record) {
        const stripeAccount = await stripeService.retrieveConnectedAccount(record.stripeAccountId);
        record = await syncAccountRecord(db, record, stripeAccount);
        return c.json({ account: formatAccountResponse(record, stripeAccount) });
      }

      const metadata = {
        tenantId,
        ...(body?.metadata ?? {}),
      };

      const stripeAccount = await stripeService.createConnectedAccount({
        ...body,
        metadata,
      });

      const now = unixNow();
      const newRecord: TenantStripeAccount = {
        id: crypto.randomUUID(),
        tenantId,
        stripeAccountId: stripeAccount.id,
        status: deriveStatus(stripeAccount),
        capabilities: stripeAccount.capabilities ?? {},
        requirementsCurrentlyDue: stripeAccount.requirements?.currently_due ?? [],
        requirementsDueBy: stripeAccount.requirements?.due_by ?? null,
        requirementsDisabledReason: stripeAccount.requirements?.disabled_reason ?? null,
        lastOnboardingUrl: null,
        lastOnboardingCreatedAt: null,
        financeSnapshot: null,
        snapshotUpdatedAt: null,
        createdAt: now,
        updatedAt: now,
      };

      await db.insert(tenantStripeAccounts).values(newRecord);

      return c.json({ account: formatAccountResponse(newRecord, stripeAccount) }, 201);
    } catch (error) {
      return handleFinanceError(c, error, 'Unable to create Stripe account');
    }
  }
);

app.openapi(
  getAccountRoute,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const { refresh } = c.req.valid('query');

      const guardResponse = ensureFinanceAccess(c, tenantId);
      if (guardResponse) return guardResponse;

      let record = await findAccountRecord(db, tenantId);
      if (!record) {
        return c.json({ error: 'Connected account not found' }, 404);
      }

      let stripeAccount: Stripe.Account | undefined;
      if (refresh) {
        const stripeService = getStripeService(c.env);
        stripeAccount = await stripeService.retrieveConnectedAccount(record.stripeAccountId);
        record = await syncAccountRecord(db, record, stripeAccount);
      }

      return c.json({ account: formatAccountResponse(record, stripeAccount) });
    } catch (error) {
      return handleFinanceError(c, error, 'Unable to fetch Stripe account');
    }
  }
);

app.openapi(
  createOnboardingLinkRoute,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const body = c.req.valid('json') ?? {};

      const guardResponse = ensureFinanceAccess(c, tenantId);
      if (guardResponse) return guardResponse;

      const record = await findAccountRecord(db, tenantId);
      if (!record) {
        return c.json({ error: 'Connected account not found' }, 404);
      }

      const defaultReturnUrl = body.returnUrl ?? c.env.STRIPE_ONBOARDING_RETURN_URL;
      const defaultRefreshUrl = body.refreshUrl ?? c.env.STRIPE_ONBOARDING_REFRESH_URL;

      if (!defaultReturnUrl || !defaultRefreshUrl) {
        return c.json(
          {
            error: 'Missing onboarding URL configuration',
          },
          400
        );
      }

      const state = crypto.randomUUID();
      const returnUrl = appendStateToken(defaultReturnUrl, state, 'return');
      const refreshUrl = appendStateToken(defaultRefreshUrl, state, 'refresh');

      const stripeService = getStripeService(c.env);
      const accountLink = await stripeService.createConnectedAccountLink({
        accountId: record.stripeAccountId,
        returnUrl,
        refreshUrl,
        collect: body.collect,
      });

      const now = unixNow();
      await db
        .update(tenantStripeAccounts)
        .set({
          lastOnboardingUrl: accountLink.url,
          lastOnboardingCreatedAt: now,
          updatedAt: now,
        })
        .where(eq(tenantStripeAccounts.id, record.id));

      return c.json({
        url: accountLink.url,
        expiresAt: accountLink.expires_at,
        state,
        returnUrl,
        refreshUrl,
      });
    } catch (error) {
      return handleFinanceError(c, error, 'Unable to create onboarding link');
    }
  }
);

app.openapi(
  getFinanceSnapshotRoute,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const { forceRefresh } = c.req.valid('query') ?? {};

      const guardResponse = ensureFinanceAccess(c, tenantId);
      if (guardResponse) return guardResponse;

      let record = await findAccountRecord(db, tenantId);
      if (!record) {
        return c.json({ error: 'Connected account not found' }, 404);
      }

      const now = unixNow();
      const isStale =
        !record.snapshotUpdatedAt || now - record.snapshotUpdatedAt > SNAPSHOT_TTL_SECONDS;
      const shouldRefresh = forceRefresh || isStale || !record.financeSnapshot;

      let snapshot = record.financeSnapshot;
      if (shouldRefresh) {
        const stripeService = getStripeService(c.env);
        snapshot = await buildFinanceSnapshot(stripeService, record.stripeAccountId);
        const updatedAt = unixNow();
        await db
          .update(tenantStripeAccounts)
          .set({
            financeSnapshot: snapshot,
            snapshotUpdatedAt: updatedAt,
            updatedAt,
          })
          .where(eq(tenantStripeAccounts.id, record.id));

        record = {
          ...record,
          financeSnapshot: snapshot,
          snapshotUpdatedAt: updatedAt,
          updatedAt,
        };
      }

      return c.json({
        snapshot: snapshot!,
        stale: !shouldRefresh && isStale,
      });
    } catch (error) {
      return handleFinanceError(c, error, 'Unable to fetch finance data');
    }
  }
);

app.openapi(
  createPayoutRoute,
  async (c) => {
    try {
      const db = createDb(c.env);
      const { tenantId } = c.req.valid('param');
      const body = c.req.valid('json');

      const guardResponse = ensureFinanceAccess(c, tenantId);
      if (guardResponse) return guardResponse;

      const record = await findAccountRecord(db, tenantId);
      if (!record) {
        return c.json({ error: 'Connected account not found' }, 404);
      }

      const stripeService = getStripeService(c.env);
      const payout = await stripeService.createAccountPayout(record.stripeAccountId, body);

      // Refresh snapshot so totals remain accurate
      const snapshot = await buildFinanceSnapshot(stripeService, record.stripeAccountId);
      const updatedAt = unixNow();
      await db
        .update(tenantStripeAccounts)
        .set({
          financeSnapshot: snapshot,
          snapshotUpdatedAt: updatedAt,
          updatedAt,
        })
        .where(eq(tenantStripeAccounts.id, record.id));

      return c.json({
        payout: formatPayout(payout),
        snapshot,
      });
    } catch (error) {
      return handleFinanceError(c, error, 'Unable to create payout');
    }
  }
);

async function findAccountRecord(
  db: ReturnType<typeof createDb>,
  tenantId: string
): Promise<TenantStripeAccount | undefined> {
  const rows = await db
    .select()
    .from(tenantStripeAccounts)
    .where(eq(tenantStripeAccounts.tenantId, tenantId))
    .limit(1);
  return rows[0];
}

async function syncAccountRecord(
  db: ReturnType<typeof createDb>,
  record: TenantStripeAccount,
  stripeAccount: Stripe.Account
): Promise<TenantStripeAccount> {
  const updatedAt = unixNow();
  const updatedRecord = {
    ...record,
    status: deriveStatus(stripeAccount),
    capabilities: stripeAccount.capabilities ?? {},
    requirementsCurrentlyDue: stripeAccount.requirements?.currently_due ?? [],
    requirementsDueBy: stripeAccount.requirements?.due_by ?? null,
    requirementsDisabledReason: stripeAccount.requirements?.disabled_reason ?? null,
    updatedAt,
  };

  await db
    .update(tenantStripeAccounts)
    .set({
      status: updatedRecord.status,
      capabilities: updatedRecord.capabilities,
      requirementsCurrentlyDue: updatedRecord.requirementsCurrentlyDue,
      requirementsDueBy: updatedRecord.requirementsDueBy,
      requirementsDisabledReason: updatedRecord.requirementsDisabledReason,
      updatedAt,
    })
    .where(eq(tenantStripeAccounts.id, record.id));

  return updatedRecord;
}

function deriveStatus(account: Stripe.Account): string {
  if (account.requirements?.disabled_reason) {
    return 'restricted';
  }
  if (!account.details_submitted) {
    return 'pending';
  }
  if (account.charges_enabled && account.payouts_enabled) {
    return 'active';
  }
  if (account.charges_enabled || account.payouts_enabled) {
    return 'limited';
  }
  return 'review';
}

function formatAccountResponse(
  record: TenantStripeAccount,
  stripeAccount?: Stripe.Account
) {
  return {
    id: record.id,
    tenantId: record.tenantId,
    stripeAccountId: record.stripeAccountId,
    status: record.status,
    chargesEnabled: stripeAccount?.charges_enabled ?? (record.status === 'active'),
    payoutsEnabled: stripeAccount?.payouts_enabled ?? (record.status === 'active'),
    detailsSubmitted: stripeAccount?.details_submitted ?? record.status === 'active',
    capabilities: record.capabilities,
    requirements: {
      currentlyDue: record.requirementsCurrentlyDue,
      disabledReason: record.requirementsDisabledReason ?? null,
      dueBy: record.requirementsDueBy ?? null,
    },
    lastOnboarding: record.lastOnboardingUrl
      ? {
          url: record.lastOnboardingUrl,
          createdAt: record.lastOnboardingCreatedAt ?? null,
        }
      : null,
    snapshotUpdatedAt: record.snapshotUpdatedAt ?? null,
    financeSnapshot: record.financeSnapshot ?? null,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

async function buildFinanceSnapshot(
  stripeService: ReturnType<typeof getStripeService>,
  accountId: string
): Promise<FinanceSnapshot> {
  const [balance, payouts, transactions] = await Promise.all([
    stripeService.retrieveAccountBalance(accountId),
    stripeService.listAccountPayouts(accountId, 10),
    stripeService.listAccountTransactions(accountId, 25),
  ]);

  return {
    fetchedAt: unixNow(),
    balances: {
      pending: balance.pending?.map(mapBalance) ?? [],
      available: balance.available?.map(mapBalance) ?? [],
      instantAvailable: balance.instant_available?.map(mapBalance) ?? [],
    },
    payouts: payouts.data.map(formatPayout),
    transactions: transactions.data.map((txn) => ({
      id: txn.id,
      amount: txn.amount,
      currency: txn.currency.toUpperCase(),
      type: txn.type,
      created: txn.created,
      description: txn.description ?? null,
      fee: txn.fee ?? null,
      net: txn.net ?? null,
    })),
  };
}

function formatPayout(payout: Stripe.Payout) {
  return {
    id: payout.id,
    amount: payout.amount,
    currency: payout.currency.toUpperCase(),
    status: payout.status,
    arrivalDate: payout.arrival_date,
    created: payout.created,
    method: (payout.method as 'standard' | 'instant') ?? 'standard',
    description: payout.description ?? null,
    statementDescriptor: payout.statement_descriptor ?? null,
  };
}

function mapBalance(entry: Stripe.Balance.Available | Stripe.Balance.Pending) {
  return {
    amount: entry.amount,
    currency: entry.currency.toUpperCase(),
  };
}

function appendStateToken(baseUrl: string, state: string, phase: 'return' | 'refresh') {
  try {
    const url = new URL(baseUrl);
    url.searchParams.set('stripe_onboarding_state', state);
    url.searchParams.set('stripe_onboarding_phase', phase);
    return url.toString();
  } catch {
    const separator = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${separator}stripe_onboarding_state=${encodeURIComponent(
      state
    )}&stripe_onboarding_phase=${phase}`;
  }
}

function unixNow() {
  return Math.floor(Date.now() / 1000);
}

export { app as finance };

function handleFinanceError(_c: Context, error: unknown, contextMessage: string) {
  if (error instanceof StripeApiError) {
    console.error('[FINANCE] Stripe error:', {
      context: contextMessage,
      status: error.status,
      path: error.path,
      detail: error.detail,
    });
    return Response.json(
      {
        error: contextMessage,
        stripeError: {
          status: error.status,
          path: error.path,
          detail: truncateDetail(error.detail),
        },
      },
      { status: 502 }
    );
  }

  console.error(`[FINANCE] ${contextMessage}:`, error);
  return Response.json({ error: contextMessage }, { status: 500 });
}

function truncateDetail(detail: string, max = 500) {
  return detail.length > max ? `${detail.slice(0, max)}…` : detail;
}

function ensureFinanceAccess(c: Context, tenantId: string) {
  const user = c.get('user');

  if (!user) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  if (!['owner', 'admin'].includes(user.role)) {
    return Response.json(
      {
        error: 'Insufficient permissions',
        required: ['owner', 'admin'],
        current: user.role,
      },
      { status: 403 }
    );
  }

  if (tenantId !== user.tenantId) {
    return Response.json({ error: 'Access denied to this tenant' }, { status: 403 });
  }
}

