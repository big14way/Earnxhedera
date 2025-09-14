#!/bin/bash

# EarnX Verification API - Render Deployment Script
# This script prepares the application for Render deployment

echo "🚀 EarnX Verification API - Render Deployment Preparation"
echo "========================================================="

# Check if we're in the right directory
if [ ! -f "package.json" ]; then
    echo "❌ Error: package.json not found. Please run this script from the earnx-verification-api directory."
    exit 1
fi

echo "📋 Step 1: Checking dependencies..."
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18.x"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed. Please install npm"
    exit 1
fi

echo "✅ Node.js and npm are available"

echo "📦 Step 2: Installing dependencies..."
npm install
if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo "🔨 Step 3: Building application..."
npm run build
if [ $? -ne 0 ]; then
    echo "❌ Build failed"
    exit 1
fi

echo "✅ Build successful"

echo "🧪 Step 4: Running basic tests..."
# Check if dist directory exists
if [ ! -d "dist" ]; then
    echo "❌ Build output directory 'dist' not found"
    exit 1
fi

# Check if main.js exists
if [ ! -f "dist/main.js" ]; then
    echo "❌ Main application file 'dist/main.js' not found"
    exit 1
fi

echo "✅ Build artifacts verified"

echo "📄 Step 5: Checking deployment files..."
required_files=("Dockerfile" "render.yaml" ".env.production")
for file in "${required_files[@]}"; do
    if [ ! -f "$file" ]; then
        echo "❌ Required file '$file' not found"
        exit 1
    fi
    echo "✅ $file found"
done

echo "🔍 Step 6: Validating environment configuration..."
if [ ! -f ".env" ]; then
    echo "⚠️  Warning: .env file not found. Make sure to configure environment variables in Render."
else
    echo "✅ .env file found"
fi

echo ""
echo "🎉 DEPLOYMENT PREPARATION COMPLETE!"
echo "=================================="
echo ""
echo "✅ All checks passed. Your application is ready for Render deployment!"
echo ""
echo "📋 Next Steps:"
echo "1. Commit and push your code to GitHub:"
echo "   git add ."
echo "   git commit -m 'feat: prepare for Render deployment'"
echo "   git push origin main"
echo ""
echo "2. Go to https://render.com and create a new web service"
echo "3. Connect your GitHub repository"
echo "4. Use these settings:"
echo "   - Build Command: npm install && npm run build"
echo "   - Start Command: npm run start:prod"
echo "   - Node Version: 18"
echo ""
echo "5. Set environment variables as documented in DEPLOYMENT_CHECKLIST.md"
echo ""
echo "🌟 Your EarnX Verification API will be live on Render!"
echo ""
