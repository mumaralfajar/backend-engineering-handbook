import { Body, Controller, Post } from '@nestjs/common';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
type SchemaArg = Extract<Parameters<typeof ApiBody>[0], { schema?: unknown }>['schema'];
import { z } from 'zod';

export const customerNoteSchema = z.object({
  tenant: z.enum(['salon-melati', 'studio-senja']),
  note: z.string().min(3).max(120),
});

export type CustomerNoteInput = z.infer<typeof customerNoteSchema>;
export const customerNoteOpenApi = z.toJSONSchema(customerNoteSchema);

@ApiTags('Catatan Pelanggan AntreRapi')
@Controller('customer-notes')
export class CustomerNotesController {
  @Post()
  @ApiOperation({ summary: 'Menyimpan catatan pelanggan tervalidasi Zod' })
  @ApiBody({ schema: customerNoteOpenApi as unknown as SchemaArg })
  create(@Body({ schema: customerNoteSchema }) body: CustomerNoteInput): CustomerNoteInput {
    return body;
  }
}
