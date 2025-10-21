#!/bin/bash

# =============================================================================
# Shop Edge - Database Management Script
# =============================================================================
#
# DESCRIPTION:
#   This script provides comprehensive database management utilities for the
#   Shop Edge project. It handles all database operations including migrations,
#   schema management, data seeding, and database administration tasks.
#
# FUNCTIONALITY:
#   - Generate migrations from schema changes (generate)
#   - Apply pending migrations to database (migrate)
#   - Open Drizzle Studio for visual database management (studio)
#   - Reset database with confirmation prompt (reset)
#   - Seed database with sample data for testing (seed)
#   - Show database status and migration information (status)
#   - Interactive confirmation for destructive operations
#
# USAGE:
#   ./scripts/db.sh [COMMAND]
#
# COMMANDS:
#   generate    - Generate new migration files from schema changes
#   migrate     - Apply pending migrations to the database
#   studio      - Open Drizzle Studio web interface for database management
#   reset       - Reset database (WARNING: Deletes all data)
#   seed        - Add sample data to database for testing
#   status      - Show database status and pending migrations
#
# PREREQUISITES:
#   - Project dependencies installed
#   - D1 database created and configured
#   - Authenticated with Cloudflare
#   - Schema files present in src/db/schema.ts
#
# DATABASE OPERATIONS:
#   - Migration generation from Drizzle schema
#   - SQLite D1 database operations
#   - Schema validation and application
#   - Data seeding with realistic test data
#   - Database reset with safety confirmations
#
# SAFETY FEATURES:
#   - Interactive confirmation for destructive operations
#   - Clear warnings for data loss operations
#   - Validation of database existence before operations
#   - Error handling with helpful messages
#
# SAMPLE DATA:
#   - Creates demo tenant with subdomain 'demo'
#   - Adds sample products with various price points
#   - Includes both published and unpublished products
#   - Uses realistic product data for testing
#
# =============================================================================

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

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
    echo "Database Management Script"
    echo ""
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Commands:"
    echo "  generate    Generate migrations from schema changes"
    echo "  migrate     Apply pending migrations to database"
    echo "  studio      Open Drizzle Studio for database management"
    echo "  reset       Reset database (WARNING: This will delete all data)"
    echo "  status      Show database status and pending migrations"
    echo "  seed        Seed database with sample data"
    echo ""
}

# Generate migrations
generate_migrations() {
    print_status "Generating migrations from schema changes..."
    npm run db:generate
    
    if [ $? -eq 0 ]; then
        print_success "Migrations generated successfully"
    else
        print_error "Failed to generate migrations"
        exit 1
    fi
}

# Apply migrations
apply_migrations() {
    print_status "Applying migrations to database..."
    npm run db:migrate
    
    if [ $? -eq 0 ]; then
        print_success "Migrations applied successfully"
    else
        print_error "Failed to apply migrations"
        exit 1
    fi
}

# Open Drizzle Studio
open_studio() {
    print_status "Opening Drizzle Studio..."
    print_warning "This will open a web interface for database management"
    
    # Check if better-sqlite3 is installed
    if ! npm list better-sqlite3 &> /dev/null; then
        print_warning "better-sqlite3 not found. Installing..."
        npm install better-sqlite3
    fi
    
    # Check if local D1 state exists
    if [ ! -d ".wrangler/state/v3/d1/miniflare-D1DatabaseObject" ]; then
        print_warning "Local D1 state not found. Starting dev server first to create local database..."
        print_status "Please run './scripts/start.sh dev' first to create the local database, then try again."
        exit 1
    fi
    
    npm run db:studio
}

