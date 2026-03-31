import { IsNumber, IsString, ValidateNested } from 'class-validator';
import { WeatherLocationResDataDto } from './weather-location-data.dto';
import { Type } from 'class-transformer';
import { ApiBody, ApiProperty } from '@nestjs/swagger';

export class WeatherResDto {
  @IsString()
  @ApiProperty({
    name: 'provider',
    example: 'MockWeatherProvider',
    description: 'The weather data provider that supplied the data',
    type: 'string',
  })
  provider: string;

  @ValidateNested()
  @ApiProperty({
    name: 'data',
    description: 'The weather data for the requested location',
    type: () => WeatherLocationResDataDto,
  })
  @Type(() => WeatherLocationResDataDto)
  data: WeatherLocationResDataDto;

  @IsNumber()
  @ApiProperty({
    name: 'timestamp',
    example: 1633024800,
    description: 'The timestamp when the weather data was fetched',
    type: 'number',
  })
  timestamp: number;
}
