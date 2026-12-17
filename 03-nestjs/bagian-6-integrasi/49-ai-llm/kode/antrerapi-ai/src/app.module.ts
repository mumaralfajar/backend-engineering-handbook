import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { AiChatbotController } from './ai-chatbot.controller.js';
import { AI_LANGUAGE_MODEL, AiRagGuardrailService, createOfflineMockLanguageModel } from './ai-rag-guardrail.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET ?? 'dev-only-antrerapi-ai-secret-32bytes!',
      signOptions: { expiresIn: '15m' },
    }),
  ],
  controllers: [AiChatbotController],
  providers: [
    JwtAuthGuard,
    {
      provide: AI_LANGUAGE_MODEL,
      useFactory: createOfflineMockLanguageModel,
    },
    AiRagGuardrailService,
  ],
  exports: [AiRagGuardrailService],
})
export class AppModule {}
