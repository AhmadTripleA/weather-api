import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { CreateWeatherProviderDto } from './dto/create-weather-provider.dto';
import { WeatherProvider } from './weather-provider.entity';

@Injectable()
export class WeatherProviderService {
  constructor(
    @InjectRepository(WeatherProvider)
    private readonly providerRepository: Repository<WeatherProvider>,
  ) {}

  async create(dto: CreateWeatherProviderDto): Promise<WeatherProvider> {
    const provider = this.providerRepository.create(dto);
    const saved = await this.providerRepository.save(provider);

    await this.updatePrimaryProvider(saved.id, saved);

    return saved;
  }

  async updatePrimaryProvider(
    id: string,
    _provider: WeatherProvider | null = null,
  ): Promise<WeatherProvider | null> {
    const provider = _provider
      ? _provider
      : await this.providerRepository.findOne({ where: { id } });

    if (!provider) {
      throw new NotFoundException(`Weather provider ${id} not found`);
    }

    await Promise.all([
      this.providerRepository.update(id, { active: true }),
      this.providerRepository.update({ id: Not(id) }, { active: false }),
    ]);

    provider.is_primary = true; // runtime instance double check only
    return provider;
  }
}
