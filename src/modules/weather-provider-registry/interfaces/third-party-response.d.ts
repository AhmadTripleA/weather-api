export interface LocationIQAddress {
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
  country?: string;
  country_code?: string;
}

export interface LocationIQResult {
  place_id?: string;
  licence?: string;
  osm_type?: string;
  osm_id?: string;
  lat?: string;
  lon?: string;
  class?: string;
  type?: string;
  importance?: number;
  display_name?: string;
  address?: LocationIQAddress;
  boundingbox?: [string, string, string, string];
}

export interface OpenWeatherResponse {
  coord?: {
    lon?: number;
    lat?: number;
  };
  weather?: Array<{
    main?: string;
    description?: string;
  }>;
  main?: {
    temp?: number;
    humidity?: number;
    feels_like?: number;
  };
  wind?: {
    speed?: number;
  };
  sys?: {
    country?: string;
  };
  name?: string;
}

export interface WeatherBitResponse {
  data?: WeatherBitEntry[];
}

interface WeatherBitEntry {
  weather?: {
    description?: string;
    code?: number;
  };
  temp?: number;
  rh?: number;
  app_temp?: number;
  wind_spd?: number;
  lat?: number;
  lon?: number;
  city_name?: string;
  country_code?: string;
}
