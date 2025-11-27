# Secrets Management Guide

## ⚠️ Important: Never Commit Secrets to Git!

This project uses Stripe API keys and other sensitive configuration. **Never commit actual secret values to git.**

## Setting Up Secrets

### Local Development

1. **Copy the example file:**
   ```bash
   cp wrangler.toml.example wrangler.toml
   ```

2. **Add your Stripe keys and onboarding URLs to `wrangler.toml`:**
   ```toml
   [vars]
   STRIPE_SECRET_KEY = "sk_test_your_actual_key_here"
   STRIPE_WEBHOOK_SECRET = "whsec_your_actual_webhook_secret_here"
   STRIPE_ONBOARDING_RETURN_URL = "https://dashboard.myshopedge.com/onboarding/success"
   STRIPE_ONBOARDING_REFRESH_URL = "https://dashboard.myshopedge.com/onboarding/retry"
   ```

3. **Verify `wrangler.toml` is in `.gitignore` or doesn't contain secrets:**
   - The `wrangler.toml` file structure is tracked in git (bindings, database IDs, etc.)
   - But actual secret values should be commented out or removed before committing

### Production Deployment

For production, use Wrangler's secret management (recommended):

```bash
# Set secrets for production
wrangler secret put STRIPE_SECRET_KEY
wrangler secret put STRIPE_WEBHOOK_SECRET
```

This stores secrets securely in Cloudflare and they won't appear in your code.

### Alternative: Environment Variables

You can also use environment variables in your deployment:

```bash
# In your CI/CD pipeline or deployment script
export STRIPE_SECRET_KEY="sk_live_..."
export STRIPE_WEBHOOK_SECRET="whsec_..."
wrangler deploy
```

## Checking for Exposed Secrets

Before committing, check if you've accidentally included secrets:

```bash
# Check for Stripe keys
git diff | grep -E "sk_test_|sk_live_|whsec_"

# Check entire git history (if you suspect secrets were committed before)
git log -p | grep -E "sk_test_|sk_live_|whsec_"
```

## If Secrets Were Committed

If you accidentally committed secrets:

1. **Rotate the keys immediately** in Stripe Dashboard
2. **Remove from git history** (if not yet pushed):
   ```bash
   git filter-branch --force --index-filter \
     "git rm --cached --ignore-unmatch wrangler.toml" \
     --prune-empty --tag-name-filter cat -- --all
   ```
   
   Or use BFG Repo-Cleaner (easier):
   ```bash
   bfg --replace-text secrets.txt
   ```

3. **Force push** (⚠️ coordinate with team if shared repo):
   ```bash
   git push origin --force --all
   ```

## Best Practices

1. ✅ **Use `.env` files** for local development (already in `.gitignore`)
2. ✅ **Use `wrangler secret put`** for production secrets
3. ✅ **Use `wrangler.toml.example`** as a template
4. ✅ **Review changes** with `git diff` before committing
5. ❌ **Never commit** actual API keys, passwords, or tokens
6. ❌ **Never hardcode** secrets in source code

## Stripe Keys

- **Test keys** (start with `sk_test_`): Safe for local development, but still don't commit
- **Live keys** (start with `sk_live_`): **NEVER commit these!** Rotate immediately if exposed
- **Webhook secrets** (start with `whsec_`): Keep these secret

## Getting Your Keys

1. **Stripe Dashboard**: https://dashboard.stripe.com/test/apikeys
2. **Webhook Secrets**: https://dashboard.stripe.com/webhooks → Select endpoint → Reveal signing secret

