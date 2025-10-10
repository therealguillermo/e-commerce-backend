#!/bin/bash

# Test Authentication System
echo "Testing Authentication System..."

BASE_URL="http://localhost:8787"

echo "1. Testing tenant registration..."
REGISTER_RESPONSE=$(curl -s -X POST "$BASE_URL/api/tenants/register" \
  -H "Content-Type: application/json" \
  -d '{
    "tenantName": "Test Company",
    "email": "test@example.com",
    "password": "TestPass123!"
  }')

echo "Registration response: $REGISTER_RESPONSE"

# Extract tokens from response (basic parsing)
ACCESS_TOKEN=$(echo "$REGISTER_RESPONSE" | grep -o '"accessToken":"[^"]*"' | cut -d'"' -f4)
TENANT_ID=$(echo "$REGISTER_RESPONSE" | grep -o '"tenantId":"[^"]*"' | cut -d'"' -f4)

if [ -n "$ACCESS_TOKEN" ]; then
  echo "✅ Registration successful"
  echo "Access Token: ${ACCESS_TOKEN:0:20}..."
  echo "Tenant ID: $TENANT_ID"
  
  echo ""
  echo "2. Testing authenticated request..."
  AUTH_RESPONSE=$(curl -s -X GET "$BASE_URL/api/auth/me" \
    -H "Authorization: Bearer $ACCESS_TOKEN")
  
  echo "Auth response: $AUTH_RESPONSE"
  
  if echo "$AUTH_RESPONSE" | grep -q "test@example.com"; then
    echo "✅ Authentication successful"
  else
    echo "❌ Authentication failed"
  fi
  
  echo ""
  echo "3. Testing login with existing credentials..."
  LOGIN_RESPONSE=$(curl -s -X POST "$BASE_URL/api/auth/login" \
    -H "Content-Type: application/json" \
    -d "{
      \"email\": \"test@example.com\",
      \"password\": \"TestPass123!\",
      \"tenantId\": \"$TENANT_ID\"
    }")
  
  echo "Login response: $LOGIN_RESPONSE"
  
  if echo "$LOGIN_RESPONSE" | grep -q "accessToken"; then
    echo "✅ Login successful"
  else
    echo "❌ Login failed"
  fi
  
else
  echo "❌ Registration failed"
fi

echo ""
echo "Authentication system test complete!"
