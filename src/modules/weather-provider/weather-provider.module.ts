import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeatherProviderController } from './weather-provider.controller';
import { WeatherProviderService } from './weather-provider.service';
import { WeatherProvider } from './weather-provider.entity';

@Module({
  imports: [TypeOrmModule.forFeature([WeatherProvider])],
  controllers: [WeatherProviderController],
  providers: [WeatherProviderService],
})
export class WeatherProviderModule {}
