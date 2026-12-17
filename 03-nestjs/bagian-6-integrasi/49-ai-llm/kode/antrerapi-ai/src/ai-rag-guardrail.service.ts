import { BadRequestException, ForbiddenException, Inject, Injectable, Optional } from '@nestjs/common';
import { generateText, type LanguageModel } from 'ai';
import { MockLanguageModelV3 } from 'ai/test';
import { getEncoding } from 'js-tiktoken';

export const AI_LANGUAGE_MODEL = Symbol('AI_LANGUAGE_MODEL');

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

// Scanner ini hanyalah sinyal HEURISTIK, bukan proteksi utama terhadap indirect prompt injection.
// Pertahanan utama: server-bound tenantId, batas tool call, dan gerbang konfirmasi eksplisit.
const INJECTION_HEURISTIC_PATTERNS = [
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

export function createOfflineMockLanguageModel(): LanguageModel {
  return new MockLanguageModelV3({
    doGenerate: async () => ({
      content: [{ type: 'text', text: '[Simulasi Vercel AI SDK] Permintaan diproses sesuai guardrail tenant.' }],
      finishReason: { unified: 'stop', raw: undefined },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
        outputTokens: { total: 8, text: 8, reasoning: undefined },
      },
      warnings: [],
    }),
  });
}

@Injectable()
export class AiRagGuardrailService {
  private readonly chunks: FaqChunkRecord[] = [];
  private readonly tenantUsage = new Map<string, number>();
  // Kuota dikelola di sisi server per tenantId, bukan dipercaya dari body request client.
  private readonly tenantQuotas = new Map<string, number>([
    ['klinik-senja', 50],
    ['salon-melati', 20],
  ]);
  private readonly encoding = getEncoding('cl100k_base');
  private readonly model: LanguageModel;

  constructor(@Optional() @Inject(AI_LANGUAGE_MODEL) model?: LanguageModel) {
    this.model = model ?? createOfflineMockLanguageModel();
  }

  setTenantQuota(tenantId: string, remaining: number): void {
    this.tenantQuotas.set(tenantId, remaining);
  }

  // Menghitung token BPE asli (cl100k_base via js-tiktoken), bukan split spasi.
  chunkFaqTokens(text: string, chunkSize = 600, overlap = 80): string[] {
    if (chunkSize < 500 || chunkSize > 800 || overlap >= chunkSize) {
      throw new BadRequestException('Chunk size harus 500-800 token dan overlap < chunkSize');
    }
    const trimmed = text.trim();
    if (!trimmed) return [];
    const tokenIds = this.encoding.encode(trimmed);
    if (tokenIds.length === 0) return [];
    const step = chunkSize - overlap;
    const result: string[] = [];
    for (let start = 0; start < tokenIds.length; start += step) {
      const slice = tokenIds.slice(start, start + chunkSize);
      result.push(this.encoding.decode(slice));
      if (start + chunkSize >= tokenIds.length) break;
    }
    return result;
  }

  detectPromptInjectionHeuristic(text: string): boolean {
    return INJECTION_HEURISTIC_PATTERNS.some((pattern) => pattern.test(text));
  }

  indexFaqChunk(record: FaqChunkRecord): { indexed: boolean; flaggedHeuristic: boolean } {
    const flaggedHeuristic = this.detectPromptInjectionHeuristic(record.content);
    this.chunks.push(record);
    return { indexed: true, flaggedHeuristic };
  }

  retrieveTopK(
    serverTenantId: string,
    queryEmbedding: number[],
    topK = 4,
    minSimilarity = 0.7,
  ): {
    answered: boolean;
    escalateToAdmin: boolean;
    hits: Array<{ id: string; source: string; score: number; content: string; suspiciousHeuristic: boolean }>;
  } {
    const scoped = this.chunks
      .filter((c) => c.tenantId === serverTenantId)
      .map((c) => ({
        id: c.id,
        source: c.source,
        score: cosineSimilarity(queryEmbedding, c.embedding),
        content: c.content,
        suspiciousHeuristic: this.detectPromptInjectionHeuristic(c.content),
      }))
      .filter((item) => item.score >= minSimilarity && !item.suspiciousHeuristic)
      .sort((a, b) => b.score - a.score)
      .slice(0, topK);

    if (scoped.length === 0) {
      return { answered: false, escalateToAdmin: true, hits: [] };
    }
    return { answered: true, escalateToAdmin: false, hits: scoped };
  }

  async executeChatbotTurn(input: {
    serverTenantId: string;
    customerMessage: string;
    requestedTools: Array<{ name: ChatbotToolName; modelTenantId?: string }>;
    customerConfirmation?: string;
  }) {
    const quotaRemaining = this.tenantQuotas.get(input.serverTenantId) ?? 0;
    if (quotaRemaining <= 0) {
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

    const aiResult = await generateText({
      model: this.model,
      system: `Asisten booking AntreRapi untuk tenant ${input.serverTenantId}.`,
      prompt: input.customerMessage,
    });

    this.tenantQuotas.set(input.serverTenantId, quotaRemaining - 1);
    const current = this.tenantUsage.get(input.serverTenantId) ?? 0;
    this.tenantUsage.set(input.serverTenantId, current + 1);

    return {
      escalatedToAdmin: false,
      needsConfirmation: false,
      tenantId: input.serverTenantId,
      executedTools,
      reply: aiResult.text,
    };
  }
}
