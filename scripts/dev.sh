#!/bin/bash

# =============================================================================
# Shop Edge - Development Server Script
# =============================================================================
#
# DESCRIPTION:
#   This script starts the Cloudflare Workers development server with proper
#   configuration and environment setup. It includes pre-flight checks to
#   ensure the development environment is ready before starting the server.
#
# FUNCTIONALITY:
#   - Validates that dependencies are installed
#   - Checks Cloudflare authentication status
#   - Verifies D1 database exists and is configured
#   - Starts Wrangler development server with hot reload
#   - Provides clear status messages and server information
#   - Handles graceful shutdown with Ctrl+C
#
# USAGE:
#   ./scripts/dev.sh
#
# PREREQUISITES:
#   - Project must be set up (run ./scripts/setup.sh first)
#   - Dependencies installed (node_modules directory exists)
#   - Authenticated with Cloudflare (wrangler login completed)
#   - D1 database created and configured
#
# OUTPUT:
#   - Starts development server on http://localhost:8787
#   - Enables hot reload for code changes
#   - Provides server status and endpoint information
#   - Shows real-time logs and error messages
#
# DEVELOPMENT FEATURES:
#   - Hot reload for instant code changes
#   - Local D1 database access
#   - KV namespace simulation
#   - R2 bucket simulation
#   - Full Cloudflare Workers runtime simulation
#
# ERROR HANDLING:
#   - Validates prerequisites before starting
#   - Provides helpful error messages for common issues
#   - Exits gracefully on authentication or database errors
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

echo "🚀 Starting Shop Edge development server..."

# Check if dependencies are installed
if [ ! -d "node_modules" ]; then
    print_warning "Dependencies not found. Installing..."
    npm install
fi

# Check if better-sqlite3 is installed (required for Drizzle Studio)
if ! npm list better-sqlite3 &> /dev/null; then
    print_warning "better-sqlite3 not found. Installing..."
    npm install better-sqlite3
fi

# Check if user is logged into Cloudflare
if ! wrangler whoami &> /dev/null; then
    print_error "Not logged into Cloudflare. Please run 'wrangler login' first."
    exit 1
fi

# Check if database exists
if ! wrangler d1 list | grep -q "shop-edge-db"; then
    print_error "Database 'shop-edge-db' not found. Please run './scripts/setup.sh' first."
    exit 1
fi

# Apply migrations to local D1 database (ensures schema is up to date)
print_status "Applying migrations to local D1 database..."
if wrangler d1 migrations apply shop-edge-db --local &> /dev/null; then
    print_success "Migrations applied successfully"
else
    print_warning "No new migrations to apply (or database already up to date)"
fi

print_status "Starting development server..."
print_status "Server will be available at: http://localhost:8787"
print_status "Local D1 database persisted to: .wrangler/state/v3/d1/"
print_status "Drizzle Studio will be available at: https://local.drizzle.studio"
print_status ""
print_status "Note: Using --local --persist-to=.wrangler/state to maintain D1 bindings across hot reloads"
print_status "      This ensures finance endpoints (and all routes) work after code changes"
print_status ""
print_status "Press Ctrl+C to stop the server"
echo ""

# Start the development server
npm run dev
