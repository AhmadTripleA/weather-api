import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { AxiosError } from 'axios';
import request from 'supertest';
import { App } from 'supertest/types';
import { CustomThrottlerGuard } from '../src/common/guards/throttler.guard';
import { KeyFormatsUtils } from '../src/common/utils/key-format-utils';
import { MockRedisService } from '../src/common/mocks/redis-mock';
import { RedisService } from '../src/modules/redis/redis.service';
import { WeatherProvider } from '../src/modules/weather-provider/weather-provider.entity';
import { IWeatherDataProvider } from '../src/modules/weather-provider-registry/interfaces';
import { WeatherProviderRegistryService } from '../src/modules/weather-provider-registry/weather-provider-registry.service';
import { WeatherController } from '../src/modules/weather/weather.controller';
import { WeatherProviderCallLogs } from '../src/modules/weather/entities/weather-provider-call-logs.entity';
import { WeatherRequestLogs } from '../src/modules/weather/entities/weather-request-logs.entity';
import { WeatherLocationResDataDto } from '../src/modules/weather/dto/weather-location-data.dto';
import { WeatherLoggingService } from '../src/modules/weather/providers/weather-logging.service';
import { WeatherService } from '../src/modules/weather/weather.service';
import { ThrottlerModule } from '@nestjs/throttler';

