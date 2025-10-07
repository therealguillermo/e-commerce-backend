#!/bin/bash

# =============================================================================
# Shop Edge API Testing Script
# =============================================================================
#
# This script provides quick testing commands for your API endpoints.
# Make sure your development server is running (./scripts/dev.sh) before using.
#
# Usage: ./test-api.sh [command]
#
# Commands:
#   health     - Test health endpoints
#   products   - Test products endpoints (requires tenantId)
#   all        - Test all endpoints
#   help       - Show this help message
#
# =============================================================================

BASE_URL="http://localhost:8787"
TENANT_ID="test-tenant-123"  # Change this to your actual tenant ID
PRODUCT_ID="test-product-456"  # Change this to an actual product ID

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

print_header() {
    echo -e "${BLUE}========================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}========================================${NC}"
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_info() {
    echo -e "${YELLOW}ℹ️  $1${NC}"
}

test_health() {
    print_header "Testing Health Endpoints"
    
    echo "Testing root endpoint..."
    if curl -s "$BASE_URL/" > /dev/null; then
        print_success "Root endpoint is working"
        echo "Response:"
        curl -s "$BASE_URL/" | jq . 2>/dev/null || curl -s "$BASE_URL/"
    else
        print_error "Root endpoint failed"
    fi
    
    echo ""
    echo "Testing API health endpoint..."
    if curl -s "$BASE_URL/api/health" > /dev/null; then
        print_success "API health endpoint is working"
        echo "Response:"
        curl -s "$BASE_URL/api/health" | jq . 2>/dev/null || curl -s "$BASE_URL/api/health"
    else
        print_error "API health endpoint failed"
    fi
}

test_products() {
    print_header "Testing Products Endpoints"
    
    print_info "Using tenant ID: $TENANT_ID"
    print_info "Using product ID: $PRODUCT_ID"
    
    echo ""
    echo "Testing GET /api/products (get all products)..."
    if curl -s "$BASE_URL/api/products?tenantId=$TENANT_ID" > /dev/null; then
        print_success "Get all products endpoint is working"
        echo "Response:"
        curl -s "$BASE_URL/api/products?tenantId=$TENANT_ID" | jq . 2>/dev/null || curl -s "$BASE_URL/api/products?tenantId=$TENANT_ID"
    else
        print_error "Get all products endpoint failed"
    fi
    
    echo ""
    echo "Testing GET /api/products/:id (get single product)..."
    if curl -s "$BASE_URL/api/products/$PRODUCT_ID" > /dev/null; then
        print_success "Get single product endpoint is working"
        echo "Response:"
        curl -s "$BASE_URL/api/products/$PRODUCT_ID" | jq . 2>/dev/null || curl -s "$BASE_URL/api/products/$PRODUCT_ID"
    else
        print_error "Get single product endpoint failed"
    fi
    
    echo ""
    echo "Testing POST /api/products (create product)..."
    PRODUCT_DATA='{
        "tenantId": "'$TENANT_ID'",
        "title": "Test Product from Script",
        "priceCents": 2999,
        "imageKey": "test-image-key",
        "published": true
    }'
    
    if curl -s -X POST "$BASE_URL/api/products" \
        -H "Content-Type: application/json" \
        -d "$PRODUCT_DATA" > /dev/null; then
        print_success "Create product endpoint is working"
        echo "Response:"
        curl -s -X POST "$BASE_URL/api/products" \
            -H "Content-Type: application/json" \
            -d "$PRODUCT_DATA" | jq . 2>/dev/null || curl -s -X POST "$BASE_URL/api/products" \
            -H "Content-Type: application/json" \
            -d "$PRODUCT_DATA"
    else
        print_error "Create product endpoint failed"
    fi
}

test_all() {
    test_health
    echo ""
    test_products
}

show_help() {
    echo "Shop Edge API Testing Script"
    echo ""
    echo "Usage: ./test-api.sh [command]"
    echo ""
    echo "Commands:"
    echo "  health     - Test health endpoints"
    echo "  products   - Test products endpoints"
    echo "  all        - Test all endpoints"
    echo "  help       - Show this help message"
    echo ""
    echo "Prerequisites:"
    echo "  - Development server must be running (./scripts/dev.sh)"
    echo "  - curl must be installed"
    echo "  - jq is recommended for pretty JSON output"
    echo ""
    echo "Configuration:"
    echo "  - Edit TENANT_ID and PRODUCT_ID variables in this script"
    echo "  - Current TENANT_ID: $TENANT_ID"
    echo "  - Current PRODUCT_ID: $PRODUCT_ID"
}

# Main script logic
case "${1:-help}" in
    "health")
        test_health
        ;;
    "products")
        test_products
        ;;
    "all")
        test_all
        ;;
    "help"|*)
        show_help
        ;;
esac
