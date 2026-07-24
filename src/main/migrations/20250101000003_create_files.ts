import { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('files', (table) => {
    table.increments('id').primary();
    table.integer('user_id').unsigned().notNullable().references('id').inTable('users').onDelete('CASCADE');
    table.integer('account_id').unsigned().notNullable().references('id').inTable('drive_accounts').onDelete('CASCADE');
    table.string('drive_file_id', 255).notNullable();
    table.string('name', 512).notNullable();
    table.string('mime_type', 255);
    table.string('size', 50);
    table.string('parent_drive_id', 255);
    table.string('modified_time');
    table.integer('virtual_folder_id').unsigned().nullable().references('id').inTable('virtual_folders').onDelete('SET NULL');
    table.boolean('trashed').defaultTo(false);
    table.unique(['account_id', 'drive_file_id']);
    table.index(['user_id', 'account_id']);
    table.timestamps(true, true);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTableIfExists('files');
}
