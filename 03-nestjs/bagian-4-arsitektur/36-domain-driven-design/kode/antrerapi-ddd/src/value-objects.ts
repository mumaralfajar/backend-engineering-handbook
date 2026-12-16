export class TenantId {
  private readonly value: string;

  private constructor(value: string) {
    this.value = value;
  }

  static of(raw: string): TenantId {
    if (!raw || raw.trim().length === 0) {
      throw new Error('TenantId tidak boleh kosong');
    }
    return new TenantId(raw.trim());
  }

  toString(): string {
    return this.value;
  }

  equals(other: TenantId): boolean {
    return this.value === other.value;
  }
}

export class Money {
  private readonly amountIdr: bigint;

  private constructor(amountIdr: bigint) {
    this.amountIdr = amountIdr;
  }

  static idr(amount: bigint): Money {
    if (amount < 0n) {
      throw new Error('Nominal Money tidak boleh negatif');
    }
    return new Money(amount);
  }

  get value(): bigint {
    return this.amountIdr;
  }

  add(other: Money): Money {
    return new Money(this.amountIdr + other.amountIdr);
  }

  equals(other: Money): boolean {
    return this.amountIdr === other.amountIdr;
  }
}

export class TimeRange {
  readonly startsAt: Date;
  readonly endsAt: Date;

  private constructor(startsAt: Date, endsAt: Date) {
    this.startsAt = startsAt;
    this.endsAt = endsAt;
  }

  static create(startsAt: Date, endsAt: Date): TimeRange {
    if (startsAt.getTime() >= endsAt.getTime()) {
      throw new Error('TimeRange mewajibkan startsAt < endsAt');
    }
    return new TimeRange(startsAt, endsAt);
  }

  overlaps(other: TimeRange): boolean {
    return this.startsAt.getTime() < other.endsAt.getTime() && other.startsAt.getTime() < this.endsAt.getTime();
  }
}
