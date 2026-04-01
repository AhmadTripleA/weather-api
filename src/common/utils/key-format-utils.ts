export class KeyFormatsUtils {
  static weatherDataLocation(location: string, provider: string): string {
    return `weather_data_location:${location.toLowerCase()}:${provider.toLowerCase()}`;
  }

  static weatherProviderCooldown(providerCode: string): string {
    return `weather_provider_cooldown:${providerCode.toLowerCase()}`;
  }

  static weatherProviderDbId(providerCode: string): string {
    return `weather_provider_db_id:${providerCode.toLowerCase()}`;
  }

  static weatherProviderReorderChannel(): string {
    return 'weather.providers.reordered';
  }

  static activeWeatherProvidersCodesKey(): string {
    return 'active_weather_providers_codes';
  }
}
