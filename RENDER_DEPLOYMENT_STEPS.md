# 🚀 **RENDER DEPLOYMENT - STEP BY STEP GUIDE**

## ✅ **PREPARATION COMPLETE**

Your EarnX Protocol is 100% ready for deployment:

- ✅ **Codebase**: Cleaned and pushed to GitHub
- ✅ **Environment Variables**: Secured with .gitignore
- ✅ **MongoDB Atlas**: Connected and tested
- ✅ **Hedera Integration**: Native SDK working
- ✅ **Docker Configuration**: Production ready
- ✅ **Health Checks**: All endpoints operational

---

## 🌐 **RENDER DEPLOYMENT STEPS**

### **Step 1: Create Render Account**
1. Go to https://render.com
2. Sign up with your GitHub account
3. Authorize Render to access your repositories

### **Step 2: Create Web Service**
1. Click **"New +"** → **"Web Service"**
2. Connect your GitHub repository: `big14way/Earnxhedera`
3. Select the repository from the list

### **Step 3: Configure Service**
```
Name: earnx-verification-api
Environment: Node
Region: Oregon (US West) or Frankfurt (Europe)
Branch: main
Root Directory: earnx-verification-api
Build Command: npm install && npm run build
Start Command: npm run start:prod
```

### **Step 4: Set Environment Variables**
Add these environment variables in Render dashboard:

```bash
NODE_ENV=production
PORT=3001
API_VERSION=v1

# MongoDB Atlas (YOUR WORKING CONNECTION)
MONGODB_URI=mongodb+srv://earnx-verification:3dINHtIYvjDzuqc9@earnx-mongodb.y9z1gbj.mongodb.net/earnx-verification
DATABASE_NAME=earnx-verification

# Hedera Testnet (YOUR WORKING CREDENTIALS)
HEDERA_NETWORK=testnet
HEDERA_OPERATOR_ID=0.0.5785411
HEDERA_OPERATOR_KEY=0x78ff10808046d337b3cae75f779e860c7526c33c37a3e356bd104b2a52146c9d

# Security Settings
THROTTLE_TTL=60
THROTTLE_LIMIT=100
LOG_LEVEL=info
CORS_ORIGIN=*
MAX_FILE_SIZE=10485760
ALLOWED_FILE_TYPES=pdf,jpg,jpeg,png,doc,docx
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
```

### **Step 5: Deploy**
1. Click **"Create Web Service"**
2. Wait for build to complete (5-10 minutes)
3. Your API will be live at: `https://earnx-verification-api.onrender.com`

---

## 🧪 **POST-DEPLOYMENT TESTING**

Once deployed, test these endpoints:

### **Health Check**
```bash
curl https://earnx-verification-api.onrender.com/api/v1/hedera/health
```

### **Hedera Status**
```bash
curl https://earnx-verification-api.onrender.com/api/v1/hedera/status
```

### **Verification Test**
```bash
curl -X POST https://earnx-verification-api.onrender.com/api/v1/verification/test-verify \
  -H "Content-Type: application/json" \
  -d '{"invoiceId":"PROD-TEST-001","amount":50000,"currency":"USD","country":"Ghana","commodity":"Gold"}'
```

---

## 🎯 **SUCCESS CRITERIA**

Your deployment is successful when:

✅ **Build completes** without errors  
✅ **Health check** returns 200 status  
✅ **Hedera shows** all 3 HCS topics  
✅ **MongoDB Atlas** connection established  
✅ **All API endpoints** responding correctly  
✅ **Real transactions** being processed  

---

## 🌍 **EXPECTED RESULTS**

### **Health Check Response:**
```json
{
  "status": "healthy",
  "hedera": {
    "network": "testnet",
    "operatorId": "0.0.5785411",
    "auditTopicId": "0.0.6841730",
    "verificationTopicId": "0.0.6841731",
    "investmentTopicId": "0.0.6841732",
    "status": "connected"
  }
}
```

---

## 🚀 **NEXT STEPS AFTER DEPLOYMENT**

1. **Smart Contract Deployment** to Hedera testnet
2. **Frontend Integration** with deployed API
3. **Update README** with live API URL
4. **Demo Video** creation for hackathon

---

**🎉 Your EarnX Protocol will be the world's first production African trade finance API with native Hedera integration! 🌍💫**
