import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

export class WeatherLocationResDataDto {
  @IsObject()
  @ApiProperty({
    description: 'The weather information for the location',
    example: {
      condition: 'Clear',
      description: 'Clear sky',
      temperature: 20,
      humidity: 40,
    },
  })
  weather: {
    condition: string | null;
    description: string | null;
    temperature: number | null;
    humidity: number | null;
    // any additional info per provider
    [key: string]: any;
  };

  @IsObject()
  @ApiProperty({
    description: 'The location information for the weather data',
    example: {
      latitude: 40.7128,
      longitude: -74.0060,
    },
  })
  location: {
    latitude: number;
    longitude: number;
    city?: string;
    // any additional info per provider
    [key: string]: any;
  };
}
