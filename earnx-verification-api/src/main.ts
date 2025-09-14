// src/main.ts
// Crypto polyfill for Node.js environment
import { webcrypto } from 'crypto';
if (!globalThis.crypto) {
  globalThis.crypto = webcrypto as any;
}

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import axios from 'axios';

async function bootstrap() {
  try {
    console.log('🚀 Starting EarnX Verification API...');

    const app = await NestFactory.create(AppModule, {
      logger: ['log', 'error', 'warn', 'debug', 'verbose'],
    });

    const configService = app.get(ConfigService);
    const port = configService.get<number>('PORT', 3001);

    console.log(`📡 Configured port: ${port}`);
    console.log(`🌍 Environment: ${configService.get('NODE_ENV', 'development')}`);
    console.log(`🔗 MongoDB URI configured: ${configService.get('MONGODB_URI') ? 'Yes' : 'No'}`);
    console.log(`⚡ Hedera Network: ${configService.get('HEDERA_NETWORK', 'Not configured')}`);
    console.log(`🔑 Hedera Operator ID: ${configService.get('HEDERA_OPERATOR_ID', 'Not configured')}`);

  // Set global prefix for all routes
  app.setGlobalPrefix('api/v1');

  // Enable CORS for frontend integration
  app.enableCors({
    origin: [
      'http://localhost:3000',  // React frontend
      'http://localhost:3001',  // Alternative frontend port
      'https://your-earnx-frontend.vercel.app', // Production frontend
    ],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger documentation setup
  const config = new DocumentBuilder()
    .setTitle('EarnX Verification API')
    .setDescription(`
      Document verification API for EarnX Protocol - Tokenized African Trade Receivables on Hedera DLT.
      
      This API provides comprehensive document verification services including:
      • Sanctions screening against international watchlists
      • Fraud detection with pattern analysis  
      • Risk assessment and scoring
      • Analytics and reporting
      • Integration with Chainlink Functions
      
      Built for the Chainlink Hackathon 2025 🚀
    `)
    .setVersion('1.0.0')
    .addTag('verification', 'Document verification endpoints')
    .addTag('analytics', 'Analytics and reporting endpoints')
    .addTag('health', 'Health check and monitoring endpoints')
    .addApiKey(
      {
        type: 'apiKey',
        name: 'X-API-Key',
        in: 'header',
        description: 'API key for authentication',
      },
      'api-key',
    )
    .addServer('http://localhost:3000', 'Development server')
    .addServer('https://earnx.onrender.com', 'Production server')
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document, {
    customSiteTitle: 'EarnX API Documentation',
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      showExtensions: true,
      showCommonExtensions: true,
    },
  });

    console.log('🔄 Starting server...');
    await app.listen(port, '0.0.0.0');

    console.log('✅ EarnX Verification API successfully started!');
    console.log(`🚀 Server running on port ${port}`);
    console.log(`📋 API Documentation: http://localhost:${port}/docs`);
    console.log(`🔍 Health Check: http://localhost:${port}/api/v1/hedera/health`);
    console.log('');
    console.log('🎯 Ready for Chainlink Functions integration on Hedera!');
    console.log('💡 Test verification: POST /api/v1/verification/verify-documents');
    console.log('📈 View analytics: GET /api/v1/analytics/dashboard');

    // Self-ping every 15 minutes to keep the service alive (for Render free tier)
    const PING_URL = process.env.PING_URL || `http://localhost:${port}/api/v1/ping`;
    setInterval(() => {
      axios.get(PING_URL)
        .then(() => console.log(`[Self-Ping] Pinged ${PING_URL} to keep service alive.`))
        .catch((err) => console.error('[Self-Ping] Ping failed:', err.message));
    }, 15 * 60 * 1000); // 15 minutes

  } catch (error) {
    console.error('❌ Failed to start EarnX API:', error);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
}

bootstrap().catch((error) => {
  console.error('❌ Failed to start EarnX API:', error);
  process.exit(1);
});
