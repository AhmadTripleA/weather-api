import {
  BadRequestException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AxiosError } from 'axios';
import { WeatherReqDto } from './dto/weather-req.dto';
import { WeatherResDto } from './dto/weather-res.dto';
import { WeatherLocationResDataDto } from './dto/weather-location-data.dto';
import { IWeatherDataProvider } from '../weather-provider-registry/interfaces';
import { WeatherLoggingService } from './providers/weather-logging.service';
import { WeatherProviderRegistryService } from '../weather-provider-registry/weather-provider-registry.service';
import { RedisService } from '../redis/redis.service';
import { KeyFormatsUtils } from 'src/common/utils/key-format-utils';

@Injectable()
export class WeatherService {
  private readonly logger = new Logger(WeatherService.name);

  private readonly providerTryLimit: number;

  constructor(
    private readonly providerRegistry: WeatherProviderRegistryService,
    private readonly weatherLoggingService: WeatherLoggingService,
    private readonly redisService: RedisService,
    private readonly configService: ConfigService,
  ) {
    const configuredLimit = Number(
      this.configService.get<string>('WEATHER_PROVIDER_TRY_LIMIT', '2'),
    );
    this.providerTryLimit =
      Number.isInteger(configuredLimit) && configuredLimit > 0
        ? configuredLimit
        : 2;
  }

  async getCurrentWeather(
    input: WeatherReqDto,
    metadata: { userAgent?: string } = {},
  ): Promise<WeatherResDto> {
    if (!input || !this.validateWeatherReq(input)) {
      this.weatherLoggingService.logWeatherRequest({
        input,
        userAgent: metadata.userAgent,
        providerId: null,
        httpCode: 400,
        success: false,
      });

      throw new BadRequestException(
        'Invalid request data: must provide either city or both latitude and longitude',
      );
    }

    const availableProviders = await this.providerRegistry.getAllProviders();

    let index = 0;
    let badRequestCode: number = 0; // 0 is false
    for (const provider of availableProviders) {
      if (index++ >= this.providerTryLimit) 
        break;

      if (input.city && !provider.hasLocationQuerySupport()) {
        continue;
      }

      const providerCode = provider.getProviderCode();
      try {
        let weatherData = input.city
          ? await this.redisService.getParsedJson<WeatherLocationResDataDto>(
              KeyFormatsUtils.weatherDataLocation(input.city, providerCode),
            )
          : await this.fetchWeatherFromProvider(provider, input);

        if (!weatherData) {
          // incase city cache failed
          weatherData = await this.fetchWeatherFromProvider(provider, input);
        }

        this.weatherLoggingService.logProviderCall(providerCode, true);

        const result: WeatherResDto = {
          data: weatherData,
          provider: provider.getProviderLabel(),
          timestamp: Date.now(),
        };

        // ** Success case

        if (
          input.city &&
          weatherData.location.city &&
          input.city === weatherData.location.city.toLowerCase()
        ) {
          // cache possibly common case
          this.redisService.set(
            KeyFormatsUtils.weatherDataLocation(input.city, providerCode),
            JSON.stringify(weatherData),
            300, // 5 minutes
          );
        }

        this.weatherLoggingService.logWeatherRequest({
          input,
          userAgent: metadata.userAgent,
          providerId: providerCode,
          httpCode: 200,
          success: true,
        });

        return result;
      } catch (error) {
        let failureReason =
          error instanceof Error
            ? error.message.slice(0, 1000)
            : 'Unknown provider error';

        if (error instanceof AxiosError && error.status) {
          // user probably sent incorrect lat/long or incorrect city name
          if (error.status == 400 || error.status == 404) {
            badRequestCode = error.status;
            this.weatherLoggingService.logWeatherRequest({
              input,
              userAgent: metadata.userAgent,
              providerId: providerCode,
              httpCode: error.status,
              success: false,
            });
          }
        }

        this.weatherLoggingService.logProviderCall(
          providerCode,
          false,
          failureReason,
        );

        this.logger.warn(`Provider ${providerCode} failed: ${failureReason}`);
      }
    }

    // ** Failed cases

    if (badRequestCode != 0) {
      this.weatherLoggingService.logWeatherRequest({
        input,
        userAgent: metadata.userAgent,
        providerId: null,
        httpCode: badRequestCode,
        success: false,
      });
      throw new BadRequestException('Invalid input data provided.');
    } else {
      this.weatherLoggingService.logWeatherRequest({
        input,
        userAgent: metadata.userAgent,
        providerId: null,
        httpCode: 503,
        success: false,
      });
      throw new ServiceUnavailableException({
        message: 'Service temporarily unavailable.',
      });
    }
  }

  private validateWeatherReq(data: WeatherReqDto): boolean {
    if (data.city) {
      return data.latitude === undefined && data.longitude === undefined;
    }
    return data.latitude !== undefined && data.longitude !== undefined;
  }

  private async fetchWeatherFromProvider(
    provider: IWeatherDataProvider,
    input: WeatherReqDto,
  ): Promise<WeatherLocationResDataDto> {
    if (input.city) {
      const weatherData = await provider.getCurrentWeatherByLocationQuery(
        input.city,
      );

      if (!weatherData) {
        throw new ServiceUnavailableException(
          `${provider.getProviderCode()} returned empty weather data.`,
        );
      }

      return weatherData;
    }

    return provider.getCurrentWeatherByCoords({
      latitude: input.latitude!,
      longitude: input.longitude!,
    });
  }
}
