# Weather API Demo

A NestJS weather service with PostgreSQL, Redis, Swagger, provider fallback, request logging, and IP-based throttling.

The API accepts either a city or a latitude/longitude pair, looks up weather data through a prioritized provider registry, caches successful city lookups, and records request/provider activity in the database.

For full API documentation including examples requests and response, please refer to the **Swagger** documentation section below.

## Architecture

The application is organized as standard NestJS modules:

- `WeatherModule` handles the public weather endpoint and logging.
- `WeatherProviderRegistryModule` loads the concrete provider adapters and keeps their active order in sync with the database.
- `WeatherProviderModule` exposes provider administration endpoints.
- `RedisModule` wraps Redis pub/sub, cache helpers, and provider-reorder notifications.

Weather requests follow this flow:

1. Validate the query so it contains either `city` or both `latitude` and `longitude`.
2. Read the provider order from the database and use the active providers in priority order.
3. Try each provider until one returns valid data or the configured try limit is reached.
4. Cache successful city lookups in Redis for five minutes.
5. Persist a request log and a provider-call log for success and failure paths.

If every provider fails, the API returns `503 Service Unavailable`. If the request payload itself is invalid, it returns `400 Bad Request`. The `/weather` route is also rate limited and returns `429 Too Many Requests` when the limit is exceeded.

## Requirements

- Node.js 20 or newer
- PostgreSQL 15 or newer
- Redis 7 or newer

## Environment Variables

All environment variables should exist in a `.env` file at the root of the project.

### Setting up Environment Variables

Create a new `.env` file copying everything from `.env-example` and set up the values accordingly, the example values define the expected parsed type of the variable like so:

- 'XXXX'  -> String
- '0000'  -> Integer number
- '00.00' -> Floating point number OR integer

## Local Setup

```bash
npm install
```

If you want to run the application locally without Docker, make sure PostgreSQL and Redis are already available and then run:

```bash
npm run migration:run
npm run start
```

The app listens on `http://localhost:3000` by default unless you set `PORT` in `.env`.

## Docker Setup

The repository includes a Dockerfile and a compose stack for PostgreSQL, Redis, migrations, and the API service.

```bash
docker compose up --build
```

The compose file starts:

- `postgres-db` on port `5432`
- `redis-cache` on port `6379`
- `migrate` to apply TypeORM migrations
- `api-service` on port `3000`

## Database Migrations

Run the current migrations with:

```bash
npm run migration:run
```

Revert the last migration with:

```bash
npm run migration:revert
```

Generate a new empty migration file:

```bash
npm run migration:generate
```

This generates a new migration file in `src/migrations` with a default name and a timestamp prefix, rename it while leaving the timestamp prefix as is.

## Available Scripts

```bash
npm run build
npm run start
npm run start:dev
npm run start:prod
npm run lint
npm run test
npm run test:cov
```

## API Endpoints

These are the major API endpoints provided by the system

### `GET /weather`

Query parameters:

- `city` for a city lookup
- `latitude` and `longitude` for coordinate lookup

Use either `city` or the full coordinate pair, not both.

Example request:

```bash
curl "http://localhost:3000/weather?city=amman"
```

Example response:

```json
{
  "provider": "OpenWeather",
  "data": {
    "weather": {
      "condition": "Clear",
      "description": "clear sky",
      "temperature": 20,
      "humidity": 40,
      "feelsLike": 19.4,
      "windSpeed": 2.1
    },
    "location": {
      "latitude": 31.95,
      "longitude": 35.93,
      "city": "Amman",
      "country": "JO"
    }
  },
  "timestamp": 1710000000000
}
```

### `GET /ping`

Example:

```bash
curl "http://localhost:3000/ping"
```

Response:

```text
pong
```

### `GET /weather-provider/health`

Example:

```bash
curl "http://localhost:3000/weather-provider/health?provider_code=weatherbit"
```

### Provider Management

These endpoints are available through Swagger and are intended for administrative use:

- `GET /weather-provider`
- `POST /weather-provider`
- `PATCH /weather-provider/:id/primary`

The supported provider codes currently include `open_weather`, `weatherbit`, and `mock`.

## Logging

Two database tables capture runtime activity:

- `weather_request_logs` stores the incoming request, selected provider, HTTP status, success flag, and timestamps.
- `weather_provider_call_logs` stores each provider attempt, success flag, and failure reason.

The request logger also stores the caller's `user-agent` header when available.

## Provider Fallback and Cache Behavior

- Providers are tried in their configured order.
- The weather service skips providers that do not support location-query lookups when the request uses `city`.
- The city cache uses Redis keys derived from the city and provider code, with a five-minute TTL.
- Provider-order updates are broadcast through Redis pub/sub so the in-memory registry refreshes without restarting the app.

## Rate Limiting

- Global throttling is configured in the application module.
- `/weather` has an additional strict per-route limit of 25 requests per minute per IP.
- Exceeding the limit returns `429 Too Many Requests`.

## Swagger

Swagger UI is available at:

```text
/docs
```

It documents the weather endpoint, DTOs, provider endpoints, and the main response shapes.

## Testing

```bash
npm run test
npm run test:e2e
npm run test:cov
```

The current test suite covers weather fallback behavior, validation edge cases, and API-level integration paths.

## Notes

- The default local port is `3000`.
- The Docker stack exposes the API on `3000`.
- OpenWeather and Weatherbit API keys are required if you want live third-party lookups instead of fallback-only behavior.
