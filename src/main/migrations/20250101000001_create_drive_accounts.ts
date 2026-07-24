import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('drive_accounts', (table) => {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.string('email', 255).notNullable();
    table.string('drive_user_id', 255);
    table.string('refresh_token_encrypted', 1024);
    table.string('access_token', 1024);
    table.string('token_expires_at');
    table.string('redirect_uri', 512);
    table.boolean('active').defaultTo(true);
    table.timestamps(true, true);
    table.unique(['user_id', 'email']);
    table.index('user_id');
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('drive_accounts');
}
