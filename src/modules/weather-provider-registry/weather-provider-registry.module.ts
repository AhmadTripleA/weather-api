import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeatherProvider } from '../weather-provider/weather-provider.entity';
import { OpenWeatherDataProvider } from './providers/open-weather-data-provider';
import { WeatherBitDataProvider } from './providers/weather-bit-data-provider';
import { MockWeatherDataProvider } from './providers/mock-weather-data-provider';
import { WeatherProviderRegistryService } from './weather-provider-registry.service';

@Module({
  imports: [TypeOrmModule.forFeature([WeatherProvider])],
  providers: [
    OpenWeatherDataProvider,
    WeatherBitDataProvider,
    MockWeatherDataProvider,
    WeatherProviderRegistryService,
  ],
  exports: [
    OpenWeatherDataProvider,
    WeatherBitDataProvider,
    MockWeatherDataProvider,
    WeatherProviderRegistryService,
  ],
})
export class WeatherProviderRegistryModule {}
