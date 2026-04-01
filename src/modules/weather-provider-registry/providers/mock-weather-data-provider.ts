import { Injectable } from '@nestjs/common';
import { IWeatherDataProvider } from '../interfaces/weather-data-provider';
import { WeatherLocationResDataDto } from '../../weather/dto/weather-location-data.dto';

@Injectable()
export class MockWeatherDataProvider implements IWeatherDataProvider {
  async getCurrentWeatherByCoords({
    latitude,
    longitude,
  }: {
    latitude: number;
    longitude: number;
  }): Promise<WeatherLocationResDataDto> {
    return {
      weather: {
        condition: 'Sunny',
        description: 'Clear sky',
        temperature: 20,
        humidity: 40,
      },
      location: {
        latitude,
        longitude,
        city: 'Mock City',
      },
    };
  }

  async getCurrentWeatherByLocationQuery(
    _: string,
  ): Promise<WeatherLocationResDataDto | null> {
    return null;
  }

  getProviderLabel(): string {
    return 'Mock Weather Provider';
  }

  getProviderCode(): string {
    return 'mock';
  }

  hasLocationQuerySupport(): boolean {
    return false;
  }

  async getHealthCheck(): Promise<{
    is_up: boolean;
    status: string;
    details?: Record<string, any>;
  }> {
    return {
      is_up: true,
      status: 'up',
      details: {
        lastChecked: new Date().toISOString(),
      },
    };
  }
}
