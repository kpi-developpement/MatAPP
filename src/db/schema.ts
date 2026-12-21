import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// Local operator accounts (username + scrypt password hash)
export const accounts = pgTable('accounts', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  displayName: text('display_name').notNull().default(''),
  passwordHash: text('password_hash').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Floor agents / employees to whom workstations and IT hardware are assigned
export const agents = pgTable('agents', {
  id: serial('id').primaryKey(),
  matricule: text('matricule').notNull().unique(),
  fullName: text('full_name').notNull(),
  department: text('department').notNull(),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  floorNumber: integer('floor_number').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Workstations (Postes) across floors 1 to 6
export const workstations = pgTable('workstations', {
  id: serial('id').primaryKey(),
  floorNumber: integer('floor_number').notNull(),
  code: text('code').notNull().unique(),
  zone: text('zone').notNull(),
  isOccupied: boolean('is_occupied').notNull().default(false),
  agentId: integer('agent_id').references(() => agents.id, {
    onDelete: 'set null',
  }),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

// Hardware assets: PC, ECRAN, CASQUE across 4 statuses (PRODUCTION, STOCK, PANNE, NOUVEAU)
export const equipment = pgTable('equipment', {
  id: serial('id').primaryKey(),
  assetNumber: text('asset_number').notNull().unique(),
  serialNumber: text('serial_number').notNull().default(''),
  type: text('type').notNull(),
  status: text('status').notNull(),
  brandModel: text('brand_model').notNull(),
  floorNumber: integer('floor_number').notNull(),
  workstationId: integer('workstation_id').references(() => workstations.id, {
    onDelete: 'set null',
  }),
  agentId: integer('agent_id').references(() => agents.id, {
    onDelete: 'set null',
  }),
  notes: text('notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const agentsRelations = relations(agents, ({ many }) => ({
  workstations: many(workstations),
  equipment: many(equipment),
}));

export const workstationsRelations = relations(workstations, ({ one, many }) => ({
  agent: one(agents, {
    fields: [workstations.agentId],
    references: [agents.id],
  }),
  equipment: many(equipment),
}));

export const equipmentRelations = relations(equipment, ({ one }) => ({
  agent: one(agents, {
    fields: [equipment.agentId],
    references: [agents.id],
  }),
  workstation: one(workstations, {
    fields: [equipment.workstationId],
    references: [workstations.id],
  }),
}));
