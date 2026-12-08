import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

import { Prisma } from '../../generated/prisma/client.js';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  requestId?: string;
  path: string;
  timestamp: string;
}

/**
 * Normalises every failure into one envelope and keeps internals (stack
 * traces, SQL, Prisma messages) out of client responses.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    if (host.getType() !== 'http') {
      throw exception;
    }
    const context = host.switchToHttp();
    const request = context.getRequest<Request & { id?: string }>();
    const response = context.getResponse<Response>();

    const { statusCode, error, message } = this.normalise(exception);

    if (statusCode >= 500) {
      this.logger.error(
        { err: exception, requestId: request.id },
        `Unhandled exception on ${request.method} ${request.url}`,
      );
    }

    const body: ErrorBody = {
      statusCode,
      error,
      message,
      requestId: request.id,
      path: request.url,
      timestamp: new Date().toISOString(),
    };
    response.status(statusCode).json(body);
  }

  private normalise(
    exception: unknown,
  ): Pick<ErrorBody, 'statusCode' | 'error' | 'message'> {
    if (exception instanceof HttpException) {
      const statusCode = exception.getStatus();
      const payload = exception.getResponse();
      if (typeof payload === 'string') {
        return {
          statusCode,
          error: HttpStatus[statusCode] ?? 'Error',
          message: payload,
        };
      }
      const { message, error } = payload as {
        message?: string | string[];
        error?: string;
      };
      return {
        statusCode,
        error: error ?? HttpStatus[statusCode] ?? 'Error',
        message: message ?? exception.message,
      };
    }

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002':
          return {
            statusCode: HttpStatus.CONFLICT,
            error: 'Conflict',
            message: 'Resource already exists',
          };
        case 'P2025':
          return {
            statusCode: HttpStatus.NOT_FOUND,
            error: 'Not Found',
            message: 'Resource not found',
          };
        case 'P2003':
          return {
            statusCode: HttpStatus.CONFLICT,
            error: 'Conflict',
            message: 'Related resource is missing',
          };
      }
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'Something went wrong',
    };
  }
}
