export interface User {
  id: number;
  name: string;
  username: string;
  password: string;
  insertedAt: Date;
  updatedAt: Date;
}

export interface UserInput {
  name?: string;
  username?: string;
  password?: string;
}

export interface ChangesetError {
  field: keyof UserInput;
  message: string;
}

export interface UserChangeset {
  data: UserInput;
  action: 'insert' | 'update' | null;
  errors: Partial<Record<keyof UserInput, string>>;
  valid: boolean;
}

const users = new Map<number, User>();
let nextId = 1;

export function buildChangeset(
  data: UserInput = {},
  action: 'insert' | 'update' | null = null
): UserChangeset {
  const normalized: UserInput = {
    name: typeof data.name === 'string' ? data.name.trim() : '',
    username: typeof data.username === 'string' ? data.username.trim() : '',
    password: typeof data.password === 'string' ? data.password.trim() : '',
  };

  const errors: Partial<Record<keyof UserInput, string>> = {};
  if (action !== null) {
    if (!normalized.name) errors.name = "can't be blank";
    if (!normalized.username) errors.username = "can't be blank";
    if (!normalized.password) errors.password = "can't be blank";
  }

  return {
    data: normalized,
    action,
    errors,
    valid: Object.keys(errors).length === 0,
  };
}

export const UserRepo = {
  all(): User[] {
    return Array.from(users.values());
  },

  get(id: number): User | undefined {
    return users.get(id);
  },

  insert(input: UserInput): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'insert');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }
    const now = new Date();
    const user: User = {
      id: nextId++,
      name: changeset.data.name || '',
      username: changeset.data.username || '',
      password: changeset.data.password || '',
      insertedAt: now,
      updatedAt: now,
    };
    users.set(user.id, user);
    return { ok: true, user };
  },

  update(
    existing: User,
    input: UserInput
  ): { ok: true; user: User } | { ok: false; changeset: UserChangeset } {
    const changeset = buildChangeset(input, 'update');
    if (!changeset.valid) {
      return { ok: false, changeset };
    }
    const updated: User = {
      ...existing,
      name: changeset.data.name || '',
      username: changeset.data.username || '',
      password: changeset.data.password || '',
      updatedAt: new Date(),
    };
    users.set(updated.id, updated);
    return { ok: true, user: updated };
  },

  delete(id: number): boolean {
    return users.delete(id);
  },
};
