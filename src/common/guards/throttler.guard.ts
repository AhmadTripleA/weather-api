import { ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerLimitDetail } from '@nestjs/throttler';
import { Request as ExpressRequest } from 'express';

@Injectable()
export class CustomThrottlerGuard extends ThrottlerGuard {
  protected override throwThrottlingException(
    _: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    throw new HttpException(
      {
        error: `Too many requests, please try agian later, no more than ${throttlerLimitDetail.limit} requests in ${throttlerLimitDetail.ttl}ms`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  protected override async getTracker(request: Record<string, any>): Promise<string> {
    const req = request as ExpressRequest;

    // this can be changed depending on our server and proxy setup.
    return Promise.resolve(String(req.ip));
  }
}
