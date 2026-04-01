import { MigrationInterface, QueryRunner } from "typeorm";

export class WeatherLoggingTables1774987575001 implements MigrationInterface {  

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_provider (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                label VARCHAR(255) NOT NULL,
                code VARCHAR(100) NOT NULL UNIQUE,
                "order" SMALLINT NOT NULL DEFAULT 1,
                active BOOLEAN NOT NULL DEFAULT true
            );
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_provider_call_logs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                provider_id UUID NOT NULL,
                success BOOLEAN NOT NULL DEFAULT false,
                error_message TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_provider_call_logs_provider FOREIGN KEY (provider_id) REFERENCES weather_provider(id) ON DELETE CASCADE
            );
        `);

        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_request_logs (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_agent VARCHAR(255) NOT NULL,
                location_query VARCHAR(255),
                latitude DOUBLE PRECISION,
                longitude DOUBLE PRECISION,
                provider_id UUID,
                http_code SMALLINT NOT NULL,
                success BOOLEAN NOT NULL DEFAULT false,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                CONSTRAINT fk_request_logs_provider FOREIGN KEY (provider_id) REFERENCES weather_provider(id) ON DELETE SET NULL
            );
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS weather_request_logs;`);  
        await queryRunner.query(`DROP TABLE IF EXISTS weather_provider_call_logs;`);
        await queryRunner.query(`DROP TABLE IF EXISTS weather_provider;`);      
    }

}
