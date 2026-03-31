import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import {
  ServiceUnavailableException,
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { WeatherReqDto } from './dto/weather-req.dto';
import { WeatherResDto } from './dto/weather-res.dto';
import { MockWeatherDataProvider } from './providers/mock-weather-data-provider';
import { WeatherLocationResDataDto } from './dto/weather-location-data.dto';
import { IWeatherDataProvider, LocationIQResult } from './interfaces';
import { RedisService } from '../redis/redis.service';
import { KeyFormatsUtils } from 'src/common/utils/key-format-utils';
import { WeatherRequestLogs } from './entities/weather-request-logs.entity';
import { WeatherProviderCallLogs } from './entities/weather-provider-call-logs.entity';

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  // <providerId, providerInstance>
  private readonly providersMap: Record<string, IWeatherDataProvider> = {};
  private readonly providerPriorityList: string[] = [];
  private readonly fallbackWeatherDataProvider: IWeatherDataProvider;
  private readonly _locationIqApiKey: string;

  constructor(
    @InjectRepository(WeatherRequestLogs)
    private readonly weatherRequestLogsRepository: Repository<WeatherRequestLogs>,
    @InjectRepository(WeatherProviderCallLogs)
    private readonly weatherProviderCallLogsRepository: Repository<WeatherProviderCallLogs>,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
  ) {
    this.fallbackWeatherDataProvider = new MockWeatherDataProvider();

    this.providersMap[this.fallbackWeatherDataProvider.getProviderId()] =
      this.fallbackWeatherDataProvider;

    this._locationIqApiKey = this.configService.get<string>(
      'LOCATION_IQ_API_KEY',
      '',
    );
  }

  async getCurrentWeather(
    input: WeatherReqDto,
    metadata: { userAgent?: string } = {},
  ): Promise<WeatherResDto> {
    const providerId = this.fallbackWeatherDataProvider.getProviderId();

    if (!input || !this.validateWeatherReq(input)) {
      this.logWeatherRequest({
        input,
        userAgent: metadata.userAgent,
        providerId,
        httpCode: 400,
        success: false,
      });

      throw new BadRequestException(
        'Invalid request data: must provide either city or both latitude and longitude',
      );
    }

    let weatherData: WeatherLocationResDataDto | null = null;
    const latLonPair = {
      latitude: input.latitude || 0,
      longitude: input.longitude || 0,
    };

    if (input.city) {
      if (this.fallbackWeatherDataProvider.hasLocationQuerySupport()) {
        weatherData =
          await this.redisService.getParsedJson<WeatherLocationResDataDto>(
            KeyFormatsUtils.weatherDataLocation(input.city),
          );

        if (!weatherData) {
          weatherData =
            await this.fallbackWeatherDataProvider.getCurrentWeatherByLocationQuery(
              input.city,
            );

          this.logProviderCall(providerId, !!weatherData);
        }

        // only cache when user has queried correctly by city
        if (
          weatherData &&
          weatherData.location.city &&
          input.city.toLowerCase().trim() ===
            weatherData.location.city.toLowerCase().trim()
        ) {
          await this.redisService.set(
            KeyFormatsUtils.weatherDataLocation(input.city),
            JSON.stringify(weatherData),
            300, // 5 minutes
          );
        }
      } else {
        const { latitude, longitude } = await this.extractLocationPairFromQuery(
          input.city,
        );

        latLonPair.latitude = latitude;
        latLonPair.longitude = longitude;
      }
    }

    if (!weatherData) {
      weatherData =
        await this.fallbackWeatherDataProvider.getCurrentWeatherByCoords(
          latLonPair,
        );

      this.logProviderCall(providerId, !!weatherData);
    }

    if (!weatherData) {
      this.logWeatherRequest({
        input,
        userAgent: metadata.userAgent,
        providerId,
        httpCode: 503,
        success: false,
      });

      throw new ServiceUnavailableException(
        'Internal Service Error: Service Unavailable.',
      );
    }

    const result: WeatherResDto = {
      data: weatherData,
      provider: this.fallbackWeatherDataProvider.getProviderLabel(),
      timestamp: Date.now(),
    };

    this.logWeatherRequest({
      input,
      userAgent: metadata.userAgent,
      providerId,
      httpCode: 200,
      success: true,
    });

    return result;
  }

  private async logWeatherRequest(params: {
    input: WeatherReqDto;
    userAgent?: string;
    providerId: string;
    httpCode: number;
    success: boolean;
  }): Promise<void> {
    try {
      const log: Partial<WeatherRequestLogs> = {
        user_agent: params.userAgent || 'unknown',
        location_query: params.input?.city || null,
        latitude: params.input?.latitude ?? null,
        longitude: params.input?.longitude ?? null,
        provider_id: params.providerId,
        http_code: params.httpCode,
        success: params.success,
      };

      await this.weatherRequestLogsRepository.save(log);
    } catch (error) {
      this.logger.warn(`Failed to write weather request log: ${String(error)}`);
    }
  }

  private async logProviderCall(
    providerId: string,
    success: boolean,
  ): Promise<void> {
    try {
      const log: Partial<WeatherProviderCallLogs> = {
        provider_id: providerId,
        success,
      };

      await this.weatherProviderCallLogsRepository.save(log);
    } catch (error) {
      this.logger.warn(`Failed to write provider call log: ${String(error)}`);
    }
  }

  private validateWeatherReq(data: WeatherReqDto): boolean {
    if (data.city) {
      // fail if all 3 are provided
      return data.latitude === undefined && data.longitude === undefined;
    } else {
      return data.latitude !== undefined && data.longitude !== undefined;
    }
  }
  private async extractLocationPairFromQuery(query: string): Promise<{
    latitude: number;
    longitude: number;
  }> {
    const result = { latitude: 0, longitude: 0 };

    try {
      const res = await axios.get<LocationIQResult[]>(
        `https://us1.locationiq.com/v1/search`,
        {
          headers: {
            accept: 'application/json',
          },
          params: {
            key: this._locationIqApiKey,
            q: query,
            format: 'json',
            limit: 1,
          },
        },
      );

      if (res.data && res.data.length) {
        const location = res.data[0];
        result.latitude = location.lat ? parseFloat(location.lat) : 0;
        result.longitude = location.lon ? parseFloat(location.lon) : 0;
      }
    } catch (error) {
      // soft fail and log for debugging
      console.error('Error fetching location data from LocationIQ:', error);
    }

    return result;
  }
}
