import { INestApplication, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { AxiosError } from 'axios';
import { MockRedisService } from '../../common/mocks/redis-mock';
import { KeyFormatsUtils } from '../../common/utils/key-format-utils';
import { RedisService } from '../redis/redis.service';
import { WeatherLocationResDataDto } from './dto/weather-location-data.dto';
import { WeatherReqDto } from './dto/weather-req.dto';
import { WeatherLoggingService } from './providers/weather-logging.service';
import { WeatherProviderRegistryService } from '../weather-provider-registry/weather-provider-registry.service';
import { IWeatherDataProvider } from '../weather-provider-registry/interfaces';
import { WeatherService } from './weather.service';

describe('WeatherService', () => {
  let app: INestApplication;
  let service: WeatherService;
  let redisService: MockRedisService;
  let providerRegistry: { getAllProviders: jest.Mock };
  let weatherLoggingService: {
    logWeatherRequest: jest.Mock;
    logProviderCall: jest.Mock;
  };
  let primaryProvider: jest.Mocked<IWeatherDataProvider>;
  let fallbackProvider: jest.Mocked<IWeatherDataProvider>;
  let warnSpy: jest.SpiedFunction<typeof Logger.prototype.warn>;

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
    redisService = new MockRedisService();
    jest.spyOn(redisService, 'getParsedJson');
    jest.spyOn(redisService, 'set');

    primaryProvider = createProviderMock('open_weather', 'OpenWeather');
    fallbackProvider = createProviderMock('weatherbit', 'Weatherbit');
    providerRegistry = {
      getAllProviders: jest
        .fn()
        .mockResolvedValue([primaryProvider, fallbackProvider]),
    };
    weatherLoggingService = {
      logWeatherRequest: jest.fn().mockResolvedValue(undefined),
      logProviderCall: jest.fn().mockResolvedValue(undefined),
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
      providers: [
        WeatherService,
        {
          provide: WeatherProviderRegistryService,
          useValue: providerRegistry,
        },
        {
          provide: WeatherLoggingService,
          useValue: weatherLoggingService,
        },
        {
          provide: RedisService,
          useValue: redisService,
        },
        {
          provide: ConfigService,
          useValue: configService,
        },
      ],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    service = moduleFixture.get(WeatherService);
    warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {
      return undefined;
    });
  });

  afterEach(async () => {
    warnSpy.mockRestore();

    if (app) {
      await app.close();
    }

    jest.clearAllMocks();
  });

  it('rejects invalid request shapes before calling any provider', async () => {
    const input = { city: 'Madrid', latitude: 10 } as WeatherReqDto;

    await expect(service.getCurrentWeather(input, { userAgent: 'test-agent' }))
      .rejects.toThrow('Invalid request data: must provide either city or both latitude and longitude');

    expect(providerRegistry.getAllProviders).not.toHaveBeenCalled();
    expect(weatherLoggingService.logProviderCall).not.toHaveBeenCalled();
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledWith({
      input,
      userAgent: 'test-agent',
      providerId: null,
      httpCode: 400,
      success: false,
    });
  });

  it('returns cached weather data for a city query', async () => {
    const cachedWeather = buildWeatherData('London', 51.5072, -0.1276);

    await redisService.set(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
      JSON.stringify(cachedWeather),
    );

    const result = await service.getCurrentWeather(
      { city: 'london' } as WeatherReqDto,
      { userAgent: 'integration-test/1.0' },
    );

    expect(result).toMatchObject({
      provider: 'OpenWeather',
      data: cachedWeather,
    });
    expect(typeof result.timestamp).toBe('number');
    expect(providerRegistry.getAllProviders).toHaveBeenCalledTimes(1);
    expect(primaryProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(redisService.getParsedJson).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
    );
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('london', 'open_weather'),
      JSON.stringify(cachedWeather),
      300,
    );
    expect(weatherLoggingService.logProviderCall).toHaveBeenCalledWith(
      'open_weather',
      true,
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledWith({
      input: { city: 'london' },
      userAgent: 'integration-test/1.0',
      providerId: 'open_weather',
      httpCode: 200,
      success: true,
    });
  });

  it('fetches fresh weather data on cache miss and stores it back in Redis', async () => {
    const freshWeather = buildWeatherData('Rome', 41.9028, 12.4964);

    primaryProvider.getCurrentWeatherByLocationQuery.mockResolvedValueOnce(
      freshWeather,
    );

    const result = await service.getCurrentWeather(
      { city: 'rome' } as WeatherReqDto,
      { userAgent: 'integration-test/1.0' },
    );

    expect(result).toMatchObject({
      provider: 'OpenWeather',
      data: freshWeather,
    });
    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'rome',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(redisService.getParsedJson).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('rome', 'open_weather'),
    );
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('rome', 'open_weather'),
      JSON.stringify(freshWeather),
      300,
    );
    expect(weatherLoggingService.logProviderCall).toHaveBeenCalledWith(
      'open_weather',
      true,
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledWith({
      input: { city: 'rome' },
      userAgent: 'integration-test/1.0',
      providerId: 'open_weather',
      httpCode: 200,
      success: true,
    });
  });

  it('returns fresh weather data for coordinate requests', async () => {
    const freshWeather = buildWeatherData('Mock City', 40.7128, -74.006);

    primaryProvider.getCurrentWeatherByCoords.mockResolvedValueOnce(freshWeather);

    const result = await service.getCurrentWeather(
      { latitude: 40.7128, longitude: -74.006 } as WeatherReqDto,
      { userAgent: 'integration-test/1.0' },
    );

    expect(result).toMatchObject({
      provider: 'OpenWeather',
      data: freshWeather,
    });
    expect(primaryProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(fallbackProvider.getCurrentWeatherByCoords).not.toHaveBeenCalled();
    expect(redisService.getParsedJson).not.toHaveBeenCalled();
    expect(redisService.set).not.toHaveBeenCalled();
    expect(weatherLoggingService.logProviderCall).toHaveBeenCalledWith(
      'open_weather',
      true,
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledWith({
      input: { latitude: 40.7128, longitude: -74.006 },
      userAgent: 'integration-test/1.0',
      providerId: 'open_weather',
      httpCode: 200,
      success: true,
    });
  });

  it('falls back to the secondary provider when the primary provider fails', async () => {
    const fallbackWeather = buildWeatherData('Paris', 48.8566, 2.3522);

    primaryProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('OpenWeather unavailable'),
    );
    fallbackProvider.getCurrentWeatherByLocationQuery.mockResolvedValueOnce(
      fallbackWeather,
    );

    const result = await service.getCurrentWeather(
      { city: 'paris' } as WeatherReqDto,
      { userAgent: 'integration-test/1.0' },
    );

    expect(result).toMatchObject({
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
    expect(weatherLoggingService.logProviderCall).toHaveBeenNthCalledWith(
      1,
      'open_weather',
      false,
      'OpenWeather unavailable',
    );
    expect(weatherLoggingService.logProviderCall).toHaveBeenNthCalledWith(
      2,
      'weatherbit',
      true,
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledTimes(1);
    expect(redisService.set).toHaveBeenCalledWith(
      KeyFormatsUtils.weatherDataLocation('paris', 'weatherbit'),
      JSON.stringify(fallbackWeather),
      300,
    );
  });

  it('stops trying providers after the configured try limit', async () => {
    const thirdProvider = createProviderMock('mock_three', 'Mock Three');
    const fourthProvider = createProviderMock('mock_four', 'Mock Four');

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

    await expect(
      service.getCurrentWeather({ city: 'athens' } as WeatherReqDto, {
        userAgent: 'integration-test/1.0',
      }),
    ).rejects.toThrow('Service temporarily unavailable.');

    expect(primaryProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'athens',
    );
    expect(fallbackProvider.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith(
      'athens',
    );
    expect(thirdProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(fourthProvider.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    expect(weatherLoggingService.logProviderCall).toHaveBeenCalledTimes(2);
  });

  it('returns bad request when a provider reports a client-side weather lookup error', async () => {
    primaryProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      createAxiosStatusError(404),
    );
    fallbackProvider.getCurrentWeatherByLocationQuery.mockRejectedValueOnce(
      new Error('Fallback provider failed'),
    );

    await expect(
      service.getCurrentWeather({ city: 'berlin' } as WeatherReqDto, {
        userAgent: 'integration-test/1.0',
      }),
    ).rejects.toThrow('Invalid input data provided.');

    expect(weatherLoggingService.logProviderCall).toHaveBeenNthCalledWith(
      1,
      'open_weather',
      false,
      'Provider returned 404',
    );
    expect(weatherLoggingService.logProviderCall).toHaveBeenNthCalledWith(
      2,
      'weatherbit',
      false,
      'Fallback provider failed',
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenNthCalledWith(
      1,
      {
        input: { city: 'berlin' },
        userAgent: 'integration-test/1.0',
        providerId: 'open_weather',
        httpCode: 404,
        success: false,
      },
    );
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenNthCalledWith(
      2,
      {
        input: { city: 'berlin' },
        userAgent: 'integration-test/1.0',
        providerId: null,
        httpCode: 404,
        success: false,
      },
    );
  });

  it('returns service unavailable when every provider fails', async () => {
    primaryProvider.getCurrentWeatherByCoords.mockRejectedValueOnce(
      new Error('OpenWeather timed out'),
    );
    fallbackProvider.getCurrentWeatherByCoords.mockRejectedValueOnce(
      new Error('Weatherbit timed out'),
    );

    await expect(
      service.getCurrentWeather(
        { latitude: 40.7128, longitude: -74.006 } as WeatherReqDto,
        { userAgent: 'integration-test/1.0' },
      ),
    ).rejects.toThrow('Service temporarily unavailable.');

    expect(primaryProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(fallbackProvider.getCurrentWeatherByCoords).toHaveBeenCalledWith({
      latitude: 40.7128,
      longitude: -74.006,
    });
    expect(weatherLoggingService.logProviderCall).toHaveBeenCalledTimes(2);
    expect(weatherLoggingService.logWeatherRequest).toHaveBeenCalledWith({
      input: { latitude: 40.7128, longitude: -74.006 },
      userAgent: 'integration-test/1.0',
      providerId: null,
      httpCode: 503,
      success: false,
    });
  });
});