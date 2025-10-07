#!/bin/bash

# =============================================================================
# Shop Edge - Master Development Script
# =============================================================================
#
# DESCRIPTION:
#   This is the master script that provides a unified interface for all
#   development operations in the Shop Edge project. It acts as a central
#   command hub, routing commands to the appropriate specialized scripts
#   and providing a consistent user experience across all development tasks.
#
# FUNCTIONALITY:
#   - Unified command interface for all development operations
#   - Command routing to specialized scripts (setup, dev, db, deploy)
#   - Beautiful ASCII art header and colored output
#   - Comprehensive help system with command descriptions
#   - Error handling and validation for all operations
#   - Consistent user experience across all scripts
#
# USAGE:
#   ./scripts/start.sh [COMMAND] [SUBCOMMAND]
#
# DEVELOPMENT COMMANDS:
#   setup       - Initial project setup (first time only)
#   dev         - Start development server with hot reload
#   build       - Build project for production deployment
#   clean       - Clean build artifacts and cache
#
# DATABASE COMMANDS:
#   db:generate - Generate migrations from schema changes
#   db:migrate  - Apply pending migrations to database
#   db:studio   - Open Drizzle Studio for database management
#   db:reset    - Reset database (WARNING: deletes all data)
#   db:seed     - Add sample data to database for testing
#   db:status   - Show database status and pending migrations
#
# DEPLOYMENT COMMANDS:
#   deploy      - Deploy to production Cloudflare Workers
#   preview     - Create preview deployment for testing
#   status      - Show deployment status and information
#   logs        - Display real-time deployment logs
#
# ENVIRONMENT COMMANDS:
#   env:switch  - Switch between local and remote environments
#   env:migrate - Apply migrations to specified environment
#   env:seed    - Seed data to specified environment
#   env:status  - Show environment status
#   env:sync    - Sync local and remote schemas
#
# UTILITY COMMANDS:
#   test        - Run project tests (when available)
#   help        - Show comprehensive help information
#
# SCRIPT ARCHITECTURE:
#   - Routes commands to specialized scripts in ./scripts/ directory
#   - Maintains consistent error handling across all operations
#   - Provides unified help system and command validation
#   - Handles command parsing and argument passing
#
# PREREQUISITES:
#   - All specialized scripts must be present and executable
#   - Project structure must be properly set up
#   - Dependencies installed for most operations
#
# ERROR HANDLING:
#   - Validates command existence before execution
#   - Provides helpful error messages for invalid commands
#   - Maintains consistent error reporting across all operations
#   - Graceful handling of script execution failures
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
    echo "║                    Shop Edge Development                     ║"
    echo "║                                                              ║"
    echo "║  🚀 Multi-tenant E-commerce API with Cloudflare Workers     ║"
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
    echo "Development Commands:"
    echo "  setup       Initial project setup (first time only)"
    echo "  dev         Start development server"
    echo "  build       Build project for production"
    echo ""
    echo "Database Commands:"
    echo "  db:generate Generate migrations from schema"
    echo "  db:migrate  Apply database migrations"
    echo "  db:studio   Open database management UI"
    echo "  db:reset    Reset database (WARNING: deletes all data)"
    echo "  db:seed     Add sample data to database"
    echo "  db:status   Show database status"
    echo ""
    echo "Deployment Commands:"
    echo "  deploy      Deploy to Cloudflare Workers"
    echo "  preview     Create preview deployment"
    echo "  status      Show deployment status"
    echo "  logs        Show deployment logs"
    echo ""
    echo "Utility Commands:"
    echo "  test        Run tests (when available)"
    echo "  clean      Clean build artifacts"
    echo "  help        Show this help message"
    echo ""
}

# Setup command
run_setup() {
    print_status "Running initial setup..."
    ./scripts/setup.sh
}

# Development server
run_dev() {
    print_status "Starting development server..."
    ./scripts/dev.sh
}

# Build project
run_build() {
    print_status "Building project..."
    npm run build
    
    if [ $? -eq 0 ]; then
        print_success "Build completed successfully"
    else
        print_error "Build failed"
        exit 1
    fi
}

# Database commands
run_db_command() {
    local command=$1
    case $command in
        "generate")
            ./scripts/db.sh generate
            ;;
        "migrate")
            ./scripts/db.sh migrate
            ;;
        "studio")
            ./scripts/db.sh studio
            ;;
        "reset")
            ./scripts/db.sh reset
            ;;
        "seed")
            ./scripts/db.sh seed
            ;;
        "status")
            ./scripts/db.sh status
            ;;
        *)
            print_error "Unknown database command: $command"
            echo "Available commands: generate, migrate, studio, reset, seed, status"
            exit 1
            ;;
    esac
}

# Deployment commands
run_deploy_command() {
    local command=$1
    case $command in
        "deploy")
            ./scripts/deploy.sh deploy
            ;;
        "preview")
            ./scripts/deploy.sh preview
            ;;
        "status")
            ./scripts/deploy.sh status
            ;;
        "logs")
            ./scripts/deploy.sh logs
            ;;
        *)
            print_error "Unknown deployment command: $command"
            echo "Available commands: deploy, preview, status, logs"
            exit 1
            ;;
    esac
}

# Test command
run_test() {
    print_status "Running tests..."
    if [ -f "package.json" ] && grep -q '"test"' package.json; then
        npm test
    else
        print_warning "No tests configured yet"
    fi
}

# Clean command
run_clean() {
    print_status "Cleaning build artifacts..."
    rm -rf dist/
    rm -rf node_modules/.cache/
    print_success "Clean completed"
}

# Main script logic
case "${1:-}" in
    "setup")
        run_setup
        ;;
    "dev")
        run_dev
        ;;
    "build")
        run_build
        ;;
    "db:generate")
        run_db_command "generate"
        ;;
    "db:migrate")
        run_db_command "migrate"
        ;;
    "db:studio")
        run_db_command "studio"
        ;;
    "db:reset")
        run_db_command "reset"
        ;;
    "db:seed")
        run_db_command "seed"
        ;;
    "db:status")
        run_db_command "status"
        ;;
    "deploy")
        run_deploy_command "deploy"
        ;;
    "preview")
        run_deploy_command "preview"
        ;;
    "status")
        run_deploy_command "status"
        ;;
    "logs")
        run_deploy_command "logs"
        ;;
    "env:switch")
        ./scripts/env.sh switch "${2:-local}"
        ;;
    "env:migrate")
        ./scripts/env.sh migrate "${2:-local}"
        ;;
    "env:seed")
        ./scripts/env.sh seed "${2:-local}"
        ;;
    "env:status")
        ./scripts/env.sh status
        ;;
    "env:sync")
        ./scripts/env.sh sync
        ;;
    "test")
        run_test
        ;;
    "clean")
        run_clean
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
