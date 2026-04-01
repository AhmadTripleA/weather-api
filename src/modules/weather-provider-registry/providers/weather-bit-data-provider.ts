import axios from 'axios';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WeatherLocationResDataDto } from '../../weather/dto/weather-location-data.dto';
import { IWeatherDataProvider } from '../interfaces/weather-data-provider';

type WeatherBitEntry = {
  weather?: {
    description?: string;
    code?: number;
  };
  temp?: number;
  rh?: number;
  app_temp?: number;
  wind_spd?: number;
  lat?: number;
  lon?: number;
  city_name?: string;
  country_code?: string;
};

type WeatherBitResponse = {
  data?: WeatherBitEntry[];
};

@Injectable()
export class WeatherBitDataProvider implements IWeatherDataProvider {
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('WEATHERBIT_API_KEY', '');
    this.timeoutMs = Number(
      this.configService.get<string>('WEATHER_PROVIDER_TIMEOUT_MS', '5000'),
    );
  }

  async getCurrentWeatherByCoords({
    latitude,
    longitude,
  }: {
    latitude: number;
    longitude: number;
  }): Promise<WeatherLocationResDataDto> {
    return this.fetchWeather({ lat: latitude, lon: longitude });
  }

  async getCurrentWeatherByLocationQuery(
    query: string,
  ): Promise<WeatherLocationResDataDto> {
    return this.fetchWeather({ city: query });
  }

  getProviderLabel(): string {
    return 'Weatherbit';
  }

  getProviderCode(): string {
    return 'weatherbit';
  }

  hasLocationQuerySupport(): boolean {
    return true;
  }

  async getHealthCheck(): Promise<{
    is_up: boolean;
    status: string;
    details?: Record<string, any>;
  }> {
    return {
      is_up: !!this.apiKey,
      status: this.apiKey ? 'up' : 'missing_api_key',
    };
  }

  private async fetchWeather(
    params: Record<string, string | number>,
  ): Promise<WeatherLocationResDataDto> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'Weatherbit API key is not configured.',
      );
    }

    const response = await axios.get<WeatherBitResponse>(
      'https://api.weatherbit.io/v2.0/current',
      {
        params: {
          ...params,
          key: this.apiKey,
          units: 'M',
        },
        timeout: this.timeoutMs,
      },
    );

    const current = response.data.data?.[0];
    if (
      !current ||
      typeof current.temp !== 'number' ||
      typeof current.rh !== 'number' ||
      typeof current.lat !== 'number' ||
      typeof current.lon !== 'number'
    ) {
      throw new ServiceUnavailableException(
        'Weatherbit returned an invalid response.',
      );
    }

    return {
      weather: {
        condition:
          current.weather?.description ??
          (typeof current.weather?.code === 'number'
            ? String(current.weather.code)
            : null),
        description: current.weather?.description ?? null,
        temperature: current.temp,
        humidity: current.rh,
        feelsLike:
          typeof current.app_temp === 'number' ? current.app_temp : null,
        windSpeed:
          typeof current.wind_spd === 'number' ? current.wind_spd : null,
      },
      location: {
        latitude: current.lat,
        longitude: current.lon,
        city: current.city_name,
        country: current.country_code ?? null,
      },
    };
  }
}
