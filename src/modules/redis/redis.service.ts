import { Injectable, OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import * as Redis from 'redis';

@Injectable()
export class RedisService  {
  private readonly client: Redis.RedisClientType;
  constructor(private readonly configService: ConfigService) {
    this.client = Redis.createClient({
      url: this.configService.get<string>('REDIS_URL', 'redis://localhost:6379'),
    });
  }

  async get(key: string): Promise<string | null> {
    return this.client.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.client.set(key, value, {
        expiration: { type: 'EX', value: ttlSeconds },
      });
    } else {
      await this.client.set(key, value);
    }
  }

  async getParsedJson<T>(key: string): Promise<T | null> {
    const value = await this.get(key);
    return value ? JSON.parse(value) : null;
  }
}