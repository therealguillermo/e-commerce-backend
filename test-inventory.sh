#!/bin/bash

# Inventory Endpoint Test Script
# This script tests the complete inventory flow:
# 1. Register a test account
# 2. Create a site
# 3. Create products
# 4. Test inventory endpoints

set -e

BASE_URL="http://localhost:8787"
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_status() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Check if server is running
print_status "Checking if server is running..."
if ! curl -s "${BASE_URL}/api/health" > /dev/null; then
    print_error "Server is not running. Please start it with: ./scripts/start.sh dev"
    exit 1
fi
print_success "Server is running"

# Step 1: Register test account
print_status "Step 1: Registering test account..."
REGISTER_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/tenants/register" \
  -H "Content-Type: application/json" \
  -d '{
    "tenantName": "Test Inventory Tenant",
    "email": "test-inventory-'$(date +%s)'@example.com",
    "password": "TestPass123!"
  }')

ACCESS_TOKEN=$(echo "$REGISTER_RESPONSE" | grep -o '"accessToken":"[^"]*' | cut -d'"' -f4)
TENANT_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"tenantId":"[^"]*' | cut -d'"' -f4)

if [ -z "$ACCESS_TOKEN" ]; then
    print_error "Failed to register account. Response: $REGISTER_RESPONSE"
    exit 1
fi

print_success "Account registered successfully"
print_status "Access Token: ${ACCESS_TOKEN:0:20}..."
print_status "Tenant ID: $TENANT_ID"

# Step 2: Create a site
print_status "Step 2: Creating site..."
SITE_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/sites" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "slug": "test-inventory-site-'$(date +%s)'",
    "title": "Test Inventory Site",
    "url": "https://test-inventory.example.com"
  }')

SITE_ID=$(echo "$SITE_RESPONSE" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

if [ -z "$SITE_ID" ]; then
    print_error "Failed to create site. Response: $SITE_RESPONSE"
    exit 1
fi

print_success "Site created successfully"
print_status "Site ID: $SITE_ID"

# Step 3: Get categories (to get the Main category ID)
print_status "Step 3: Getting categories..."
CATEGORIES_RESPONSE=$(curl -s -X GET "${BASE_URL}/api/categories?tenantId=${TENANT_ID}&siteId=${SITE_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN")

CATEGORY_ID=$(echo "$CATEGORIES_RESPONSE" | grep -o '"id":"[^"]*' | head -1 | cut -d'"' -f4)

if [ -z "$CATEGORY_ID" ]; then
    print_error "Failed to get categories. Response: $CATEGORIES_RESPONSE"
    exit 1
fi

print_success "Found category"
print_status "Category ID: $CATEGORY_ID"

# Step 4: Create products
print_status "Step 4: Creating products..."

# Product 1
PRODUCT1_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/products" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "'"$SITE_ID"'",
    "categoryId": "'"$CATEGORY_ID"'",
    "slug": "test-product-1-'$(date +%s)'",
    "title": "Test Product 1",
    "description": "First test product",
    "status": "active",
    "priceAmountCents": 1999,
    "currencyCode": "USD",
    "sku": "TEST-001"
  }')

PRODUCT1_ID=$(echo "$PRODUCT1_RESPONSE" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

if [ -z "$PRODUCT1_ID" ]; then
    print_error "Failed to create product 1. Response: $PRODUCT1_RESPONSE"
    exit 1
fi

print_success "Product 1 created: $PRODUCT1_ID"

# Product 2
PRODUCT2_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/products" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "'"$SITE_ID"'",
    "categoryId": "'"$CATEGORY_ID"'",
    "slug": "test-product-2-'$(date +%s)'",
    "title": "Test Product 2",
    "description": "Second test product",
    "status": "active",
    "priceAmountCents": 2999,
    "currencyCode": "USD",
    "sku": "TEST-002"
  }')

PRODUCT2_ID=$(echo "$PRODUCT2_RESPONSE" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

if [ -z "$PRODUCT2_ID" ]; then
    print_error "Failed to create product 2. Response: $PRODUCT2_RESPONSE"
    exit 1
fi

print_success "Product 2 created: $PRODUCT2_ID"

# Product 3
PRODUCT3_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/products" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "siteId": "'"$SITE_ID"'",
    "categoryId": "'"$CATEGORY_ID"'",
    "slug": "test-product-3-'$(date +%s)'",
    "title": "Test Product 3",
    "description": "Third test product",
    "status": "active",
    "priceAmountCents": 3999,
    "currencyCode": "USD",
    "sku": "TEST-003"
  }')

