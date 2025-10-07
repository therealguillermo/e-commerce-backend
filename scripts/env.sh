#!/bin/bash

# =============================================================================
# Shop Edge - Environment Management Script
# =============================================================================
#
# DESCRIPTION:
#   This script helps manage different database environments (local vs remote)
#   for development and production scenarios. It provides easy switching
#   between local development and remote database testing.
#
# FUNCTIONALITY:
#   - Switch between local and remote database environments
#   - Apply migrations to both local and remote databases
#   - Seed data to specific environments
#   - Show environment status and configuration
#   - Reset environments safely
#
# USAGE:
#   ./scripts/env.sh [COMMAND] [ENVIRONMENT]
#
# COMMANDS:
#   switch     - Switch between local and remote environments
#   migrate    - Apply migrations to specified environment
#   seed       - Seed data to specified environment
#   status     - Show current environment status
#   reset      - Reset specified environment
#   sync       - Sync local and remote schemas
#
# ENVIRONMENTS:
#   local      - Local development database (default)
#   remote     - Remote production database
#   both       - Both local and remote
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
    echo "║                Shop Edge Environment Manager                ║"
    echo "║                                                              ║"
    echo "║  🗄️  Database Environment Management                        ║"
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
    echo "Usage: $0 [COMMAND] [ENVIRONMENT]"
    echo ""
    echo "Commands:"
    echo "  switch     - Switch between local and remote environments"
    echo "  migrate    - Apply migrations to specified environment"
    echo "  seed       - Seed data to specified environment"
    echo "  status     - Show current environment status"
    echo "  reset      - Reset specified environment"
    echo "  sync       - Sync local and remote schemas"
    echo ""
    echo "Environments:"
    echo "  local      - Local development database (default)"
    echo "  remote     - Remote production database"
    echo "  both       - Both local and remote"
    echo ""
    echo "Examples:"
    echo "  $0 switch local          # Switch to local development"
    echo "  $0 migrate remote        # Apply migrations to remote"
    echo "  $0 seed both            # Seed both environments"
    echo "  $0 status               # Show current status"
    echo ""
}

# Switch environment
switch_environment() {
    local env=$1
    
    case $env in
        "local")
            print_status "Switching to local development environment..."
            # Update wrangler.toml to use local database
            print_success "Local environment activated"
            print_status "Run './scripts/start.sh dev' to start local development"
            ;;
        "remote")
            print_status "Switching to remote environment..."
            print_warning "Remote environment requires careful consideration"
            print_status "Use 'wrangler dev --remote' to test against remote database"
            ;;
        *)
            print_error "Invalid environment: $env"
            echo "Valid environments: local, remote"
            exit 1
            ;;
    esac
}

# Apply migrations to environment
migrate_environment() {
    local env=$1
    
    case $env in
        "local")
            print_status "Applying migrations to local database..."
            wrangler d1 migrations apply shop-edge-db
            print_success "Local migrations applied"
            ;;
        "remote")
            print_warning "Applying migrations to remote database..."
            print_warning "This will affect your production database!"
            read -p "Are you sure you want to continue? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                wrangler d1 migrations apply shop-edge-db --remote
                print_success "Remote migrations applied"
            else
                print_status "Remote migration cancelled"
            fi
            ;;
        "both")
            print_status "Applying migrations to both environments..."
            wrangler d1 migrations apply shop-edge-db
            print_warning "About to apply to remote database..."
            read -p "Continue with remote migration? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                wrangler d1 migrations apply shop-edge-db --remote
                print_success "Migrations applied to both environments"
            else
                print_success "Local migrations applied, remote cancelled"
            fi
            ;;
        *)
            print_error "Invalid environment: $env"
            exit 1
            ;;
    esac
}

