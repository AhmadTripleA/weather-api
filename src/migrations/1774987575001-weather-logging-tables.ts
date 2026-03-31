import { MigrationInterface, QueryRunner } from "typeorm";

export class WeatherLoggingTables1774987575001 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_provider_call_logs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                provider_id VARCHAR(255) NOT NULL,
                success BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_request_logs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_agent VARCHAR(255) NOT NULL,
                location_query VARCHAR(255),
                latitude DOUBLE PRECISION,
                longitude DOUBLE PRECISION,
                provider_id VARCHAR(255) NOT NULL,
                http_code SMALLINT NOT NULL,
                success BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS weather_request_logs;`);
        await queryRunner.query(`DROP TABLE IF EXISTS weather_provider_call_logs;`);
    }

}
