import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeatherProviderController } from './weather-provider.controller';
import { WeatherProviderService } from './weather-provider.service';
import { WeatherProvider } from './weather-provider.entity';
import { WeatherProviderRegistryModule } from '../weather-provider-registry/weather-provider-registry.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([WeatherProvider]),
    WeatherProviderRegistryModule,
  ],
  controllers: [WeatherProviderController],
  providers: [WeatherProviderService],
  exports: [WeatherProviderService],
})
export class WeatherProviderModule {}
