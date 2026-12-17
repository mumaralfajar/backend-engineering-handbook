import { Body, Controller, Inject, Post, Req, UseGuards } from '@nestjs/common';
import { z } from 'zod';
import { AiRagGuardrailService } from './ai-rag-guardrail.service.js';
import { type AiAuthenticatedRequest, JwtAuthGuard } from './jwt-auth.guard.js';

// Perhatikan: planQuotaRemaining dan tenantId TIDAK diterima dari client; keduanya dikelola di server.
const ChatbotTurnSchema = z.object({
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

@UseGuards(JwtAuthGuard)
@Controller('ai')
export class AiChatbotController {
  constructor(@Inject(AiRagGuardrailService) private readonly aiService: AiRagGuardrailService) {}

  @Post('chatbot/turn')
  runTurn(@Req() req: AiAuthenticatedRequest, @Body() body: unknown) {
    const parsed = ChatbotTurnSchema.parse(body);
    return this.aiService.executeChatbotTurn({
      serverTenantId: req.user!.tenantId,
      ...parsed,
    });
  }

  @Post('faq/search')
  searchFaq(@Req() req: AiAuthenticatedRequest, @Body() body: unknown) {
    const parsed = RagQuerySchema.parse(body);
    return this.aiService.retrieveTopK(req.user!.tenantId, parsed.queryEmbedding);
  }
}