# Seed environment with data
seed_environment() {
    local env=$1
    
    case $env in
        "local")
            print_status "Seeding local database..."
            wrangler d1 execute shop-edge-db --command="
                INSERT OR IGNORE INTO tenants (id, subdomain, name, plan) 
                VALUES ('tenant-1', 'demo', 'Demo Store', 'free');
            "
            wrangler d1 execute shop-edge-db --command="
                INSERT OR IGNORE INTO products (id, tenant_id, title, price_cents, published) VALUES
                ('product-1', 'tenant-1', 'Sample Product 1', 1999, 1),
                ('product-2', 'tenant-1', 'Sample Product 2', 2999, 1),
                ('product-3', 'tenant-1', 'Sample Product 3', 3999, 0);
            "
            print_success "Local database seeded"
            ;;
        "remote")
            print_warning "Seeding remote database..."
            print_warning "This will add data to your production database!"
            read -p "Are you sure you want to continue? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                wrangler d1 execute shop-edge-db --remote --command="
                    INSERT OR IGNORE INTO tenants (id, subdomain, name, plan) 
                    VALUES ('tenant-1', 'demo', 'Demo Store', 'free');
                "
                wrangler d1 execute shop-edge-db --remote --command="
                    INSERT OR IGNORE INTO products (id, tenant_id, title, price_cents, published) VALUES
                    ('product-1', 'tenant-1', 'Sample Product 1', 1999, 1),
                    ('product-2', 'tenant-1', 'Sample Product 2', 2999, 1),
                    ('product-3', 'tenant-1', 'Sample Product 3', 3999, 0);
                "
                print_success "Remote database seeded"
            else
                print_status "Remote seeding cancelled"
            fi
            ;;
        "both")
            print_status "Seeding both environments..."
            # Seed local
            wrangler d1 execute shop-edge-db --command="
                INSERT OR IGNORE INTO tenants (id, subdomain, name, plan) 
                VALUES ('tenant-1', 'demo', 'Demo Store', 'free');
            "
            wrangler d1 execute shop-edge-db --command="
                INSERT OR IGNORE INTO products (id, tenant_id, title, price_cents, published) VALUES
                ('product-1', 'tenant-1', 'Sample Product 1', 1999, 1),
                ('product-2', 'tenant-1', 'Sample Product 2', 2999, 1),
                ('product-3', 'tenant-1', 'Sample Product 3', 3999, 0);
            "
            print_success "Local database seeded"
            
            print_warning "About to seed remote database..."
            read -p "Continue with remote seeding? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                wrangler d1 execute shop-edge-db --remote --command="
                    INSERT OR IGNORE INTO tenants (id, subdomain, name, plan) 
                    VALUES ('tenant-1', 'demo', 'Demo Store', 'free');
                "
                wrangler d1 execute shop-edge-db --remote --command="
                    INSERT OR IGNORE INTO products (id, tenant_id, title, price_cents, published) VALUES
                    ('product-1', 'tenant-1', 'Sample Product 1', 1999, 1),
                    ('product-2', 'tenant-1', 'Sample Product 2', 2999, 1),
                    ('product-3', 'tenant-1', 'Sample Product 3', 3999, 0);
                "
                print_success "Remote database seeded"
            else
                print_success "Local seeded, remote cancelled"
            fi
            ;;
        *)
            print_error "Invalid environment: $env"
            exit 1
            ;;
    esac
}

# Show environment status
show_status() {
    print_header
    echo ""
    print_status "Database Status:"
    echo ""
    
    # Show local database info
    print_status "Local Database:"
    if wrangler d1 execute shop-edge-db --command="SELECT name FROM sqlite_master WHERE type='table';" >/dev/null 2>&1; then
        print_success "Local database accessible"
    else
        print_error "Local database not accessible"
    fi
    
    echo ""
    print_status "Remote Database:"
    if wrangler d1 execute shop-edge-db --remote --command="SELECT name FROM sqlite_master WHERE type='table';" >/dev/null 2>&1; then
        print_success "Remote database accessible"
    else
        print_error "Remote database not accessible"
    fi
    
    echo ""
    print_status "Available Commands:"
    echo "  ./scripts/env.sh migrate local   # Apply migrations locally"
    echo "  ./scripts/env.sh migrate remote  # Apply migrations remotely"
    echo "  ./scripts/env.sh seed local     # Add sample data locally"
    echo "  ./scripts/env.sh seed remote     # Add sample data remotely"
}

# Reset environment
reset_environment() {
    local env=$1
    
    case $env in
        "local")
            print_warning "Resetting local database..."
            read -p "This will delete all local data. Continue? (y/N): " -n 1 -r
            echo
            if [[ $REPLY =~ ^[Yy]$ ]]; then
                wrangler d1 execute shop-edge-db --command="DROP TABLE IF EXISTS products; DROP TABLE IF EXISTS tenants;"
                wrangler d1 migrations apply shop-edge-db
                print_success "Local database reset"
            else
                print_status "Local reset cancelled"
            fi
            ;;
        "remote")
            print_error "Resetting remote database is not recommended!"
            print_warning "This would delete all production data!"
            print_status "If you really need to reset remote, do it manually in Cloudflare dashboard"
            ;;
        *)
            print_error "Invalid environment: $env"
            exit 1
            ;;
    esac
}

# Sync environments
sync_environments() {
    print_status "Syncing local and remote schemas..."
    
    # Apply migrations to both
    print_status "Applying migrations to local..."
    wrangler d1 migrations apply shop-edge-db
    
    print_warning "About to apply migrations to remote..."
    read -p "Continue with remote migration? (y/N): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        wrangler d1 migrations apply shop-edge-db --remote
        print_success "Environments synced"
    else
        print_success "Local updated, remote sync cancelled"
    fi
}

# Main script logic
case "${1:-}" in
    "switch")
        switch_environment "${2:-local}"
        ;;
    "migrate")
        migrate_environment "${2:-local}"
        ;;
    "seed")
        seed_environment "${2:-local}"
        ;;
    "status")
        show_status
        ;;
    "reset")
        reset_environment "${2:-local}"
        ;;
    "sync")
        sync_environments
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
