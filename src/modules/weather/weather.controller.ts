import { Controller, Get, Headers, Query, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { WeatherService } from './weather.service';
import { CustomThrottlerGuard } from '../../common/guards/throttler.guard';
import { WeatherReqDto } from './dto/weather-req.dto';
import {
  ApiOkResponse,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { WeatherResDto } from './dto/weather-res.dto';

@ApiTags('weather')
@Controller('weather')
export class WeatherController {
  constructor(private readonly weatherService: WeatherService) {}

  @Get()
  @UseGuards(CustomThrottlerGuard)
  @Throttle({ strict: { ttl: 60 * 1000, limit: 25, blockDuration: 30 * 1000 } })
  @ApiOkResponse({ type: WeatherResDto })
  @ApiQuery({
    name: 'latitude',
    required: false,
    type: Number,
    example: 40.7128,
  })
  @ApiQuery({
    name: 'longitude',
    required: false,
    type: Number,
    example: -74.006,
  })
  @ApiQuery({ name: 'city', required: false, type: String, example: 'Amman' })
  async getCurrent(
    @Query() query: WeatherReqDto,
    @Headers('user-agent') userAgent?: string,
  ): Promise<WeatherResDto> {
    return this.weatherService.getCurrentWeather(query, { userAgent });
  }
}
