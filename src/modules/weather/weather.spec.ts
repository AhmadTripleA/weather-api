import { Test, TestingModule } from '@nestjs/testing';
import { WeatherService } from './weather.service';
import { WeatherController } from './weather.controller';
import { getRepositoryToken } from '@nestjs/typeorm';
import { WeatherRequestLogs } from './entities/weather-request-logs.entity';
import { WeatherProviderCallLogs } from './entities/weather-provider-call-logs.entity';
import { WeatherProviderRegistryService } from '../weather-provider-registry/weather-provider-registry.service';
import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { IWeatherDataProvider } from '../weather-provider-registry/interfaces';
import { WeatherReqDto } from './dto/weather-req.dto';
import { CustomThrottlerGuard } from '../../common/guards/throttler.guard';

describe('WeatherModule', () => {
  let service: WeatherService;
  let controller: WeatherController;

  const mockWeatherRequestLogsRepository = {
    save: jest.fn().mockResolvedValue({}),
  };

  const mockWeatherProviderCallLogsRepository = {
    save: jest.fn().mockResolvedValue({}),
  };

  const primaryProviderMock: Partial<IWeatherDataProvider> = {
    getProviderCode: () => 'PRIMARY',
    getProviderLabel: () => 'Primary Provider',
    getCurrentWeatherByLocationQuery: jest.fn(),
    getCurrentWeatherByCoords: jest.fn(),
  };

  const fallbackProviderMock: Partial<IWeatherDataProvider> = {
    getProviderCode: () => 'FALLBACK',
    getProviderLabel: () => 'Fallback Provider',
    getCurrentWeatherByLocationQuery: jest.fn(),
    getCurrentWeatherByCoords: jest.fn(),
  };

  const mockProviderRegistry = {
    getAllProviders: jest.fn().mockResolvedValue([primaryProviderMock, fallbackProviderMock]),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [WeatherController],
      providers: [
        WeatherService,
        {
          provide: getRepositoryToken(WeatherRequestLogs),
          useValue: mockWeatherRequestLogsRepository,
        },
        {
          provide: getRepositoryToken(WeatherProviderCallLogs),
          useValue: mockWeatherProviderCallLogsRepository,
        },
        {
          provide: WeatherProviderRegistryService,
          useValue: mockProviderRegistry,
        },
      ],
    })
    .overrideGuard(CustomThrottlerGuard)
    .useValue({ canActivate: () => true })
    .compile();

    service = module.get<WeatherService>(WeatherService);
    controller = module.get<WeatherController>(WeatherController);

    jest.clearAllMocks();
  });

  describe('WeatherService', () => {
    it('should throw BadRequestException if validation fails', async () => {
      await expect(service.getCurrentWeather({} as any)).rejects.toThrow(BadRequestException);
      await expect(service.getCurrentWeather({ city: 'London', latitude: 10 } as any)).rejects.toThrow(BadRequestException);
    });

    it('should return data from primary provider if successful', async () => {
      const weatherData = { temp: 20, condition: 'Clear' } as any;
      (primaryProviderMock.getCurrentWeatherByLocationQuery as jest.Mock).mockResolvedValue(weatherData);

      const req: WeatherReqDto = { city: 'London' };
      const res = await service.getCurrentWeather(req);

      expect(res.provider).toBe('Primary Provider');
      expect(res.data).toBe(weatherData);
      expect(primaryProviderMock.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith('London');
      expect(fallbackProviderMock.getCurrentWeatherByLocationQuery).not.toHaveBeenCalled();
    });

    it('should fall back to secondary provider if primary fails', async () => {
      (primaryProviderMock.getCurrentWeatherByLocationQuery as jest.Mock).mockRejectedValue(new Error('Failed'));
      const weatherData = { temp: 15, condition: 'Cloudy' } as any;
      (fallbackProviderMock.getCurrentWeatherByLocationQuery as jest.Mock).mockResolvedValue(weatherData);

      const req: WeatherReqDto = { city: 'Paris' };
      const res = await service.getCurrentWeather(req);

      expect(res.provider).toBe('Fallback Provider');
      expect(res.data).toBe(weatherData);
      expect(primaryProviderMock.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith('Paris');
      expect(fallbackProviderMock.getCurrentWeatherByLocationQuery).toHaveBeenCalledWith('Paris');
    });

    it('should throw ServiceUnavailableException if all providers fail', async () => {
      (primaryProviderMock.getCurrentWeatherByCoords as jest.Mock).mockRejectedValue(new Error('Failed'));
      (fallbackProviderMock.getCurrentWeatherByCoords as jest.Mock).mockRejectedValue(new Error('Failed'));

      const req: WeatherReqDto = { latitude: 10, longitude: 20 };
      await expect(service.getCurrentWeather(req)).rejects.toThrow(ServiceUnavailableException);

      expect(primaryProviderMock.getCurrentWeatherByCoords).toHaveBeenCalledWith({ latitude: 10, longitude: 20 });
      expect(fallbackProviderMock.getCurrentWeatherByCoords).toHaveBeenCalledWith({ latitude: 10, longitude: 20 });
    });
  });

  describe('WeatherController', () => {
    it('should handle request through controller', async () => {
      const weatherData = { temp: 20, condition: 'Clear' } as any;

      jest.spyOn(service, 'getCurrentWeather').mockResolvedValue({
         data: weatherData,
         provider: 'Primary Provider',
         timestamp: 123456789
      });

      const req: WeatherReqDto = { city: 'London' };
      const res = await controller.getCurrent(req, 'Jest');

      expect(service.getCurrentWeather).toHaveBeenCalledWith(req, { userAgent: 'Jest' });
      expect(res.provider).toBe('Primary Provider');
      expect(res.data).toBe(weatherData);
    });
  });
});
