import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { WeatherReqDto } from './dto/weather-req.dto';
import { WeatherResDto } from './dto/weather-res.dto';
import { MockWeatherDataProvider } from './providers/mock-weather-data-provider';
import { WeatherLocationResDataDto } from './dto/weather-location-data.dto';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { IWeatherDataProvider, LocationIQResult } from './interfaces';
import { RedisService } from '../redis/redis.service';
import { KeyFormatsUtils } from 'src/common/utils/key-format-utils';

@Injectable()
export class WeatherService {
  // <providerId, providerInstance>
  private readonly providersMap: Record<string, IWeatherDataProvider> = {};
  private readonly providerPriorityList: string[] = [];
  private readonly fallbackWeatherDataProvider: IWeatherDataProvider;
  private readonly _locationIqApiKey: string;

  constructor(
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

  async getCurrentWeather(input: WeatherReqDto): Promise<WeatherResDto> {
    if (!input || !this.validateWeatherReq(input)) {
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
          (await this.redisService.getParsedJson<WeatherLocationResDataDto>(
            KeyFormatsUtils.weatherDataLocation(input.city),
          )) ||
          (await this.fallbackWeatherDataProvider.getCurrentWeatherByLocationQuery(
            input.city,
          ));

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
    }

    if (!weatherData) {
      throw new ServiceUnavailableException(
        'Internal Service Error: Service Unavailable.',
      );
    }

    const result: WeatherResDto = {
      data: weatherData,
      provider: this.fallbackWeatherDataProvider.getProviderLabel(),
      timestamp: Date.now(),
    };

    return result;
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
