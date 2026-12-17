import crypto from 'node:crypto';
import { db } from '../db/database.js';

export interface User {
  id: number;
  name: string;
  username: string;
  insertedAt: string;
  updatedAt: string;
}

export interface UserInput {
  name?: string;
  username?: string;
  password?: string;
}

export interface UserChangeset {
  data: UserInput;
  action: 'insert' | 'update' | null;
  errors: Partial<Record<keyof UserInput, string>>;
  valid: boolean;
}

interface UserRow {
  id: number;
  name: string;
  username: string;
  password_hash: string;
  inserted_at: string;
  updated_at: string;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function mapRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    insertedAt: row.inserted_at,
    updatedAt: row.updated_at,
  };
}

const selectAllStmt = db.prepare<[], UserRow>(
  'SELECT id, name, username, password_hash, inserted_at, updated_at FROM users ORDER BY id ASC'
);

const selectByIdStmt = db.prepare<[number], UserRow>(
  'SELECT id, name, username, password_hash, inserted_at, updated_at FROM users WHERE id = ?'
);

const insertStmt = db.prepare<[string, string, string]>(
  'INSERT INTO users (name, username, password_hash) VALUES (?, ?, ?)'
);

const updateWithPasswordStmt = db.prepare<[string, string, string, number]>(
  "UPDATE users SET name = ?, username = ?, password_hash = ?, updated_at = datetime('now') WHERE id = ?"
);

const updateWithoutPasswordStmt = db.prepare<[string, string, number]>(
  "UPDATE users SET name = ?, username = ?, updated_at = datetime('now') WHERE id = ?"
);

const deleteStmt = db.prepare<[number]>('DELETE FROM users WHERE id = ?');

export function buildChangeset(
  data: UserInput = {},
  action: 'insert' | 'update' | null = null
): UserChangeset {
  const normalized: UserInput = {
    name: typeof data.name === 'string' ? data.name.trim().slice(0, 120) : '',
    username: typeof data.username === 'string' ? data.username.trim().slice(0, 120) : '',
    password: typeof data.password === 'string' ? data.password.trim().slice(0, 200) : '',
  };

  const errors: Partial<Record<keyof UserInput, string>> = {};
  if (action !== null) {
    if (!normalized.name) errors.name = "can't be blank";
    if (!normalized.username) errors.username = "can't be blank";
    if (action === 'insert' && !normalized.password) {
      errors.password = "can't be blank";
    }
  }

  return {
    data: {
      name: normalized.name,
      username: normalized.username,
      password: '',
    },
    action,
    errors,
    valid: Object.keys(errors).length === 0,
  };
}

export const UserRepo = {
  all(): User[] {
    return selectAllStmt.all().map(mapRow);
  },

  get(id: number): User | undefined {
    const row = selectByIdStmt.get(id);
    return row ? mapRow(row) : undefined;
  },

  insert(input: UserInput): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'insert');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }

    const name = (input.name ?? '').trim().slice(0, 120);
    const username = (input.username ?? '').trim().slice(0, 120);
    const passwordHash = hashPassword((input.password ?? '').trim().slice(0, 200));

    const info = insertStmt.run(name, username, passwordHash);
    const created = this.get(Number(info.lastInsertRowid));
    if (!created) {
      throw new Error('Failed to load newly created user');
    }
    return { ok: true, user: created };
  },

  update(
    existing: User,
    input: UserInput
  ): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'update');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }

    const name = (input.name ?? '').trim().slice(0, 120);
    const username = (input.username ?? '').trim().slice(0, 120);
    const rawPassword = (input.password ?? '').trim().slice(0, 200);

    if (rawPassword) {
      updateWithPasswordStmt.run(name, username, hashPassword(rawPassword), existing.id);
    } else {
      updateWithoutPasswordStmt.run(name, username, existing.id);
    }

    const updated = this.get(existing.id);
    if (!updated) {
      throw new Error('Failed to load updated user');
    }
    return { ok: true, user: updated };
  },

  delete(id: number): boolean {
    const info = deleteStmt.run(id);
    return info.changes > 0;
  },
};
