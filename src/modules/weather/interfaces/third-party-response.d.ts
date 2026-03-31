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
