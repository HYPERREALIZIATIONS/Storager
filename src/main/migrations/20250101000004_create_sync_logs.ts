import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('sync_logs', (table) => {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.integer('account_id').unsigned().notNullable().references('id').inTable('drive_accounts').onDelete('CASCADE');
    table.enum('status', ['running', 'completed', 'failed']).notNullable().defaultTo('running');
    table.string('operation', 50);
    table.string('file_name', 512);
    table.string('error_message');
    table.timestamps(true, true);
    table.index(['user_id', 'status']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('sync_logs');
}
