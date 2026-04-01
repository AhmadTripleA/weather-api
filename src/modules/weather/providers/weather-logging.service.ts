import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WeatherRequestLogs } from '../entities/weather-request-logs.entity';
import { WeatherProviderCallLogs } from '../entities/weather-provider-call-logs.entity';
import { WeatherProvider } from '../../weather-provider/weather-provider.entity';
import { WeatherReqDto } from '../dto/weather-req.dto';
import { KeyFormatsUtils } from '../../../common/utils/key-format-utils';

@Injectable()
export class WeatherLoggingService {
  private readonly logger = new Logger(WeatherLoggingService.name);

  constructor(
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    @InjectRepository(WeatherRequestLogs)
    private readonly weatherRequestLogsRepository: Repository<WeatherRequestLogs>,
    @InjectRepository(WeatherProviderCallLogs)
    private readonly weatherProviderCallLogsRepository: Repository<WeatherProviderCallLogs>,
    @InjectRepository(WeatherProvider)
    private readonly weatherProviderRepository: Repository<WeatherProvider>,
  ) {}

  async getProviderDbId(providerCode: string): Promise<string | null> {
    const cacheKey = KeyFormatsUtils.weatherProviderDbId(providerCode);
    const cachedId = await this.cacheManager.get<string>(cacheKey);

    if (cachedId) {
      return cachedId;
    }

    const provider = await this.weatherProviderRepository.findOne({
      where: { code: providerCode },
      select: ['id', 'code'],
    });

    if (provider) {
      await this.cacheManager.set(cacheKey, provider.id, 3600000); // 1 hour TTL
      return provider.id;
    }

    return null;
  }

  async logWeatherRequest(params: {
    input: WeatherReqDto;
    userAgent?: string;
    providerId?: string | null;
    httpCode: number;
    success: boolean;
    errorId?: string;
  }): Promise<void> {
    try {
      const dbProviderId = params.providerId 
        ? await this.getProviderDbId(params.providerId)
        : null;

      const log: Partial<WeatherRequestLogs> = {
        user_agent: params.userAgent || 'unknown',
        location_query: params.input?.city || null,
        latitude: params.input?.latitude ?? null,
        longitude: params.input?.longitude ?? null,
        provider_id: dbProviderId,
        http_code: params.httpCode,
        success: params.success,
      };

      await this.weatherRequestLogsRepository.save(log);
    } catch (error) {
      this.logger.warn(`Failed to write weather request log: ${String(error)}`);
    }
  }

  async logProviderCall(
    providerId: string,
    success: boolean,
    errorMessage?: string,
  ): Promise<void> {
    try {
      const dbProviderId = await this.getProviderDbId(providerId);

      if (!dbProviderId) {
        this.logger.warn(`Cannot log provider call: Unknown provider code ${providerId}`);
        return;
      }

      const log: Partial<WeatherProviderCallLogs> = {
        provider_id: dbProviderId,
        success,
        error_message: errorMessage ?? null,
      };

      await this.weatherProviderCallLogsRepository.save(log);
    } catch (error) {
      this.logger.warn(`Failed to write provider call log: ${String(error)}`);
    }
  }
}
