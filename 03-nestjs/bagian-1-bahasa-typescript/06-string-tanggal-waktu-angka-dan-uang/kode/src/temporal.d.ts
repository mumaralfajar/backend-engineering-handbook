// Deklarasi tipe minimal untuk Temporal API bawaan Node.js 26
declare namespace Temporal {
  interface PlainDate {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    add(duration: { days?: number }): PlainDate;
    toString(): string;
  }

  interface ZonedDateTime {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly hour: number;
    readonly minute: number;
    readonly timeZoneId: string;
    toPlainDate(): PlainDate;
    toString(): string;
  }

  interface Instant {
    readonly epochMilliseconds: number;
    toZonedDateTimeISO(timeZone: string): ZonedDateTime;
    toString(): string;
  }

  const Instant: {
    from(isoString: string): Instant;
  };
}
