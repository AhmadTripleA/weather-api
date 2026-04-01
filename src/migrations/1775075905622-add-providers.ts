import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddProviders1775075905622 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "weather_provider" ("code", "label", "order", "active")
      VALUES
        ('open_weather', 'OpenWeather', 0, true),
        ('weatherbit', 'Weatherbit', 1, true),
        ('mock', 'Mock Weather Provider', 2, true);
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "weather_provider" WHERE "code" IN ('open_weather', 'weatherbit', 'mock');
    `);
  }
}