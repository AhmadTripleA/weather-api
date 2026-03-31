import { MigrationInterface, QueryRunner } from "typeorm";

export class WeatherProviders1774987712450 implements MigrationInterface {

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
            CREATE TABLE IF NOT EXISTS weather_provider (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                label VARCHAR(255) NOT NULL,
                "order" SMALLINT NOT NULL,
                active BOOLEAN NOT NULL DEFAULT true,
                is_primary BOOLEAN NOT NULL DEFAULT false
            );
        `);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP TABLE IF EXISTS weather_provider;`);
    }

}
