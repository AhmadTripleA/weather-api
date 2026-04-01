import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeatherController } from './weather.controller';
import { WeatherService } from './weather.service';
import { WeatherProviderCallLogs } from './entities/weather-provider-call-logs.entity';
import { WeatherRequestLogs } from './entities/weather-request-logs.entity';
import { WeatherProviderModule } from '../weather-provider/weather-provider.module';
import { WeatherProviderRegistryModule } from '../weather-provider-registry/weather-provider-registry.module';
import { WeatherLoggingService } from './providers/weather-logging.service';
import { WeatherProvider } from '../weather-provider/weather-provider.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WeatherRequestLogs,
      WeatherProviderCallLogs,
      WeatherProvider,
    ]),
    WeatherProviderRegistryModule,
    WeatherProviderModule,
  ],
  controllers: [WeatherController],
  providers: [WeatherService, WeatherLoggingService],
})
export class WeatherModule {}
