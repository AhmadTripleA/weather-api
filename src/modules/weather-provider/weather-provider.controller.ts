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

  @Get('health')
  @ApiOkResponse({ description: 'Provider health check result' })
  @ApiQuery({
    name: 'provider_code',
    required: true,
    type: String,
    example: 'weatherbit',
  })
  async checkProviderHealth(@Query('provider_code') providerCode: string) {
    if (!providerCode) {
      throw new BadRequestException('provider_code is required');
    }

    const provider =
      this.providerRegistryService.getProviderByCode(providerCode);
    if (!provider) {
      throw new NotFoundException(`Provider not found: ${providerCode}`);
    }

    return await provider.getHealthCheck();
  }

  // Typically we would have an @Roles('admin') in here, but authentication is not done yet
  @Patch(':id/primary')
  @ApiOkResponse({
    example: {
      id: '8ef79e60-af0a-42e0-a02c-acf995d004de',
      code: 'weatherbit',
      label: 'Weatherbit',
      order: 0,
      active: true,
    },
  })
  @ApiNotFoundResponse({ example: { message: 'Not Found' } })
  setPrimary(@Param('id') id: string): Promise<WeatherProvider | null> {
    return this.weatherProviderService.updatePrimaryProvider(id);
  }
}
