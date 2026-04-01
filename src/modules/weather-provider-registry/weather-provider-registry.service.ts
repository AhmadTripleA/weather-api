import { Inject, Injectable, OnModuleInit } from '@nestjs/common';
import { IWeatherDataProvider } from './interfaces/weather-data-provider';
import { KeyFormatsUtils } from 'src/common/utils/key-format-utils';
import { OpenWeatherDataProvider } from './providers/open-weather-data-provider';
import { WeatherBitDataProvider } from './providers/weather-bit-data-provider';
import { MockWeatherDataProvider } from './providers/mock-weather-data-provider';
import { InjectRepository } from '@nestjs/typeorm';
import { WeatherProvider } from '../weather-provider/weather-provider.entity';
import { Repository } from 'typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { RedisService } from '../redis/redis.service';

@Injectable()
export class WeatherProviderRegistryService implements OnModuleInit {
  private readonly providerInstancesByCode = new Map<string, IWeatherDataProvider>();
  private orderedProviders: IWeatherDataProvider[] = [];

  constructor(
    @InjectRepository(WeatherProvider)
    private readonly weatherProviderRepo: Repository<WeatherProvider>,
    @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    private readonly redisService: RedisService,
    openWeatherProvider: OpenWeatherDataProvider,
    weatherBitProvider: WeatherBitDataProvider,
    mockWeatherProvider: MockWeatherDataProvider,
  ) {
    for (const provider of [
      openWeatherProvider,
      weatherBitProvider,
      mockWeatherProvider,
    ]) {
      this.providerInstancesByCode.set(provider.getProviderCode(), provider);
    }
  }

  async onModuleInit(): Promise<void> {
    await this.refreshRegisteredProvidersFromDb();

    await this.redisService.subscribe(
      KeyFormatsUtils.weatherProviderReorderChannel(),
      async () => {
        await this.refreshRegisteredProvidersFromDb();
      },
    );
  }

  getRegisteredProviders(): IWeatherDataProvider[] {
    return [...this.orderedProviders];
  }

  async getAllProviders(): Promise<IWeatherDataProvider[]> {
    if (this.orderedProviders.length > 0) {
      return [...this.orderedProviders];
    }

    const cacheKey = KeyFormatsUtils.activeWeatherProvidersCodesKey();
    const cachedCodes = await this.cacheManager.get<string[]>(cacheKey);

    if (cachedCodes && cachedCodes.length > 0) {
      this.orderedProviders = cachedCodes
        .map((code) => this.providerInstancesByCode.get(code))
        .filter((provider): provider is IWeatherDataProvider => !!provider);

      return [...this.orderedProviders];
    }

    await this.refreshRegisteredProvidersFromDb();
    return [...this.orderedProviders];
  }

  getProviderByCode(providerCode: string): IWeatherDataProvider | undefined {
    return this.providerInstancesByCode.get(providerCode);
  }

  getDefaultOrder(): string[] {
    return this.orderedProviders.map((provider) => provider.getProviderCode());
  }

  private async refreshRegisteredProvidersFromDb(): Promise<void> {
    const cacheKey = KeyFormatsUtils.activeWeatherProvidersCodesKey();

    const dbProviders = await this.weatherProviderRepo.find({
      where: { active: true },
      order: { order: 'ASC', label: 'ASC' },
    });

    const ordered = dbProviders
      .map((dbProvider) => this.providerInstancesByCode.get(dbProvider.code))
      .filter((provider): provider is IWeatherDataProvider => !!provider);

    this.orderedProviders = ordered;

    const codesToCache = ordered.map((provider) => provider.getProviderCode());
    await this.cacheManager.set(cacheKey, codesToCache);
  }
}
