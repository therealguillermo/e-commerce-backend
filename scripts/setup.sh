#!/bin/bash

# =============================================================================
# Shop Edge - Initial Setup Script
# =============================================================================
#
# DESCRIPTION:
#   This script performs the complete initial setup for the Shop Edge project,
#   including dependency installation, Cloudflare authentication, database
#   creation, and migration setup. It's designed to be run once when setting
#   up the project for the first time.
#
# FUNCTIONALITY:
#   - Validates Node.js version (requires v18+)
#   - Installs project dependencies via npm
#   - Installs Wrangler CLI globally if not present
#   - Verifies Cloudflare authentication
#   - Creates D1 database for local development
#   - Generates database migrations from schema
#   - Applies migrations to set up database tables
#   - Provides clear status messages and error handling
#
# USAGE:
#   ./scripts/setup.sh
#
# PREREQUISITES:
#   - Node.js v18 or later installed
#   - npm package manager
#   - Internet connection for package downloads
#   - Cloudflare account (for authentication)
#
# OUTPUT:
#   - Sets up complete development environment
#   - Creates local D1 database
#   - Applies database schema migrations
#   - Provides next steps for development
#
# ERROR HANDLING:
#   - Exits on any error (set -e)
#   - Validates prerequisites before proceeding
#   - Provides clear error messages for common issues
#   - Checks authentication before database operations
#
# =============================================================================

set -e  # Exit on any error

echo "🚀 Setting up Shop Edge for local development..."

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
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

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    print_error "Node.js is not installed. Please install Node.js v18 or later."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    print_error "Node.js version 18 or later is required. Current version: $(node -v)"
    exit 1
fi

print_success "Node.js $(node -v) is installed"

# Check if npm is installed
if ! command -v npm &> /dev/null; then
    print_error "npm is not installed."
    exit 1
fi

print_success "npm $(npm -v) is installed"

# Install dependencies
print_status "Installing dependencies..."
npm install

if [ $? -eq 0 ]; then
    print_success "Dependencies installed successfully"
else
    print_error "Failed to install dependencies"
    exit 1
fi

# Install additional dependencies for Drizzle Studio
print_status "Installing Drizzle Studio dependencies..."
npm install better-sqlite3

if [ $? -eq 0 ]; then
    print_success "Drizzle Studio dependencies installed successfully"
else
    print_warning "Failed to install better-sqlite3 - Drizzle Studio may not work properly"
fi

# Check if Wrangler is installed globally
if ! command -v wrangler &> /dev/null; then
    print_warning "Wrangler CLI is not installed globally"
    print_status "Installing Wrangler CLI globally..."
    npm install -g wrangler
    
    if [ $? -eq 0 ]; then
        print_success "Wrangler CLI installed successfully"
    else
        print_error "Failed to install Wrangler CLI"
        exit 1
    fi
else
    print_success "Wrangler CLI is already installed"
fi

# Check if user is logged into Cloudflare
print_status "Checking Cloudflare authentication..."
if ! wrangler whoami &> /dev/null; then
    print_warning "Not logged into Cloudflare. Please run 'wrangler login' to authenticate."
    echo "After logging in, run this script again to complete the setup."
    exit 1
fi

print_success "Authenticated with Cloudflare"

# Create D1 database if it doesn't exist
print_status "Setting up D1 database..."
if ! wrangler d1 list | grep -q "shop-edge-db"; then
    print_status "Creating D1 database 'shop-edge-db'..."
    DB_OUTPUT=$(wrangler d1 create shop-edge-db)
    DB_ID=$(echo "$DB_OUTPUT" | grep -o 'database_id = "[^"]*"' | cut -d'"' -f2)
    
    if [ -n "$DB_ID" ]; then
        print_success "Database created with ID: $DB_ID"
        print_warning "Please update your wrangler.toml with the database ID: $DB_ID"
    else
        print_error "Failed to create database"
        exit 1
    fi
else
    print_success "Database 'shop-edge-db' already exists"
fi

# Generate and apply migrations
print_status "Generating database migrations..."
npm run db:generate

if [ $? -eq 0 ]; then
    print_success "Migrations generated successfully"
else
    print_error "Failed to generate migrations"
    exit 1
fi

print_status "Applying database migrations..."
npm run db:migrate

if [ $? -eq 0 ]; then
    print_success "Database migrations applied successfully"
else
    print_error "Failed to apply migrations"
    exit 1
fi

echo ""
print_success "🎉 Setup complete! You can now start developing."
echo ""
echo "Next steps:"
echo "1. Run './scripts/dev.sh' to start the development server"
echo "2. Visit http://localhost:8787 to see your API"
echo "3. Check the README.md for more information"
echo ""
