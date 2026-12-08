declare namespace Temporal {
  interface PlainDate {
    toString(): string;
  }
  interface ZonedDateTime {
    readonly hour: number;
    toPlainDate(): PlainDate;
    toString(): string;
  }
  interface Instant {
    toZonedDateTimeISO(timeZone: string): ZonedDateTime;
  }
  const Instant: {
    from(isoString: string): Instant;
  };
}
