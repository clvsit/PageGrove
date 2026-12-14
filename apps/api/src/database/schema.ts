import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from 'drizzle-orm/pg-core';
import type { EditorDocument } from '@pagegrove/contracts';

const timestamps = () => ({
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const membershipRole = pgEnum('membership_role', ['owner', 'admin', 'member']);
export const siteRole = pgEnum('site_role', ['admin', 'user']);

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  displayName: text('display_name').notNull(),
  siteRole: siteRole('site_role').default('user').notNull(),
  ...timestamps(),
});

export const passwordCredentials = pgTable('password_credentials', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  passwordHash: text('password_hash').notNull(),
  ...timestamps(),
});

export const sessions = pgTable(
  'sessions',
  {
    tokenHash: text('token_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    csrfToken: text('csrf_token').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('sessions_user_idx').on(table.userId),
    index('sessions_expiry_idx').on(table.expiresAt),
  ],
);

export const authRateLimits = pgTable(
  'auth_rate_limits',
  {
    keyHash: text('key_hash').primaryKey(),
    attempts: integer('attempts').notNull(),
    windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull(),
  },
  (table) => [index('auth_rate_limits_window_idx').on(table.windowStartedAt)],
);

export const workspaces = pgTable('workspaces', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  ...timestamps(),
});

export const memberships = pgTable(
  'memberships',
  {
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    role: membershipRole('role').default('member').notNull(),
    ...timestamps(),
  },
  (table) => [
    primaryKey({ columns: [table.workspaceId, table.userId] }),
    index('memberships_user_idx').on(table.userId),
  ],
);

export const pages = pgTable(
  'pages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .notNull()
      .references(() => workspaces.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id'),
    title: text('title').default('无标题').notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps(),
  },
  (table) => [
    unique('pages_id_workspace_unique').on(table.id, table.workspaceId),
    foreignKey({
      name: 'pages_parent_workspace_fk',
      columns: [table.parentId, table.workspaceId],
      foreignColumns: [table.id, table.workspaceId],
    }),
    check(
      'pages_not_own_parent',
      sql`${table.parentId} is null or ${table.parentId} <> ${table.id}`,
    ),
    index('pages_tree_idx').on(table.workspaceId, table.parentId, table.sortOrder, table.id),
    index('pages_trash_idx').on(table.workspaceId, table.deletedAt),
  ],
);

export const pageDocuments = pgTable(
  'page_documents',
  {
    pageId: uuid('page_id')
      .primaryKey()
      .references(() => pages.id, { onDelete: 'cascade' }),
    content: jsonb('content')
      .$type<EditorDocument>()
      .default({ type: 'doc', content: [{ type: 'paragraph' }] })
      .notNull(),
    revision: integer('revision').default(0).notNull(),
    schemaVersion: integer('schema_version').default(1).notNull(),
    ...timestamps(),
  },
  (table) => [
    check('page_documents_revision_valid', sql`${table.revision} >= 0`),
    check('page_documents_schema_version_valid', sql`${table.schemaVersion} >= 1`),
    check('page_documents_content_object', sql`jsonb_typeof(${table.content}) = 'object'`),
  ],
);
