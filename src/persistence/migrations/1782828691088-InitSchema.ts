import { MigrationInterface, QueryRunner } from "typeorm";

export class InitSchema1782828691088 implements MigrationInterface {
    name = 'InitSchema1782828691088'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "brand_id" character varying NOT NULL, "email" character varying NOT NULL, "password_hash" character varying NOT NULL, "role" character varying NOT NULL DEFAULT 'user', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_users_brand_email" ON "users" ("brand_id", "email") `);
        await queryRunner.query(`CREATE TABLE "sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "user_id" uuid NOT NULL, "brand_id" character varying NOT NULL, "jti" character varying NOT NULL, "issued_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "revoked_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_3238ef96f18b355b671619111bc" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_085d540d9f418cfbdc7bd55bb1" ON "sessions" ("user_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_baa64067dbe413a0e7f58ead56" ON "sessions" ("brand_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_bd37bc320d2dc4a4cbbcd2993a" ON "sessions" ("jti") `);
        await queryRunner.query(`CREATE TYPE "public"."raw_events_type_enum" AS ENUM('psp', 'gsp')`);
        await queryRunner.query(`CREATE TYPE "public"."raw_events_status_enum" AS ENUM('received', 'processing', 'processed', 'failed')`);
        await queryRunner.query(`CREATE TABLE "raw_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "brand_id" character varying NOT NULL, "type" "public"."raw_events_type_enum" NOT NULL, "provider" character varying NOT NULL, "provider_event_id" character varying, "payload" jsonb NOT NULL, "headers" jsonb NOT NULL, "payload_hash" character varying(64) NOT NULL, "status" "public"."raw_events_status_enum" NOT NULL DEFAULT 'received', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_5da37c4a4297afca88e18072385" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_fc4725cb582049a1fcc28d157d" ON "raw_events" ("brand_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4a67b7b7af559f33c81236e5d9" ON "raw_events" ("type") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_raw_events_brand_type_provider_provider_event_id" ON "raw_events" ("brand_id", "type", "provider", "provider_event_id") `);
        await queryRunner.query(`CREATE TABLE "idempotency_keys" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "key" character varying NOT NULL, "brand_id" character varying NOT NULL, "resource_type" character varying NOT NULL, "resource_id" uuid NOT NULL, "payload_hash" character varying(64) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_8ad20779ad0411107a56e53d0f6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_c5a0e95cc6a1fbe080b497fc50" ON "idempotency_keys" ("brand_id") `);
        await queryRunner.query(`CREATE INDEX "IDX_4e02379d797bca3496a100e341" ON "idempotency_keys" ("resource_id") `);
        await queryRunner.query(`CREATE UNIQUE INDEX "UQ_idempotency_keys_brand_key" ON "idempotency_keys" ("brand_id", "key") `);
        await queryRunner.query(`ALTER TABLE "sessions" ADD CONSTRAINT "FK_085d540d9f418cfbdc7bd55bb19" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "sessions" DROP CONSTRAINT "FK_085d540d9f418cfbdc7bd55bb19"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_idempotency_keys_brand_key"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4e02379d797bca3496a100e341"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_c5a0e95cc6a1fbe080b497fc50"`);
        await queryRunner.query(`DROP TABLE "idempotency_keys"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_raw_events_brand_type_provider_provider_event_id"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_4a67b7b7af559f33c81236e5d9"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_fc4725cb582049a1fcc28d157d"`);
        await queryRunner.query(`DROP TABLE "raw_events"`);
        await queryRunner.query(`DROP TYPE "public"."raw_events_status_enum"`);
        await queryRunner.query(`DROP TYPE "public"."raw_events_type_enum"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_bd37bc320d2dc4a4cbbcd2993a"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_baa64067dbe413a0e7f58ead56"`);
        await queryRunner.query(`DROP INDEX "public"."IDX_085d540d9f418cfbdc7bd55bb1"`);
        await queryRunner.query(`DROP TABLE "sessions"`);
        await queryRunner.query(`DROP INDEX "public"."UQ_users_brand_email"`);
        await queryRunner.query(`DROP TABLE "users"`);
    }

}