describe('WeatherModule e2e', () => {
  let app: INestApplication<App>;
  let redisService: MockRedisService;
  let providerRegistry: { getAllProviders: jest.Mock };
  let providerRepository: { findOne: jest.Mock };
  let requestLogsRepository: { save: jest.Mock };
  let providerCallLogsRepository: { save: jest.Mock };
  let cacheManager: {
    get: jest.Mock;
    set: jest.Mock;
  };
  let primaryProvider: jest.Mocked<IWeatherDataProvider>;
  let fallbackProvider: jest.Mocked<IWeatherDataProvider>;

  const buildWeatherData = (
    city: string,
    latitude: number,
    longitude: number,
  ): WeatherLocationResDataDto => ({
    weather: {
      condition: 'Clear',
      description: 'Clear sky',
      temperature: 20,
      humidity: 40,
    },
    location: {
      latitude,
      longitude,
      city,
    },
  });

  const createProviderMock = (
    code: string,
    label: string,
  ): jest.Mocked<IWeatherDataProvider> =>
    ({
      getProviderCode: () => code,
      getProviderLabel: () => label,
      hasLocationQuerySupport: () => true,
      getHealthCheck: jest.fn(),
      getCurrentWeatherByCoords: jest.fn(),
      getCurrentWeatherByLocationQuery: jest.fn(),
    } as unknown as jest.Mocked<IWeatherDataProvider>);

  const createAxiosStatusError = (status: number): AxiosError => {
    const error = new Error(`Provider returned ${status}`) as AxiosError;
    Object.assign(error, { status });
    Object.setPrototypeOf(error, AxiosError.prototype);
    return error;
  };

  beforeEach(async () => {
    const providerDbCache = new Map<string, string>();

    requestLogsRepository = {
      save: jest.fn().mockResolvedValue(undefined),
    };
    providerCallLogsRepository = {
      save: jest.fn().mockResolvedValue(undefined),
    };
    providerRepository = {
      findOne: jest.fn().mockResolvedValue({ id: 'provider-db-id' }),
    };
    cacheManager = {
      get: jest.fn(async (key: string) => providerDbCache.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => {
        providerDbCache.set(key, value);
      }),
    };
    redisService = new MockRedisService();
    primaryProvider = createProviderMock('open_weather', 'OpenWeather');
    fallbackProvider = createProviderMock('weatherbit', 'Weatherbit');
    providerRegistry = {
      getAllProviders: jest
        .fn()
        .mockResolvedValue([primaryProvider, fallbackProvider]),
    };

    const configService = {
      get: jest.fn((key: string, defaultValue?: string) => {
        if (key === 'WEATHER_PROVIDER_TRY_LIMIT') {
          return '2';
        }

        return defaultValue;
      }),
    };

    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [WeatherController],
      providers: [
        WeatherService,
        WeatherLoggingService,
        {
          provide: WeatherProviderRegistryService,
          useValue: providerRegistry,
        },
        {
          provide: ConfigService,
          useValue: configService,
        },
        {
          provide: CACHE_MANAGER,
          useValue: cacheManager,
        },
        {
          provide: getRepositoryToken(WeatherRequestLogs),
          useValue: requestLogsRepository,
        },
        {
          provide: getRepositoryToken(WeatherProviderCallLogs),
          useValue: providerCallLogsRepository,
        },
        {
          provide: getRepositoryToken(WeatherProvider),
          useValue: providerRepository,
        },
        {
          provide: RedisService,
          useValue: redisService,
        },
      ],
    })
      .overrideGuard(CustomThrottlerGuard)
      .useValue({ canActivate: () => true })
      .compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );

    await app.init();

    jest.spyOn(redisService, 'getParsedJson');
    jest.spyOn(redisService, 'set');
  });

  afterEach(async () => {
    if (app) {
      await app.close();
    }

    jest.clearAllMocks();
  });

  it('returns cached weather data for a city query', async () => {
    const cachedWeather = buildWeatherData('London', 51.5072, -0.1276);
    await (redisService.set as unknown as (
      key: string,
      value: string,
      ttlSeconds?: number,
    ) => Promise<void>)(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
      JSON.stringify(cachedWeather),
      300,
    );

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'London' })
      .set('user-agent', 'integration-test/1.0')
      .expect(200);

    expect(response.body).toMatchObject({
      provider: 'OpenWeather',
      data: cachedWeather,
    });
    expect(typeof response.body.timestamp).toBe('number');
    expect(primaryProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: 'open_weather' },
      }),
    );
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'london',
        latitude: null,
        longitude: null,
        provider_id: 'provider-db-id',
        http_code: 200,
        success: true,
      }),
    );
    expect(providerCallLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        provider_id: 'provider-db-id',
        success: true,
        error_message: null,
      }),
    );
    expect(redisService.getParsedJson).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
    );
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
      JSON.stringify(cachedWeather),
      300,
    );
  });

  it('fetches fresh weather data on cache miss and stores it back in Redis', async () => {
    const freshWeather = buildWeatherData('Rome', 41.9028, 12.4964);

    primaryProvider.getCurrentWeatherByLocationQuery.mockResolvedValueOnce(
      freshWeather,
    );

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'Rome' })
      .set('user-agent', 'integration-test/1.0')
      .expect(200);

    expect(response.body).toMatchObject({
      provider: 'OpenWeather',
      data: freshWeather,
    });
    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'rome',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerCallLogsRepository.save).toHaveBeenCalledTimes(1);
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'rome',
        provider_id: 'provider-db-id',
        http_code: 200,
        success: true,
      }),
    );
    expect(redisService.getParsedJson).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('rome', 'open_weather'),
    );
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('rome', 'open_weather'),
      JSON.stringify(freshWeather),
      300,
    );
  });

  it('returns fresh weather data for coordinate requests', async () => {
    const freshWeather = buildWeatherData('Mock City', 40.7128, -74.006);

    primaryProvider.getCurrentWeatherByCoords.mockResolvedValueOnce(freshWeather);

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ latitude: 40.7128, longitude: -74.006 })
      .set('user-agent', 'integration-test/1.0')
      .expect(200);

    expect(response.body).toMatchObject({
      provider: 'OpenWeather',
      data: freshWeather,
    });
    expect(primaryProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(fallbackProvider.getCurrentWeatherByCoords).not.toHaveBeenCalled();
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        latitude: 40.7128,
        longitude: -74.006,
        provider_id: 'provider-db-id',
        http_code: 200,
        success: true,
      }),
    );
  });

  it('falls back to the secondary provider when the primary provider fails', async () => {
    const fallbackWeather = buildWeatherData('Paris', 48.8566, 2.3522);

    primaryProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('OpenWeather unavailable'),
    );
    fallbackProvider.getCurrentWeatherByLocationQuery.mockResolvedValueOnce(
      fallbackWeather,
    );

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'Paris' })
      .set('user-agent', 'integration-test/1.0')
      .expect(200);

    expect(response.body).toMatchObject({
      provider: 'Weatherbit',
      data: fallbackWeather,
    });
    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'paris',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'paris',
    );
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: 'open_weather' },
      }),
    );
    expect(providerRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { code: 'weatherbit' },
      }),
    );
    expect(providerCallLogsRepository.save).toHaveBeenCalledTimes(2);
    expect(providerCallLogsRepository.save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        provider_id: 'provider-db-id',
        success: false,
        error_message: 'OpenWeather unavailable',
      }),
    );
    expect(providerCallLogsRepository.save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        provider_id: 'provider-db-id',
        success: true,
        error_message: null,
      }),
    );
    expect(requestLogsRepository.save).toHaveBeenCalledTimes(1);
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'paris',
        provider_id: 'provider-db-id',
        http_code: 200,
        success: true,
      }),
    );
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('paris', 'weatherbit'),
      JSON.stringify(fallbackWeather),
      300,
    );
  });

  it('stops trying providers after the configured try limit', async () => {
    const thirdProvider: jest.Mocked<IWeatherDataProvider> = createProviderMock(
      'mock_three',
      'Mock Three',
    );
    const fourthProvider: jest.Mocked<IWeatherDataProvider> = createProviderMock(
      'mock_four',
      'Mock Four',
    );

    providerRegistry.getAllProviders.mockResolvedValueOnce([
      primaryProvider,
      fallbackProvider,
      thirdProvider,
      fourthProvider,
    ]);

    primaryProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('first failed'),
    );
    fallbackProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('second failed'),
    );

    await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'Athens' })
      .set('user-agent', 'integration-test/1.0')
      .expect(503);

    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'athens',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'athens',
    );
    expect(thirdProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(fourthProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerCallLogsRepository.save).toHaveBeenCalledTimes(2);
  });

  it('returns bad request when a provider reports a client-side weather lookup error', async () => {
    primaryProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      createAxiosStatusError(404),
    );
    fallbackProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('Fallback provider failed'),
    );

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'Berlin' })
      .set('user-agent', 'integration-test/1.0')
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'berlin',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'berlin',
    );
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerCallLogsRepository.save).toHaveBeenCalledTimes(2);
    expect(requestLogsRepository.save).toHaveBeenCalledTimes(2);
    expect(requestLogsRepository.save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'berlin',
        provider_id: 'provider-db-id',
        http_code: 404,
        success: false,
      }),
    );
    expect(requestLogsRepository.save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'berlin',
        provider_id: null,
        http_code: 404,
        success: false,
      }),
    );
  });

  it('returns service unavailable when every provider fails', async () => {
    primaryProvider.getCurrentWeatherByCoords.mockRejectedValueOnce(
      new Error('OpenWeather timed out'),
    );
    fallbackProvider.getCurrentWeatherByCoords.mockRejectedValueOnce(
      new Error('Weatherbit timed out'),
    );

    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ latitude: 40.7128, longitude: -74.006 })
      .set('user-agent', 'integration-test/1.0')
      .expect(503);

    expect(primaryProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(fallbackProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(providerCallLogsRepository.save).toHaveBeenCalledTimes(2);
    expect(requestLogsRepository.save).toHaveBeenCalledTimes(1);
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        latitude: 40.7128,
        longitude: -74.006,
        provider_id: null,
        http_code: 503,
        success: false,
      }),
    );
  });

  it('rejects invalid request shapes before calling any provider', async () => {
    const response = await request(app.getHttpServer())
      .get('/weather')
      .query({ city: 'Madrid', latitude: 10 })
      .set('user-agent', 'integration-test/1.0')
      .expect(400);

    expect(response.body.statusCode).toBe(400);
    expect(response.body.message).toBe(
      'Invalid request data: must provide either city or both latitude and longitude',
    );
    expect(providerRegistry.getAllProviders).not.toHaveBeenCalled();
    expect(primaryProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(primaryProvider.getCurrentWeatherByCoords).not.toHaveBeenCalled();
    expect(fallbackProvider.getCurrentWeatherByCoords).not.toHaveBeenCalled();
    expect(providerCallLogsRepository.save).not.toHaveBeenCalled();
    expect(requestLogsRepository.save).toHaveBeenCalledTimes(1);
    expect(requestLogsRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        user_agent: 'integration-test/1.0',
        location_query: 'madrid',
        latitude: 10,
        longitude: null,
        provider_id: null,
        http_code: 400,
        success: false,
      }),
    );
  });

  it('returns too many requests when the throttler limit is exceeded', async () => {
    const throttledWeatherService: Pick<WeatherService, 'getCurrentWeather'> = {
      getCurrentWeather: jest.fn().mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 100));

        return buildWeatherData('Rome', 41.9028, 12.4964);
      }),
    };

    const throttledModuleFixture: TestingModule = await Test.createTestingModule({
      controllers: [WeatherController],
      imports: [
        ThrottlerModule.forRoot({
          throttlers: [
            {
              name: 'strict',
              ttl: 60 * 1000,
              limit: 25,
              blockDuration: 30 * 1000,
            },
          ],
        }),
      ],
      providers: [
        {
          provide: WeatherService,
          useValue: throttledWeatherService,
        },
        CustomThrottlerGuard,
      ],
    }).compile();

    const throttledApp = throttledModuleFixture.createNestApplication();
    throttledApp.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }),
    );

    const dateNowSpy = jest.spyOn(Date, 'now').mockReturnValue(1_700_000_000_000);

    try {
      await throttledApp.init();

      const requests = Array.from({ length: 26 }, () =>
        request(throttledApp.getHttpServer())
          .get('/weather')
          .query({ city: 'Rome' })
          .set('user-agent', 'integration-test/1.0'),
      );

      const responses = await Promise.all(requests);

      expect(responses.slice(0, 25).every((response) => response.status === 200)).toBe(
        true,
      );
      expect(responses[25].status).toBe(429);
      expect(responses[25].body.error).toContain('Too many requests');
      expect(throttledWeatherService.getCurrentWeather).toHaveBeenCalledTimes(25);
    } finally {
      dateNowSpy.mockRestore();
      await throttledApp.close();
    }
  });
});