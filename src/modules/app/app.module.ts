import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CacheModule } from '@nestjs/cache-manager';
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
    CacheModule.register({
      isGlobal: true,
      ttl: 5 * 60 * 1000,
      max: 100,
    }),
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
        autoLoadEntities: true,
        logging: ['error', 'warn'],
        synchronize: false,
      }),
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: 'strict',
          ttl: 60 * 1000,
          limit: 10,
          blockDuration: 30 * 1000,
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
