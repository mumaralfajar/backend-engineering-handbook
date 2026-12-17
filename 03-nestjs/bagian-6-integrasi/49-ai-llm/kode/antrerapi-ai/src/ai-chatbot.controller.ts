import { Body, Controller, Headers, Post } from '@nestjs/common';
import { z } from 'zod';
import { AiRagGuardrailService } from './ai-rag-guardrail.service.js';

const ChatbotTurnSchema = z.object({
  planQuotaRemaining: z.number().int().min(0),
  customerMessage: z.string().min(1),
  requestedTools: z
    .array(
      z.object({
        name: z.enum(['checkAvailability', 'createBooking', 'getMyBookings', 'cancelBooking']),
        modelTenantId: z.string().optional(),
      }),
    )
    .default([]),
  customerConfirmation: z.string().optional(),
});

const RagQuerySchema = z.object({
  queryEmbedding: z.array(z.number()),
});

@Controller('ai')
export class AiChatbotController {
  constructor(private readonly aiService: AiRagGuardrailService) {}

  @Post('chatbot/turn')
  runTurn(
    @Headers('x-resolved-tenant-id') serverTenantId = 'klinik-senja',
    @Body() body: unknown,
  ) {
    const parsed = ChatbotTurnSchema.parse(body);
    return this.aiService.executeChatbotTurn({
      serverTenantId,
      ...parsed,
    });
  }

  @Post('faq/search')
  searchFaq(
    @Headers('x-resolved-tenant-id') serverTenantId = 'klinik-senja',
    @Body() body: unknown,
  ) {
    const parsed = RagQuerySchema.parse(body);
    return this.aiService.retrieveTopK(serverTenantId, parsed.queryEmbedding);
  }
}
