// File: antrerapi-validation/src/errors/problem-details.ts
import { HttpException, HttpStatus } from '@nestjs/common';

export interface StandardSchemaIssueLike {
  readonly message: string;
  readonly path?: ReadonlyArray<PropertyKey | { readonly key: PropertyKey }>;
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
  errorCode?: string;
  timestamp: string;
  errors?: Record<string, string[]>;
}

export class ValidationProblemException extends HttpException {
  readonly errors: Record<string, string[]>;

  constructor(errors: Record<string, string[]>, detail = 'Validasi input gagal.') {
    super(detail, HttpStatus.BAD_REQUEST, { errorCode: 'VALIDATION_FAILED' });
    this.errors = errors;
  }

  static fromStandardSchemaIssues(
    issues: readonly StandardSchemaIssueLike[],
  ): ValidationProblemException {
    const errors: Record<string, string[]> = {};
    for (const issue of issues) {
      const path =
        issue.path && issue.path.length > 0
          ? issue.path
              .map((seg) =>
                typeof seg === 'object' && seg !== null && 'key' in seg
                  ? String(seg.key)
                  : String(seg),
              )
              .join('.')
          : 'body';
      if (!errors[path]) {
        errors[path] = [];
      }
      errors[path].push(issue.message);
    }
    return new ValidationProblemException(
      errors,
      'Payload permintaan tidak memenuhi skema Standard Schema.',
    );
  }
}

export class DomainProblemException extends HttpException {
  override readonly errorCode: string;

  constructor(
    status: HttpStatus,
    errorCode: string,
    detail: string,
  ) {
    super(detail, status, { errorCode });
    this.errorCode = errorCode;
  }
}
