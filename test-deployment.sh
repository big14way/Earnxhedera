#!/bin/bash

# EarnX Verification API - Deployment Testing Script
# Run this after your Render deployment is complete

echo "🚀 Testing EarnX Verification API Deployment"
echo "=============================================="

# Set the base URL (update this with your actual Render URL)
BASE_URL="https://earnx-verification-api.onrender.com"

echo ""
echo "🔍 Testing Health Check..."
curl -s "$BASE_URL/api/v1/hedera/health" | jq '.' || echo "Health check failed"

echo ""
echo "📊 Testing Hedera Status..."
curl -s "$BASE_URL/api/v1/hedera/status" | jq '.' || echo "Status check failed"

echo ""
echo "🧪 Testing Verification Endpoint..."
curl -s -X POST "$BASE_URL/api/v1/verification/test-verify" \
  -H "Content-Type: application/json" \
  -d '{
    "invoiceId": "RENDER-TEST-001",
    "amount": 50000,
    "currency": "USD",
    "country": "Ghana",
    "commodity": "Gold",
    "exporter": "Ghana Gold Exports Ltd",
    "verifiedBy": "render-deployment-test"
  }' | jq '.' || echo "Verification test failed"

echo ""
echo "📈 Testing Analytics Dashboard..."
curl -s "$BASE_URL/api/v1/analytics/dashboard" | jq '.' || echo "Analytics test failed"

echo ""
echo "📋 Testing Verification Stats..."
curl -s "$BASE_URL/api/v1/verification/stats" | jq '.' || echo "Stats test failed"

echo ""
echo "✅ Deployment testing complete!"
echo "🌍 Your EarnX Protocol is live at: $BASE_URL"
