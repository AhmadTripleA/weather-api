import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

type Handler = (data: any) => void | Promise<void>;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private readonly publisher: Redis;
  private readonly subscriber: Redis;
  private readonly handlers = new Map<string, Handler[]>();

  constructor(private readonly configService: ConfigService) {
    const redisUrl = this.configService.get<string>(
      'REDIS_URL',
      'redis://localhost:6379',
    );

    const commonOptions = {
      retryStrategy: (times: number) => Math.min(times * 50, 2000),
    };

    this.publisher = new Redis(redisUrl, commonOptions);
    this.subscriber = new Redis(redisUrl, {
      ...commonOptions,
      autoResubscribe: true,
    });

    this.setupEventHandlers();
  }

  async onModuleInit(): Promise<void> {
    await Promise.all([
      this.publisher.connect().catch(() => undefined),
      this.subscriber.connect().catch(() => undefined),
    ]);
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([this.subscriber.quit(), this.publisher.quit()]);
  }

  async get(key: string): Promise<string | null> {
    return this.publisher.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.publisher.set(key, value, 'EX', ttlSeconds);
      return;
    }

    await this.publisher.set(key, value);
  }

  async del(key: string): Promise<void> {
    await this.publisher.del(key);
  }

  async publish(channel: string, payload: any): Promise<number> {
    const message =
      typeof payload === 'string' ? payload : JSON.stringify(payload);
    return this.publisher.publish(channel, message);
  }

  async subscribe(
    channel: string,
    listener: Handler,
  ): Promise<() => Promise<void>> {
    if (!this.handlers.has(channel)) {
      this.handlers.set(channel, []);
      await this.subscriber.subscribe(channel);
    }

    const listeners = this.handlers.get(channel);
    if (!listeners) {
      throw new Error(`No handler collection exists for channel ${channel}`);
    }

    listeners.push(listener);

    return async () => {
      const currentListeners = this.handlers.get(channel);
      if (!currentListeners) {
        return;
      }

      const handlerIndex = currentListeners.indexOf(listener);
      if (handlerIndex >= 0) {
        currentListeners.splice(handlerIndex, 1);
      }

      if (currentListeners.length) {
        return;
      }

      this.handlers.delete(channel);
      try {
        await this.subscriber.unsubscribe(channel);
      } catch (error) {
        this.logger.error(`Failed to unsubscribe from ${channel}: ${error}`);
      }
    };
  }

  async getParsedJson<T>(key: string): Promise<T | null> {
    const value = await this.get(key);
    return value ? JSON.parse(value) : null;
  }

  private setupEventHandlers(): void {
    this.subscriber.on('message', (channel, message) => {
      const listeners = this.handlers.get(channel);
      if (!listeners || listeners.length === 0) {
        return;
      }

      const parsed = this.safeParse(message);

      for (const handler of listeners) {
        if (!handler) {
          continue;
        }

        // works for both async and sync and guarantees error handling for both while running them in parallel
        Promise.resolve(handler(parsed)).catch((error) => {
          this.logHandlerError(channel, error);
        });
      }
    });

    this.subscriber.on('error', (error) => {
      this.logger.error(`Redis subscriber error: ${String(error)}`);
    });

    this.publisher.on('error', (error) => {
      this.logger.error(`Redis publisher error: ${String(error)}`);
    });
  }

  private safeParse(message: string): unknown {
    try {
      return JSON.parse(message);
    } catch {
      return message;
    }
  }

  private logHandlerError(channel: string, error: unknown): void {
    this.logger.error(`Handler for ${channel} failed: ${String(error)}`);
  }
}
