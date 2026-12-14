import { HttpException } from '@nestjs/common';
import type { z } from 'zod';

export class ApplicationError extends HttpException {
  constructor(status: number, code: string, message: string, fieldErrors?: Record<string, string>) {
    super({ code, message, ...(fieldErrors ? { fieldErrors } : {}) }, status);
  }
}

export function parseInput<T extends z.ZodType>(schema: T, input: unknown): z.infer<T> {
  const result = schema.safeParse(input);
  if (!result.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of result.error.issues) {
      const field = String(issue.path[0] ?? 'form');
      fieldErrors[field] ??= issue.message;
    }
    throw new ApplicationError(400, 'VALIDATION_ERROR', '输入信息有误，请检查后重试', fieldErrors);
  }
  return result.data;
}
