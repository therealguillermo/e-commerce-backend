#!/bin/bash

# =============================================================================
# Shop Edge - Easy Database Management Script
# =============================================================================
#
# DESCRIPTION:
#   This script provides simple, easy-to-use database management commands
#   for developers who don't want to worry about data preservation.
#   It focuses on getting your database up-to-date quickly and easily.
#
# USAGE:
#   ./scripts/db-easy.sh [COMMAND]
#
# COMMANDS:
#   reset       - Completely wipe and recreate database (EASY RESET)
#   update      - Update database with latest schema changes
#   fresh       - Reset database and add sample data
#   status      - Show current database status
#   wipe        - Just delete everything (nuclear option)
#
# =============================================================================

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
PURPLE='\033[0;35m'
NC='\033[0m' # No Color

print_header() {
    echo -e "${PURPLE}"
    echo "╔══════════════════════════════════════════════════════════════╗"
    echo "║                Easy Database Management                      ║"
    echo "║                                                              ║"
    echo "║  🗄️  Simple scripts for database management                  ║"
    echo "╚══════════════════════════════════════════════════════════════╝"
    echo -e "${NC}"
}

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show usage
show_usage() {
    print_header
    echo ""
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Easy Commands:"
    echo "  reset       Completely wipe and recreate database (RECOMMENDED)"
    echo "  update      Update database with latest schema changes"
    echo "  fresh       Reset database and add sample data"
    echo "  status      Show current database status"
    echo "  wipe        Just delete everything (nuclear option)"
    echo ""
    echo "Examples:"
    echo "  $0 reset     # Start fresh with clean database"
    echo "  $0 fresh     # Reset and add sample data"
    echo "  $0 update    # Apply latest schema changes"
    echo ""
}

# Function to completely reset the database
reset_database() {
    print_header
    print_warning "This will COMPLETELY DELETE all data in your database!"
    print_status "This is the EASY way to get a fresh start."
    echo ""
    read -p "Are you sure you want to continue? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "🗑️  Completely wiping database..."
        
        # Drop all tables (in correct order to avoid foreign key constraints)
        print_status "Dropping all tables..."
        wrangler d1 execute shop-edge-db --command="
            DROP TABLE IF EXISTS inventory;
            DROP TABLE IF EXISTS product_variants;
            DROP TABLE IF EXISTS product_images;
            DROP TABLE IF EXISTS product_categories;
            DROP TABLE IF EXISTS products;
            DROP TABLE IF EXISTS categories;
            DROP TABLE IF EXISTS domains;
            DROP TABLE IF EXISTS site_settings;
            DROP TABLE IF EXISTS sites;
            DROP TABLE IF EXISTS subscriptions;
            DROP TABLE IF EXISTS plans;
            DROP TABLE IF EXISTS users;
            DROP TABLE IF EXISTS tenants;
        " || true
        
        print_status "🔄 Regenerating migrations from schema..."
        npm run db:generate
        
        print_status "📝 Applying fresh migrations..."
        npm run db:migrate
        
        print_success "✅ Database completely reset and recreated!"
        print_status "Your database is now fresh and up-to-date with your schema."
        
    else
        print_status "Database reset cancelled"
    fi
}

# Function to update database with latest changes
update_database() {
    print_header
    print_status "🔄 Updating database with latest schema changes..."
    
    # Generate new migrations
    print_status "Generating migrations from schema changes..."
    npm run db:generate
    
    # Apply migrations
    print_status "Applying migrations to database..."
    npm run db:migrate
    
    print_success "✅ Database updated successfully!"
    print_status "Your database now has the latest schema changes."
}

