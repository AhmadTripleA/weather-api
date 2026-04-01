import { ApiProperty } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class CreateWeatherProviderDto {
  @ApiProperty({
    example: 'open-weather',
    description: 'Stable provider code used by the runtime provider registry',
  })
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9-]+$/)
  code: string;

  @ApiProperty({ example: 'OpenWeather', description: 'Provider label' })
  @IsString()
  @IsOptional()
  label?: string;

  @ApiProperty({ example: 5, description: 'Sort order value (0 = primary provider)' })
  @IsNumber()
  @Min(0)
  @Max(100)
  @IsOptional()
  order?: number;

  @ApiProperty({ example: true, description: 'Whether provider is active' })
  @IsBoolean()
  @IsOptional()
  active?: boolean;
}
