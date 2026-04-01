import { WeatherLocationResDataDto } from '../../weather/dto/weather-location-data.dto';

export interface IWeatherDataProvider {
  getCurrentWeatherByCoords({
    latitude,
    longitude,
  }: {
    latitude: number;
    longitude: number;
  }): Promise<WeatherLocationResDataDto>;

  getCurrentWeatherByLocationQuery(
    query: string,
  ): Promise<WeatherLocationResDataDto | null>;

  getProviderLabel(): string;

  getProviderCode(): string;

  hasLocationQuerySupport(): boolean | Promise<boolean>;

  getHealthCheck(): Promise<{
    is_up: boolean;
    status: string;
    details?: Record<string, any>;
  }>;
}
