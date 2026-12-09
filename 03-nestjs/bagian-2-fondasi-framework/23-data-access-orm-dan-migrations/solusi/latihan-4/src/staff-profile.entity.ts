// File: solusi/latihan-4/src/staff-profile.entity.ts
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Unique,
  type ValueTransformer,
} from 'typeorm';

const bigintColumnTransformer: ValueTransformer = {
  to(value: bigint | number | string | null | undefined): string | null | undefined {
    if (value === null || value === undefined) return value;
    return BigInt(value).toString();
  },
  from(value: string | number | bigint | null | undefined): bigint | null | undefined {
    if (value === null || value === undefined) return value;
    return BigInt(value);
  },
};

@Entity({ name: 'staff_profiles' })
@Unique('uq_staff_profiles_tenant_code', ['tenantId', 'code'])
// Nama dan ekspresi sama dengan migration, agar synchronize/migration:generate tidak menghapusnya.
@Check('ck_staff_profiles_base_rate', '"base_rate_idr" >= 0')
export class StaffProfileEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId!: string;

  @Column({ name: 'code', type: 'varchar', length: 24 })
  code!: string;

  @Column({ name: 'full_name', type: 'varchar', length: 120 })
  fullName!: string;

  @Column({ name: 'base_rate_idr', type: 'bigint', transformer: bigintColumnTransformer })
  baseRateIdr!: bigint;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
