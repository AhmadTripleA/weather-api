import { Test, TestingModule } from '@nestjs/testing';
import { WeatherService } from './weather.service';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { RedisService } from '../redis/redis.service';
import { MockRedisService } from 'src/common/mocks/redis-mock';
import { WeatherController } from './weather.controller';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WeatherRequestLogs } from './entities/weather-request-logs.entity';
import { WeatherProviderCallLogs } from './entities/weather-provider-call-logs.entity';

const weatherRequestLogsRepositoryMock = {
  create: jest.fn((dto) => dto),
  save: jest.fn().mockResolvedValue(undefined),
};

const weatherProviderCallLogsRepositoryMock = {
  create: jest.fn((dto) => dto),
  save: jest.fn().mockResolvedValue(undefined),
};

describe('WeatherService', () => {
  let service: WeatherService;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
      ],
      providers: [
        WeatherService,
        {
          provide: RedisService,
          useClass: MockRedisService,
        },
        {
          provide: getRepositoryToken(WeatherRequestLogs),
          useValue: weatherRequestLogsRepositoryMock,
        },
        {
          provide: getRepositoryToken(WeatherProviderCallLogs),
          useValue: weatherProviderCallLogsRepositoryMock,
        },
      ],
    }).compile();

    service = app.get<WeatherService>(WeatherService);
  });

  describe('Validation Rules', () => {
    it('should return current weather data for a valid request #1', async () => {
      expect(
        service.getCurrentWeather({ city: 'Amman' }),
      ).resolves.toBeDefined();
    });
    it('should return current weather data for a valid request #2', async () => {
      expect(
        service.getCurrentWeather({ latitude: 40.7128, longitude: -74.0060 }),
      ).resolves.toBeDefined();
    });

    it('should return bad request error for invalid input #1', async () => {
      expect(
        service.getCurrentWeather({ city: 'Amman', latitude: 40.7128 }),
      ).rejects.toThrow("Invalid request data: must provide either city or both latitude and longitude");
    });
    
    it('should return bad request error for invalid input #2', async () => {
      expect(
        service.getCurrentWeather({ city: 'Amman', longitude: -74.0060 }),
      ).rejects.toThrow("Invalid request data: must provide either city or both latitude and longitude");
    });
  });
});

describe('WeatherController', () => {
  let controller: WeatherController;

  beforeEach(async () => {
    const app: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        ThrottlerModule.forRoot({
          throttlers: [
            {
              ttl: 60,
              limit: 100,
              blockDuration: 30,
            },
          ],
        }),
      ],
      controllers: [WeatherController],
      providers: [
        WeatherService,
        {
          provide: RedisService,
          useClass: MockRedisService,
        },
        {
          provide: getRepositoryToken(WeatherRequestLogs),
          useValue: weatherRequestLogsRepositoryMock,
        },
        {
          provide: getRepositoryToken(WeatherProviderCallLogs),
          useValue: weatherProviderCallLogsRepositoryMock,
        },
      ],
    }).compile();

    controller = app.get<WeatherController>(WeatherController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });
});