# Reset database
reset_database() {
    print_warning "This will delete ALL data in your database!"
    read -p "Are you sure you want to continue? (y/N): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        print_status "Resetting database..."
        
        # Drop tables in correct order (child tables first, then parent tables)
        # This approach is more reliable than trying to parse the complex JSON output
        for table in inventory product_variants product_images product_categories products categories images site_settings sites users tenants; do
            print_status "Dropping table: $table"
            wrangler d1 execute shop-edge-db --command="DROP TABLE IF EXISTS $table;" || print_warning "Failed to drop $table (may not exist)"
        done
        
        # Drop any remaining tables that might exist (like old plans, subscriptions, domains)
        for table in plans subscriptions domains; do
            print_status "Dropping old table: $table"
            wrangler d1 execute shop-edge-db --command="DROP TABLE IF EXISTS $table;" || print_warning "Failed to drop $table (may not exist)"
        done
        
        # Apply migrations to recreate tables
        npm run db:migrate
        
        print_success "Database reset successfully"
    else
        print_status "Database reset cancelled"
    fi
}

# Show database status
show_status() {
    print_status "Database Status:"
    echo ""
    
    # Check if database exists
    if wrangler d1 list | grep -q "shop-edge-db"; then
        print_success "Remote database 'shop-edge-db' exists"
    else
        print_error "Remote database 'shop-edge-db' not found"
        exit 1
    fi
    
    # Check if local D1 state exists
    if [ -d ".wrangler/state/v3/d1/miniflare-D1DatabaseObject" ]; then
        print_success "Local D1 database state exists"
        print_status "Local database file: .wrangler/state/v3/d1/miniflare-D1DatabaseObject/"
    else
        print_warning "Local D1 database state not found"
        print_status "Run './scripts/start.sh dev' to create local database"
    fi
    
    # Check if better-sqlite3 is installed
    if npm list better-sqlite3 &> /dev/null; then
        print_success "better-sqlite3 is installed (Drizzle Studio ready)"
    else
        print_warning "better-sqlite3 not installed - Drizzle Studio may not work"
    fi
    
    # Show pending migrations
    print_status "Checking for pending migrations..."
    if [ -d "drizzle" ] && [ "$(ls -A drizzle/*.sql 2>/dev/null)" ]; then
        print_warning "Pending migrations found:"
        ls -la drizzle/*.sql
    else
        print_success "No pending migrations"
    fi
}

# Seed database with sample data
seed_database() {
    print_status "Seeding database with sample data..."
    
    # Create a sample tenant
    wrangler d1 execute shop-edge-db --command="
        INSERT OR IGNORE INTO tenants (id, name) 
        VALUES ('tenant-1', 'Demo Store');
    "
    
    # Create sample user
    wrangler d1 execute shop-edge-db --command="
        INSERT OR IGNORE INTO users (id, tenant_id, email, password_hash, role) 
        VALUES ('user-1', 'tenant-1', 'admin@demo.com', 'hashed_password_here', 'owner');
    "
    
    # Create sample site
    wrangler d1 execute shop-edge-db --command="
        INSERT OR IGNORE INTO sites (id, tenant_id, slug, title) 
        VALUES ('site-1', 'tenant-1', 'main', 'Demo Store');
    "
    
    # Create sample products
    wrangler d1 execute shop-edge-db --command="
        INSERT OR IGNORE INTO products (id, tenant_id, site_id, slug, title, description, status) VALUES
        ('product-1', 'tenant-1', 'site-1', 'sample-product-1', 'Sample Product 1', 'This is a sample product', 'active'),
        ('product-2', 'tenant-1', 'site-1', 'sample-product-2', 'Sample Product 2', 'Another sample product', 'active'),
        ('product-3', 'tenant-1', 'site-1', 'sample-product-3', 'Sample Product 3', 'Draft product', 'draft');
    "
    
    print_success "Sample data seeded successfully"
    print_status "You can now test the API with tenantId: tenant-1"
}

# Main script logic
case "${1:-}" in
    "generate")
        generate_migrations
        ;;
    "migrate")
        apply_migrations
        ;;
    "studio")
        open_studio
        ;;
    "reset")
        reset_database
        ;;
    "status")
        show_status
        ;;
    "seed")
        seed_database
        ;;
    *)
        show_usage
        exit 1
        ;;
esac