PRODUCT3_ID=$(echo "$PRODUCT3_RESPONSE" | grep -o '"id":"[^"]*' | cut -d'"' -f4)

if [ -z "$PRODUCT3_ID" ]; then
    print_error "Failed to create product 3. Response: $PRODUCT3_RESPONSE"
    exit 1
fi

print_success "Product 3 created: $PRODUCT3_ID"

# Step 5: Test Inventory Endpoints
echo ""
print_status "========================================="
print_status "Step 5: Testing Inventory Endpoints"
print_status "========================================="

# 5.1: Create or update inventory for Product 1
print_status "5.1: Setting inventory for Product 1 (quantity: 100)..."
# Try POST first, if it fails with "already exists", use PUT
INVENTORY1_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/inventory" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "productId": "'"$PRODUCT1_ID"'",
    "siteId": "'"$SITE_ID"'",
    "quantity": 100,
    "safetyStock": 10
  }')

if echo "$INVENTORY1_RESPONSE" | grep -q '"inventory"'; then
    print_success "Inventory created for Product 1"
    echo "$INVENTORY1_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$INVENTORY1_RESPONSE"
elif echo "$INVENTORY1_RESPONSE" | grep -q "already exists"; then
    print_warning "Inventory already exists, updating instead..."
    INVENTORY1_RESPONSE=$(curl -s -X PUT "${BASE_URL}/api/inventory/${PRODUCT1_ID}" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json" \
      -d '{
        "quantity": 100,
        "safetyStock": 10
      }')
    if echo "$INVENTORY1_RESPONSE" | grep -q '"inventory"'; then
        print_success "Inventory updated for Product 1"
        echo "$INVENTORY1_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$INVENTORY1_RESPONSE"
    else
        print_error "Failed to update inventory for Product 1. Response: $INVENTORY1_RESPONSE"
    fi
else
    print_error "Failed to create inventory for Product 1. Response: $INVENTORY1_RESPONSE"
fi

# 5.2: Create or update inventory for Product 2 (unlimited)
print_status "5.2: Setting inventory for Product 2 (quantity: -1, unlimited)..."
INVENTORY2_RESPONSE=$(curl -s -X POST "${BASE_URL}/api/inventory" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "productId": "'"$PRODUCT2_ID"'",
    "siteId": "'"$SITE_ID"'",
    "quantity": -1,
    "safetyStock": 0
  }')

if echo "$INVENTORY2_RESPONSE" | grep -q '"inventory"'; then
    print_success "Unlimited inventory created for Product 2"
    echo "$INVENTORY2_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$INVENTORY2_RESPONSE"
elif echo "$INVENTORY2_RESPONSE" | grep -q "already exists"; then
    print_warning "Inventory already exists, updating to unlimited instead..."
    INVENTORY2_RESPONSE=$(curl -s -X PUT "${BASE_URL}/api/inventory/${PRODUCT2_ID}" \
      -H "Authorization: Bearer $ACCESS_TOKEN" \
      -H "Content-Type: application/json" \
      -d '{
        "quantity": -1,
        "safetyStock": 0
      }')
    if echo "$INVENTORY2_RESPONSE" | grep -q '"inventory"'; then
        print_success "Inventory updated to unlimited for Product 2"
        echo "$INVENTORY2_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$INVENTORY2_RESPONSE"
    else
        print_error "Failed to update inventory for Product 2. Response: $INVENTORY2_RESPONSE"
    fi
else
    print_error "Failed to create inventory for Product 2. Response: $INVENTORY2_RESPONSE"
fi

