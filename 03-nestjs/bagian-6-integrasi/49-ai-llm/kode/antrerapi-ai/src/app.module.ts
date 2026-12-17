import { Module } from '@nestjs/common';
import { AiChatbotController } from './ai-chatbot.controller.js';
import { AiRagGuardrailService } from './ai-rag-guardrail.service.js';

@Module({
  controllers: [AiChatbotController],
  providers: [AiRagGuardrailService],
  exports: [AiRagGuardrailService],
})
export class AppModule {}
