import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateWeatherProviderDto {
  @ApiProperty({ example: 'OpenWeather', description: 'Provider label' })
  @IsString()
  @IsNotEmpty()
  label: string;

  @ApiProperty({ example: 5, description: 'Sort order value (lower value = higher priority)' })
  @IsNumber()
  @Min(1)
  @Max(100)
  order: number;

  @ApiProperty({ example: true, description: 'Whether provider is active' })
  @IsBoolean()
  @IsOptional()
  active?: boolean;

  @ApiProperty({ example: false, description: 'Whether provider is primary' })
  @IsBoolean()
  @IsOptional()
  is_primary?: boolean;
}
