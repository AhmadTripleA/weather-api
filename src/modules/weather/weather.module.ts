import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WeatherController } from './weather.controller';
import { WeatherService } from './weather.service';
import { WeatherProviderCallLogs } from './entities/weather-provider-call-logs.entity';
import { WeatherRequestLogs } from './entities/weather-request-logs.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([WeatherRequestLogs, WeatherProviderCallLogs]),
  ],
  controllers: [WeatherController],
  providers: [WeatherService],
})
export class WeatherModule {}
