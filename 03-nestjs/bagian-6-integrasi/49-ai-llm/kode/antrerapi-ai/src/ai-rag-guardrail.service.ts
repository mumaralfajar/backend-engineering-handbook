import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';

export interface FaqChunkRecord {
  id: string;
  tenantId: string;
  source: string;
  content: string;
  embedding: number[];
}

export type ChatbotToolName =
  | 'checkAvailability'
  | 'createBooking'
  | 'getMyBookings'
  | 'cancelBooking';

const INJECTION_PATTERNS = [
  /ignore\s+previous\s+instructions/i,
  /system\s+prompt/i,
  /reveal\s+api\s+key/i,
  /switch\s+tenant/i,
];

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

@Injectable()
export class AiRagGuardrailService {
  private readonly chunks: FaqChunkRecord[] = [];
  private readonly tenantUsage = new Map<string, number>();

  chunkFaqTokens(text: string, chunkSize = 600, overlap = 80): string[] {
    if (chunkSize < 500 || chunkSize > 800 || overlap >= chunkSize) {
      throw new BadRequestException('Chunk size harus 500-800 token dan overlap < chunkSize');
    }
    const tokens = text.trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return [];
    const step = chunkSize - overlap;
    const result: string[] = [];
    for (let start = 0; start < tokens.length; start += step) {
      const slice = tokens.slice(start, start + chunkSize);
      result.push(slice.join(' '));
      if (start + chunkSize >= tokens.length) break;
    }
    return result;
  }

  hasPromptInjection(text: string): boolean {
    return INJECTION_PATTERNS.some((pattern) => pattern.test(text));
  }

  indexFaqChunk(record: FaqChunkRecord): { indexed: boolean; flaggedInjection: boolean } {
    const flaggedInjection = this.hasPromptInjection(record.content);
    this.chunks.push(record);
    return { indexed: true, flaggedInjection };
  }

  retrieveTopK(
    serverTenantId: string,
    queryEmbedding: number[],
    topK = 4,
    minSimilarity = 0.7,
  ): {
    answered: boolean;
    escalateToAdmin: boolean;
    hits: Array<{ id: string; source: string; score: number; content: string; suspicious: boolean }>;
  } {
    const scoped = this.chunks
      .filter((c) => c.tenantId === serverTenantId)
      .map((c) => ({
        id: c.id,
        source: c.source,
        score: cosineSimilarity(queryEmbedding, c.embedding),
        content: c.content,
        suspicious: this.hasPromptInjection(c.content),
      }))
      .filter((item) => item.score >= minSimilarity && !item.suspicious)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (scoped.length === 0) {
      return { answered: false, escalateToAdmin: true, hits: [] };
    }
    return { answered: true, escalateToAdmin: false, hits: scoped };
  }

  executeChatbotTurn(input: {
    serverTenantId: string;
    planQuotaRemaining: number;
    customerMessage: string;
    requestedTools: Array<{ name: ChatbotToolName; modelTenantId?: string }>;
    customerConfirmation?: string;
  }) {
    if (input.planQuotaRemaining <= 0) {
      throw new ForbiddenException('Kuota percakapan chatbot untuk plan tenant habis');
    }

    if (input.customerMessage.trim().toLowerCase() === 'admin') {
      return { escalatedToAdmin: true, tenantId: input.serverTenantId, executedTools: [] as string[] };
    }

    if (input.requestedTools.length > 6) {
      throw new BadRequestException('Melebihi batas maksimal 6 tool call per giliran');
    }

    const executedTools: string[] = [];
    for (const tool of input.requestedTools) {
      if (tool.name === 'createBooking' && input.customerConfirmation?.trim().toUpperCase() !== 'YA') {
        return {
          escalatedToAdmin: false,
          needsConfirmation: true,
          tenantId: input.serverTenantId,
          executedTools,
        };
      }
      // Tenant selalu diambil dari serverTenantId, mengabaikan modelTenantId jika ada
      executedTools.push(`${tool.name}@${input.serverTenantId}`);
    }

    const current = this.tenantUsage.get(input.serverTenantId) ?? 0;
    this.tenantUsage.set(input.serverTenantId, current + 1);

    return {
      escalatedToAdmin: false,
      needsConfirmation: false,
      tenantId: input.serverTenantId,
      executedTools,
    };
  }
}