# Function to reset and add sample data
fresh_database() {
    print_header
    print_warning "This will reset your database and add sample data!"
    read -p "Continue? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        # First reset the database
        reset_database
        
        # Add sample data
        print_status "🌱 Adding sample data..."
        
        # Create sample plans
        wrangler d1 execute shop-edge-db --command="
            INSERT INTO plans (id, name, max_sites, price_monthly_cents, features) VALUES
            ('free', 'Free Plan', 1, 0, '{\"maxProducts\": 10, \"maxStorage\": \"1GB\"}'),
            ('pro', 'Pro Plan', 5, 2999, '{\"maxProducts\": 100, \"maxStorage\": \"10GB\"}'),
            ('business', 'Business Plan', 20, 9999, '{\"maxProducts\": 1000, \"maxStorage\": \"100GB\"}');
        "
        
        # Create sample tenant
        wrangler d1 execute shop-edge-db --command="
            INSERT INTO tenants (id, name) VALUES
            ('demo-tenant-1', 'Demo Store');
        "
        
        # Create sample user
        wrangler d1 execute shop-edge-db --command="
            INSERT INTO users (id, tenant_id, email, password_hash, role) VALUES
            ('demo-user-1', 'demo-tenant-1', 'admin@demo.com', 'hashed_password_here', 'owner');
        "
        
        # Create sample site
        wrangler d1 execute shop-edge-db --command="
            INSERT INTO sites (id, tenant_id, slug, title, url) VALUES
            ('demo-site-1', 'demo-tenant-1', 'main', 'Demo Store', 'https://demo.example.com');
        "
        
        # Create sample products
        wrangler d1 execute shop-edge-db --command="
            INSERT INTO products (id, tenant_id, site_id, slug, title, description, status) VALUES
            ('demo-product-1', 'demo-tenant-1', 'demo-site-1', 'sample-product-1', 'Sample Product 1', 'This is a sample product', 'active'),
            ('demo-product-2', 'demo-tenant-1', 'demo-site-1', 'sample-product-2', 'Sample Product 2', 'Another sample product', 'active');
        "
        
        print_success "✅ Fresh database with sample data created!"
        print_status "You can now test your API with:"
        print_status "  - Tenant ID: demo-tenant-1"
        print_status "  - Site ID: demo-site-1"
        print_status "  - User: admin@demo.com"
        
    else
        print_status "Fresh database creation cancelled"
    fi
}

# Function to show database status
show_status() {
    print_header
    print_status "📊 Database Status:"
    echo ""
    
    # Check if database exists
    if wrangler d1 list | grep -q "shop-edge-db"; then
        print_success "✅ Remote database 'shop-edge-db' exists"
    else
        print_error "❌ Remote database 'shop-edge-db' not found"
        exit 1
    fi
    
    # Check local database
    if [ -d ".wrangler/state/v3/d1/miniflare-D1DatabaseObject" ]; then
        print_success "✅ Local database exists"
    else
        print_warning "⚠️  Local database not found (run dev server first)"
    fi
    
    # Show tables
    print_status "📋 Current tables:"
    TABLES=$(wrangler d1 execute shop-edge-db --command="SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'd1_%' AND name NOT LIKE '_cf_%';" 2>/dev/null | grep -o '"name":"[^"]*"' | cut -d'"' -f4 || echo "")
    if [ -n "$TABLES" ]; then
        echo "$TABLES" | sed 's/^/  - /'
    else
        echo "  (Unable to list tables)"
    fi
    
    echo ""
    print_status "💡 Quick commands:"
    echo "  $0 reset  - Start completely fresh"
    echo "  $0 fresh  - Reset with sample data"
    echo "  $0 update - Apply latest changes"
}

# Function to just wipe everything (nuclear option)
wipe_database() {
    print_header
    print_error "⚠️  NUCLEAR OPTION: This will delete EVERYTHING!"
    print_warning "This will remove all tables and data permanently."
    echo ""
    read -p "Are you absolutely sure? Type 'DELETE' to confirm: " -r
    echo
    
    if [[ $REPLY == "DELETE" ]]; then
        print_status "💥 NUCLEAR WIPE: Deleting all tables..."
        
        wrangler d1 execute shop-edge-db --command="
            DROP TABLE IF EXISTS inventory;
            DROP TABLE IF EXISTS product_variants;
            DROP TABLE IF EXISTS product_images;
            DROP TABLE IF EXISTS product_categories;
            DROP TABLE IF EXISTS products;
            DROP TABLE IF EXISTS categories;
            DROP TABLE IF EXISTS domains;
            DROP TABLE IF EXISTS site_settings;
            DROP TABLE IF EXISTS sites;
            DROP TABLE IF EXISTS subscriptions;
            DROP TABLE IF EXISTS plans;
            DROP TABLE IF EXISTS users;
            DROP TABLE IF EXISTS tenants;
        " || true
        
        print_success "💥 Database completely wiped!"
        print_warning "You'll need to run '$0 reset' to recreate the database."
        
    else
        print_status "Nuclear wipe cancelled"
    fi
}

# Main script logic
case "${1:-}" in
    "reset")
        reset_database
        ;;
    "update")
        update_database
        ;;
    "fresh")
        fresh_database
        ;;
    "status")
        show_status
        ;;
    "wipe")
        wipe_database
        ;;
    "help"|"")
        show_usage
        ;;
    *)
        print_error "Unknown command: $1"
        echo ""
        show_usage
        exit 1
        ;;
esac
