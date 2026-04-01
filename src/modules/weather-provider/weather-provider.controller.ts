import { Body, Controller, Get, Param, Patch, Post, Query, BadRequestException, NotFoundException } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiTags,
  ApiQuery,
} from '@nestjs/swagger';
import { WeatherProviderService } from './weather-provider.service';
import { WeatherProviderRegistryService } from '../weather-provider-registry/weather-provider-registry.service';
import { CreateWeatherProviderDto } from './dto/create-weather-provider.dto';
import { WeatherProvider } from './weather-provider.entity';
import { ReorderWeatherProvidersDto } from './dto/reorder-weather-providers.dto';

@ApiTags('weather-provider')
@Controller('weather-provider')
export class WeatherProviderController {
  constructor(
    private readonly weatherProviderService: WeatherProviderService,
    private readonly providerRegistryService: WeatherProviderRegistryService,
  ) {}

  @Post()
  @ApiCreatedResponse({ type: WeatherProvider })
  create(@Body() dto: CreateWeatherProviderDto): Promise<WeatherProvider> {
    return this.weatherProviderService.create(dto);
  }

  @Get()
  @ApiOkResponse({ type: WeatherProvider, isArray: true })
  findAll(): Promise<WeatherProvider[]> {
    return this.weatherProviderService.findAll();
  }

  @Patch('order')
  @ApiOkResponse({ type: WeatherProvider, isArray: true })
  reorder(
    @Body() dto: ReorderWeatherProvidersDto,
  ): Promise<WeatherProvider[]> {
    return this.weatherProviderService.reorderProviders(dto);
  }

  @Get('health')
  @ApiOkResponse({ description: 'Provider health check result' })
  @ApiQuery({
    name: 'provider_name',
    required: true,
    type: String,
    example: 'open-weather',
  })
  async checkProviderHealth(@Query('provider_name') providerName: string) {
    if (!providerName) {
      throw new BadRequestException('provider_name is required');
    }

    const provider = this.providerRegistryService.getProviderByCode(providerName);
    if (!provider) {
      throw new NotFoundException(`Provider not found: ${providerName}`);
    }

    return await provider.getHealthCheck();
  }

  @Patch(':id/primary')
  @ApiOkResponse({ type: WeatherProvider })
  @ApiNotFoundResponse({ example: { message: 'Not Found' } })
  setPrimary(@Param('id') id: string): Promise<WeatherProvider | null> {
    return this.weatherProviderService.updatePrimaryProvider(id);
  }
}
