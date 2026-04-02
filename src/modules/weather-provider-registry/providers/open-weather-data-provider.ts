import axios from 'axios';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WeatherLocationResDataDto } from '../../weather/dto/weather-location-data.dto';
import { IWeatherDataProvider } from '../interfaces/weather-data-provider';
import { OpenWeatherResponse } from '../interfaces';



@Injectable()
export class OpenWeatherDataProvider implements IWeatherDataProvider {
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(private readonly configService: ConfigService) {
    this.apiKey = this.configService.get<string>('OPEN_WEATHER_API_KEY', '');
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
    return this.fetchWeather({ q: query });
  }

  getProviderLabel(): string {
    return 'OpenWeather';
  }

  getProviderCode(): string {
    return 'open_weather';
  }

  hasLocationQuerySupport(): boolean {
    return true;
  }

  async getHealthCheck(): Promise<{
    is_up: boolean;
    status: string;
    details?: Record<string, any>;
  }> {
    if (!this.apiKey) {
      return {
        is_up: false,
        status: 'missing_api_key',
      };
    }

    try {
      // open weather has no /status or /health calls
      await this.fetchWeather({ lat: 0, lon: 0 });
      return {
        is_up: true,
        status: 'up',
      };
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'unknown_error';
      return {
        is_up: false,
        status: 'unavailable',
        details: { error: message },
      };
    }
  }

  private async fetchWeather(
    params: Record<string, string | number>,
  ): Promise<WeatherLocationResDataDto> {
    if (!this.apiKey) {
      throw new ServiceUnavailableException(
        'OpenWeather is not configured.',
      );
    }

    const response = await axios.get<OpenWeatherResponse>(
      'https://api.openweathermap.org/data/2.5/weather',
      {
        params: {
          ...params,
          appid: this.apiKey,
          units: 'metric',
        },
        timeout: this.timeoutMs,
      },
    );

    const weather = response.data.weather?.[0];
    const temperature = response.data.main?.temp;
    const humidity = response.data.main?.humidity;
    const latitude = response.data.coord?.lat;
    const longitude = response.data.coord?.lon;

    if (
      !weather ||
      typeof temperature !== 'number' ||
      typeof humidity !== 'number' ||
      typeof latitude !== 'number' ||
      typeof longitude !== 'number'
    ) {
      throw new ServiceUnavailableException(
        'OpenWeather returned an invalid response.',
      );
    }

    return {
      weather: {
        condition: weather.main ?? weather.description ?? null,
        description: weather.description ?? null,
        temperature,
        humidity,
        feelsLike:
          typeof response.data.main?.feels_like === 'number'
            ? response.data.main.feels_like
            : null,
        windSpeed:
          typeof response.data.wind?.speed === 'number'
            ? response.data.wind.speed
            : null,
      },
      location: {
        latitude,
        longitude,
        city: response.data.name,
        country: response.data.sys?.country ?? null,
      },
    };
  }
}
