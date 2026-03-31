import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { WeatherModule } from '../weather/weather.module';
import { WeatherProviderModule } from '../weather-provider/weather-provider.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { RedisModule } from '../redis/redis.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('DB_HOST', 'localhost'),
        port: parseInt(configService.get('DB_PORT', '5432'), 10),
        username: configService.get('DB_USERNAME', 'postgres'),
        password: configService.get('DB_PASSWORD', 'postgres'),
        database: configService.get('DB_NAME', 'weather_api'),
        entities: ['*.entity.ts'],
        logging: ['error', 'warn'],
        synchronize: false,
      }),
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60,
          limit: 100,
          blockDuration: 30,
        },
      ],
    }),

    // Global Modules
    RedisModule,

    // API Modules
    WeatherModule,
    WeatherProviderModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
