import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, ArrayUnique, IsArray, IsString } from 'class-validator';

export class ReorderWeatherProvidersDto {
  @ApiProperty({
    example: ['open-weather', 'weatherbit'],
    description:
      'Ordered list of provider codes. Omitted registered providers are appended after these codes.',
    type: [String],
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsString({ each: true })
  providerCodes: string[];
}
