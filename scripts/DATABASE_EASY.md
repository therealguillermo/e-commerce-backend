# 🗄️ Easy Database Management

This guide shows you the **simple way** to manage your multi-tenant e-commerce database without worrying about data preservation. Perfect for development and testing of your e-commerce platform.

## 🚀 Quick Start

### Most Common Commands

```bash
# Start completely fresh (RECOMMENDED)
./scripts/start.sh db:easy:reset

# Reset and add sample data for testing
./scripts/start.sh db:easy:fresh

# Check what's in your database
./scripts/start.sh db:easy:status
```

## 📋 All Easy Commands

| Command | What it does | When to use |
|---------|--------------|-------------|
| `db:easy:reset` | **Completely wipe and recreate database** | When you want a fresh start |
| `db:easy:fresh` | Reset database + add sample data | When you want to test with data |
| `db:easy:update` | Apply latest schema changes | When you changed your schema |
| `db:easy:status` | Show current database status | To see what's in your database |
| `db:easy:wipe` | Just delete everything (nuclear) | When you want to start over |

## 🎯 Common Workflows

### 1. **Starting Fresh (Most Common)**
```bash
./scripts/start.sh db:easy:reset
```
This completely wipes your database and recreates it with the latest schema. Use this when you want to start over.

### 2. **Testing with Sample Data**
```bash
./scripts/start.sh db:easy:fresh
```
This resets your database and adds sample data so you can test your API.

### 3. **After Changing Your Schema**
```bash
./scripts/start.sh db:easy:update
```
This applies the latest schema changes to your existing database.

## 🔧 What Each Command Does

### `db:easy:reset`
- ✅ Drops ALL existing tables
- ✅ Regenerates migrations from your schema
- ✅ Applies fresh migrations
- ✅ Gives you a clean, up-to-date database

### `db:easy:fresh`
- ✅ Does everything `reset` does
- ✅ Adds sample data for e-commerce testing:
  - Demo tenant: `demo-tenant-1` (Demo Store)
  - Demo site: `demo-site-1` (main site)
  - Demo user: `admin@demo.com` (owner role)
  - Sample products and categories
  - Sample plans and subscriptions
  - Multi-tenant test data

### `db:easy:update`
- ✅ Generates new migrations from schema changes
- ✅ Applies migrations to existing database
- ✅ Keeps existing data (if possible)

### `db:easy:status`
- ✅ Shows if your database exists
- ✅ Lists all tables in your database
- ✅ Shows quick command suggestions

### `db:easy:wipe`
- ⚠️ **NUCLEAR OPTION**: Deletes everything
- ⚠️ Requires typing "DELETE" to confirm
- ⚠️ Use only when you want to start completely over

## 🎉 Sample Data

When you use `db:easy:fresh`, you get a complete e-commerce test environment:

- **Plans**: Free, Pro, Business (subscription tiers)
- **Tenant**: `demo-tenant-1` (Demo Store)
- **User**: `admin@demo.com` (owner role)
- **Site**: `demo-site-1` (main site)
- **Products**: Sample products with variants and inventory
- **Categories**: Product categories with hierarchy
- **Multi-Tenant**: Complete tenant isolation testing
- **Security**: Authentication and authorization test data

## 🚨 Important Notes

- **Data Loss**: These commands will delete your data
- **Local Only**: Commands work on your local development database
- **Safe**: Won't affect production data
- **Easy**: No complex database knowledge required
- **E-commerce Ready**: Perfect for testing multi-tenant e-commerce features
- **Security Testing**: Includes tenant isolation and authentication testing

## 🆘 Troubleshooting

### "Database not found"
```bash
./scripts/start.sh setup
```

### "Not logged into Cloudflare"
```bash
wrangler login
```

### "Migration failed"
```bash
./scripts/start.sh db:easy:reset
```

## 💡 Pro Tips

1. **Use `reset` frequently** - It's the easiest way to stay up-to-date
2. **Use `fresh` for testing** - Sample data helps you test your e-commerce API
3. **Use `status` to check** - See what's in your database anytime
4. **Don't worry about data** - These are development commands only
5. **Test multi-tenancy** - Use sample data to test tenant isolation
6. **Test security** - Verify authentication and authorization work correctly
7. **Frontend testing** - Use public endpoints for product browsing

---

**Remember**: These commands are designed to be simple and safe for development. They won't affect your production database!