# 5.3: Get inventory for Product 1
print_status "5.3: Getting inventory for Product 1..."
GET_INVENTORY1=$(curl -s -X GET "${BASE_URL}/api/inventory/${PRODUCT1_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$GET_INVENTORY1" | grep -q '"inventory"'; then
    print_success "Retrieved inventory for Product 1"
    echo "$GET_INVENTORY1" | python3 -m json.tool 2>/dev/null || echo "$GET_INVENTORY1"
else
    print_error "Failed to get inventory for Product 1. Response: $GET_INVENTORY1"
fi

# 5.4: Update inventory for Product 1
print_status "5.4: Updating inventory for Product 1 (quantity: 150)..."
UPDATE_INVENTORY1=$(curl -s -X PUT "${BASE_URL}/api/inventory/${PRODUCT1_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 150,
    "safetyStock": 15
  }')

if echo "$UPDATE_INVENTORY1" | grep -q '"inventory"'; then
    print_success "Updated inventory for Product 1"
    echo "$UPDATE_INVENTORY1" | python3 -m json.tool 2>/dev/null || echo "$UPDATE_INVENTORY1"
else
    print_error "Failed to update inventory for Product 1. Response: $UPDATE_INVENTORY1"
fi

# 5.5: List all inventory
print_status "5.5: Listing all inventory records..."
LIST_INVENTORY=$(curl -s -X GET "${BASE_URL}/api/inventory?siteId=${SITE_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN")

if echo "$LIST_INVENTORY" | grep -q '"inventories"'; then
    print_success "Retrieved inventory list"
    echo "$LIST_INVENTORY" | python3 -m json.tool 2>/dev/null || echo "$LIST_INVENTORY"
else
    print_error "Failed to list inventory. Response: $LIST_INVENTORY"
fi

# 5.6: Test updating Product 2 to limited inventory
print_status "5.6: Updating Product 2 from unlimited to limited (quantity: 50)..."
UPDATE_INVENTORY2=$(curl -s -X PUT "${BASE_URL}/api/inventory/${PRODUCT2_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": 50
  }')

if echo "$UPDATE_INVENTORY2" | grep -q '"inventory"'; then
    print_success "Updated Product 2 to limited inventory"
    echo "$UPDATE_INVENTORY2" | python3 -m json.tool 2>/dev/null || echo "$UPDATE_INVENTORY2"
else
    print_error "Failed to update inventory for Product 2. Response: $UPDATE_INVENTORY2"
fi

# 5.7: Test updating Product 2 back to unlimited
print_status "5.7: Updating Product 2 back to unlimited (quantity: -1)..."
UPDATE_INVENTORY2_UNLIMITED=$(curl -s -X PUT "${BASE_URL}/api/inventory/${PRODUCT2_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "quantity": -1
  }')

if echo "$UPDATE_INVENTORY2_UNLIMITED" | grep -q '"inventory"'; then
    print_success "Updated Product 2 back to unlimited inventory"
    echo "$UPDATE_INVENTORY2_UNLIMITED" | python3 -m json.tool 2>/dev/null || echo "$UPDATE_INVENTORY2_UNLIMITED"
else
    print_error "Failed to update inventory for Product 2. Response: $UPDATE_INVENTORY2_UNLIMITED"
fi

# 5.8: Test getting inventory for Product 3 (should return 404 - no inventory record)
print_status "5.8: Testing Product 3 (no inventory record - should return 404)..."
GET_INVENTORY3=$(curl -s -w "\nHTTP_STATUS:%{http_code}" -X GET "${BASE_URL}/api/inventory/${PRODUCT3_ID}" \
  -H "Authorization: Bearer $ACCESS_TOKEN")

HTTP_STATUS=$(echo "$GET_INVENTORY3" | grep "HTTP_STATUS" | cut -d: -f2)
if [ "$HTTP_STATUS" = "404" ]; then
    print_success "Product 3 correctly returns 404 (no inventory record - treated as unlimited)"
else
    print_warning "Product 3 returned status $HTTP_STATUS (expected 404)"
    echo "$GET_INVENTORY3"
fi

echo ""
print_success "========================================="
print_success "Inventory Endpoint Testing Complete!"
print_success "========================================="
print_status "Summary:"
print_status "  - Created account and site"
print_status "  - Created 3 products"
print_status "  - Created inventory for 2 products (1 limited, 1 unlimited)"
print_status "  - Tested GET, POST, PUT endpoints"
print_status "  - Tested unlimited inventory (-1)"
print_status "  - Tested optional inventory (Product 3)"

