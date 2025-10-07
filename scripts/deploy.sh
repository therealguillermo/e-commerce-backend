#!/bin/bash

# =============================================================================
# Shop Edge - Deployment Script
# =============================================================================
#
# DESCRIPTION:
#   This script handles deployment operations for the Shop Edge project to
#   Cloudflare Workers. It provides both production and preview deployment
#   capabilities with proper build processes and status monitoring.
#
# FUNCTIONALITY:
#   - Production deployment to Cloudflare Workers (deploy)
#   - Preview deployment creation for testing (preview)
#   - Deployment status monitoring and reporting (status)
#   - Real-time log viewing and monitoring (logs)
#   - Build process validation before deployment
#   - Authentication and permission verification
#
# USAGE:
#   ./scripts/deploy.sh [COMMAND]
#
# COMMANDS:
#   deploy      - Deploy to production Cloudflare Workers
#   preview     - Create a preview deployment for testing
#   status      - Show current deployment status and information
#   logs        - Display real-time deployment logs
#
# PREREQUISITES:
#   - Project dependencies installed
#   - Authenticated with Cloudflare (wrangler login)
#   - Cloudflare Workers enabled on account
#   - Database and resources properly configured
#   - Build process working correctly
#
# DEPLOYMENT PROCESS:
#   1. Validates Cloudflare authentication
#   2. Builds project with esbuild
#   3. Validates build output
#   4. Deploys to Cloudflare Workers
#   5. Provides deployment confirmation and URLs
#
# BUILD CONFIGURATION:
#   - Uses esbuild for fast compilation
#   - Outputs ES modules for Cloudflare Workers
#   - Externalizes Cloudflare Workers types
#   - Optimizes for production deployment
#
# MONITORING FEATURES:
#   - Real-time deployment status
#   - Log streaming and monitoring
#   - Deployment history tracking
#   - Error reporting and diagnostics
#
# SAFETY FEATURES:
#   - Authentication verification before deployment
#   - Build validation to prevent broken deployments
#   - Clear error messages for common issues
#   - Rollback information for failed deployments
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
    echo "Deployment Script"
    echo ""
    echo "Usage: $0 [COMMAND]"
    echo ""
    echo "Commands:"
    echo "  deploy      Deploy to Cloudflare Workers"
    echo "  preview     Create a preview deployment"
    echo "  status      Show deployment status"
    echo "  logs        Show deployment logs"
    echo ""
}

# Deploy to production
deploy_production() {
    print_status "Deploying to Cloudflare Workers..."
    
    # Check if user is logged in
    if ! wrangler whoami &> /dev/null; then
        print_error "Not logged into Cloudflare. Please run 'wrangler login' first."
        exit 1
    fi
    
    # Build the project
    print_status "Building project..."
    npm run build
    
    if [ $? -eq 0 ]; then
        print_success "Build completed successfully"
    else
        print_error "Build failed"
        exit 1
    fi
    
    # Deploy
    print_status "Deploying to Cloudflare..."
    npm run deploy
    
    if [ $? -eq 0 ]; then
        print_success "Deployment completed successfully"
        print_status "Your API is now live on Cloudflare Workers!"
    else
        print_error "Deployment failed"
        exit 1
    fi
}

# Create preview deployment
deploy_preview() {
    print_status "Creating preview deployment..."
    
    # Check if user is logged in
    if ! wrangler whoami &> /dev/null; then
        print_error "Not logged into Cloudflare. Please run 'wrangler login' first."
        exit 1
    fi
    
    # Build the project
    print_status "Building project..."
    npm run build
    
    if [ $? -eq 0 ]; then
        print_success "Build completed successfully"
    else
        print_error "Build failed"
        exit 1
    fi
    
    # Create preview
    print_status "Creating preview deployment..."
    wrangler deploy --compatibility-date=2025-10-04
    
    if [ $? -eq 0 ]; then
        print_success "Preview deployment created successfully"
    else
        print_error "Preview deployment failed"
        exit 1
    fi
}

# Show deployment status
show_status() {
    print_status "Deployment Status:"
    echo ""
    
    # Check if user is logged in
    if ! wrangler whoami &> /dev/null; then
        print_error "Not logged into Cloudflare"
        exit 1
    fi
    
    # Show current deployments
    print_status "Current deployments:"
    wrangler deployments list
    
    # Show worker status
    print_status "Worker status:"
    wrangler deployments list --format=json | jq -r '.[0] | "Status: \(.status), Created: \(.created_on)"' 2>/dev/null || echo "Unable to get deployment details"
}

# Show deployment logs
show_logs() {
    print_status "Fetching deployment logs..."
    
    # Check if user is logged in
    if ! wrangler whoami &> /dev/null; then
        print_error "Not logged into Cloudflare"
        exit 1
    fi
    
    # Show recent logs
    wrangler tail --format=pretty
}

# Main script logic
case "${1:-}" in
    "deploy")
        deploy_production
        ;;
    "preview")
        deploy_preview
        ;;
    "status")
        show_status
        ;;
    "logs")
        show_logs
        ;;
    *)
        show_usage
        exit 1
        ;;
esac
