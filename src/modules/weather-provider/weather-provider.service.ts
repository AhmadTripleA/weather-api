import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateWeatherProviderDto } from './dto/create-weather-provider.dto';
import { WeatherProvider } from './weather-provider.entity';
import { WeatherProviderRegistryService } from '../weather-provider-registry/weather-provider-registry.service';
import { RedisService } from '../redis/redis.service';
import { ReorderWeatherProvidersDto } from './dto/reorder-weather-providers.dto';
import { KeyFormatsUtils } from 'src/common/utils/key-format-utils';

@Injectable()
export class WeatherProviderService {
  private readonly logger = new Logger(WeatherProviderService.name);

  constructor(
    @InjectRepository(WeatherProvider)
    private readonly providerRepository: Repository<WeatherProvider>,
    private readonly providerRegistry: WeatherProviderRegistryService,
    private readonly redisService: RedisService,
  ) {}

  async findAll(): Promise<WeatherProvider[]> {
    await this.syncRegisteredProviders();

    return this.providerRepository.find({
      order: {
        order: 'ASC',
        label: 'ASC',
      },
    });
  }

  async create(dto: CreateWeatherProviderDto): Promise<WeatherProvider> {
    await this.syncRegisteredProviders();

    const registeredProvider = this.providerRegistry.getProviderByCode(dto.code);
    if (!registeredProvider) {
      throw new BadRequestException(
        dto.code + ' is not registered.'
      );
    }

    const existingProvider = await this.providerRepository.findOne({
      where: { code: dto.code },
    });

    const provider = this.providerRepository.create({
      ...(existingProvider ?? {}),
      code: dto.code,
      label: dto.label ?? registeredProvider.getProviderLabel(),
      order:
        dto.order ??
        existingProvider?.order ??
        this.providerRegistry.getDefaultOrder().indexOf(dto.code),
      active: dto.active ?? existingProvider?.active ?? true,
    });

    const saved = await this.providerRepository.save(provider);
    await this.normalizeProviderOrder();

    if (dto.order === 0) {
      const updatedPrimary = await this.updatePrimaryProvider(saved.code, saved);
      return updatedPrimary ?? saved;
    }

    await this.publishProviderReorder();
    return saved;
  }

  async updatePrimaryProvider(
    code: string,
    _provider: WeatherProvider | null = null,
  ): Promise<WeatherProvider | null> {
    const provider =
      _provider ??
      (await this.providerRepository.findOne({
        where: [{ id: code as any }, { code: code }],
      }));

    if (!provider) {
      throw new NotFoundException('Weather provider ' + code + ' not found');
    }

    if (provider.order === 0) {
      // Already current primary; nothing to change except ensure unique ordering.
      return provider;
    }

    const allProviders = await this.providerRepository.find({
      order: {
        order: 'ASC',
        label: 'ASC',
      },
    });

    const changedProviders: WeatherProvider[] = [];

    allProviders.forEach((existingProvider) => {
      if (existingProvider.code === provider.code) {
        existingProvider.order = 0;
        changedProviders.push(existingProvider);
      } else if (existingProvider.order === 0) {
        existingProvider.order = 1;
        changedProviders.push(existingProvider);
      }
    });

    if (changedProviders.length) {
      await this.providerRepository.save(changedProviders);
    }

    await this.publishProviderReorder();

    return this.providerRepository.findOne({
      where: [{ id: code as any }, { code: code }],
    });
  }

  async reorderProviders(
    dto: ReorderWeatherProvidersDto,
  ): Promise<WeatherProvider[]> {
    await this.syncRegisteredProviders();

    const requestedCodes = dto.providerCodes.map((providerCode) =>
      providerCode.trim().toLowerCase(),
    );

    if (!requestedCodes.length) {
      throw new BadRequestException('At least one provider code is required.');
    }

    const registeredCodes = new Set(this.providerRegistry.getDefaultOrder());
    const unknownCodes = requestedCodes.filter(
      (providerCode) => !registeredCodes.has(providerCode),
    );

    if (unknownCodes.length) {
      throw new BadRequestException(
        'Unknown codes: ' + unknownCodes.join(', ')
      );
    }

    const allProviders = await this.findAll();
    const remainingCodes = allProviders
      .map((provider) => provider.code)
      .filter((providerCode) => !requestedCodes.includes(providerCode));
    const finalOrder = [...requestedCodes, ...remainingCodes];

    const providersByCode = new Map(
      allProviders.map((provider) => [provider.code, provider]),
    );

    const reorderedProviders = finalOrder
      .map((providerCode, index) => {
        const provider = providersByCode.get(providerCode);
        if (!provider) {
          return null;
        }

        provider.order = index;
        provider.active = true;
        return provider;
      })
      .filter((provider): provider is WeatherProvider => !!provider);

    await this.providerRepository.save(reorderedProviders);
    await this.publishProviderReorder();

    return reorderedProviders;
  }

  private async syncRegisteredProviders(): Promise<void> {
    const existingProviders = await this.providerRepository.find();
    const existingProvidersByCode = new Map(
      existingProviders.map((provider) => [provider.code, provider]),
    );

    const providersToSave: WeatherProvider[] = [];
    this.providerRegistry.getRegisteredProviders().forEach((provider, index) => {
      const existingProvider = existingProvidersByCode.get(
        provider.getProviderCode(),
      );

      if (!existingProvider) {
        providersToSave.push(
          this.providerRepository.create({
            code: provider.getProviderCode(),
            label: provider.getProviderLabel(),
            order: index,
            active: true,
          }),
        );
        return;
      }

      let didChange = false;
      if (existingProvider.label !== provider.getProviderLabel()) {
        existingProvider.label = provider.getProviderLabel();
        didChange = true;
      }

      if (existingProvider.order === undefined || existingProvider.order === null) {
        existingProvider.order = index;
        didChange = true;
      }

      if (didChange) {
        providersToSave.push(existingProvider);
      }
    });

    if (providersToSave.length) {
      await this.providerRepository.save(providersToSave);
    }

    await this.normalizeProviderOrder();
  }

  private async normalizeProviderOrder(): Promise<void> {
    const orderedProviders = await this.providerRepository.find({
      order: {
        order: 'ASC',
        label: 'ASC',
      },
    });

    if (!orderedProviders.length) {
      return;
    }

    let needsSave = false;

    orderedProviders.forEach((provider, index) => {
      const normalizedOrder = index;

      if (provider.order !== normalizedOrder) {
        provider.order = normalizedOrder;
        needsSave = true;
      }
    });

    if (needsSave) {
      await this.providerRepository.save(orderedProviders);
    }
  }

  private async publishProviderReorder(): Promise<void> {
    await this.redisService.publish(
      KeyFormatsUtils.weatherProviderReorderChannel(),
      JSON.stringify({
        updatedAt: new Date().toISOString(),
      }),
    );
  }
}
