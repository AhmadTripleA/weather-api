export class KeyFormatsUtils {
  static weatherDataLocation(location: string): string {
    return `weather_data_location:${location.toLowerCase()}`;
  }
}
