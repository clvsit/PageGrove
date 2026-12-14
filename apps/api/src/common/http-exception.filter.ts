import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const response = context.getResponse<Response>();
    const request = context.getRequest<Request>();
    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const requestId = response.getHeader('x-request-id');
    if (status === 429) response.setHeader('Retry-After', '900');
    const detail = exception instanceof HttpException ? exception.getResponse() : null;
    const application =
      detail && typeof detail === 'object' && 'code' in detail && typeof detail.code === 'string'
        ? detail
        : null;
    if (status >= 500) {
      // Avoid logging SQL, connection strings, or request bodies.
      this.logger.error(
        `${request.method} ${request.path} failed (${status}); requestId=${requestId}`,
      );
    }
    response.status(status).json({
      error: {
        code:
          application?.code ??
          (status === 503
            ? 'SERVICE_UNAVAILABLE'
            : status === 500
              ? 'INTERNAL_ERROR'
              : `HTTP_${status}`),
        message:
          status === 500
            ? 'Internal server error'
            : exception instanceof HttpException
              ? exception.message
              : 'Request failed',
        ...(application && 'fieldErrors' in application
          ? { fieldErrors: application.fieldErrors }
          : {}),
      },
      requestId,
    });
  }
}
