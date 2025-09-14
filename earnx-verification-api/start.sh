#!/bin/bash

echo "🚀 EarnX Verification API Startup Script"
echo "========================================"

# Check if dist directory exists
if [ ! -d "dist" ]; then
    echo "❌ Error: dist directory not found. Build may have failed."
    exit 1
fi

# Check if main.js exists
if [ ! -f "dist/main.js" ]; then
    echo "❌ Error: dist/main.js not found. Build may have failed."
    exit 1
fi

echo "✅ Build artifacts found"

# Check environment variables
echo "🔍 Checking environment variables..."
echo "NODE_ENV: ${NODE_ENV:-'not set'}"
echo "PORT: ${PORT:-'not set'}"
echo "MONGODB_URI: ${MONGODB_URI:+configured}"
echo "HEDERA_NETWORK: ${HEDERA_NETWORK:-'not set'}"
echo "HEDERA_OPERATOR_ID: ${HEDERA_OPERATOR_ID:-'not set'}"

# Start the application
echo "🔄 Starting EarnX Verification API..."
exec node dist/main.js
