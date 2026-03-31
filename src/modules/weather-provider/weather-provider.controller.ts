import { Body, Controller, Param, Patch, Post } from '@nestjs/common';
import { ApiCreatedResponse, ApiNotFoundResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { WeatherProviderService } from './weather-provider.service';
import { CreateWeatherProviderDto } from './dto/create-weather-provider.dto';
import { WeatherProvider } from './weather-provider.entity';

@ApiTags('weather-provider')
@Controller('weather-provider')
export class WeatherProviderController {
  constructor(
    private readonly weatherProviderService: WeatherProviderService,
  ) {}

  @Post()
  @ApiCreatedResponse({ type: WeatherProvider })
  create(@Body() dto: CreateWeatherProviderDto): Promise<WeatherProvider> {
    return this.weatherProviderService.create(dto);
  }

  @Patch(':id/primary')
  @ApiOkResponse({ type: WeatherProvider })
  @ApiNotFoundResponse({ example: { message: 'Not Found' } })
  setPrimary(@Param('id') id: string): Promise<WeatherProvider | null> {
    return this.weatherProviderService.updatePrimaryProvider(id);
  }
}
