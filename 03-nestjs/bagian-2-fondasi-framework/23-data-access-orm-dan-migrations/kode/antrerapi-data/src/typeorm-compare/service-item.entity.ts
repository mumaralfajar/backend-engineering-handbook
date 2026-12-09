// File: antrerapi-data/src/typeorm-compare/service-item.entity.ts
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { bigintTransformer } from './bigint.transformer.js';

@Entity({ name: 'typeorm_service_items' })
@Unique('uq_typeorm_service_tenant_code', ['tenantId', 'code'])
// Tanpa @Check, synchronize atau migration:generate menganggap constraint ini harus dihapus.
@Check('ck_typeorm_service_duration', '"duration_minutes" > 0')
@Check('ck_typeorm_service_price', '"price_idr" >= 0')
export class TypeormServiceItemEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string;

  @Column({ name: 'code', type: 'varchar', length: 32 })
  code!: string;

  @Column({ name: 'name', type: 'varchar', length: 120 })
  name!: string;

  @Column({ name: 'duration_minutes', type: 'int' })
  durationMinutes!: number;

  @Column({
    name: 'price_idr',
    type: 'bigint',
    transformer: bigintTransformer,
  })
  priceIdr!: bigint;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
