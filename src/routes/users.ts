import { Router, Request, Response } from 'express';
import { UserRepo, buildChangeset } from '../models/user.js';

const router = Router();

function parseId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  if (!val || !/^\d+$/.test(val)) return null;
  return Number.parseInt(val, 10);
}

// GET /users
router.get('/', (req: Request, res: Response) => {
  res.render('user/index', {
    title: 'Users — TaksoChat',
    users: UserRepo.all(),
  });
});

// GET /users/new
router.get('/new', (req: Request, res: Response) => {
  res.render('user/new', {
    title: 'New User — TaksoChat',
    changeset: buildChangeset({}, null),
  });
});

// POST /users
router.post('/', (req: Request, res: Response) => {
  const body = (req.body?.user ?? req.body ?? {}) as Record<string, string>;
  const result = UserRepo.insert({
    name: body.name,
    username: body.username,
    password: body.password,
  });

  if (result.ok) {
    req.session.flash = { info: 'User created successfully.' };
    res.redirect(`/users/${result.user.id}`);
  } else {
    res.status(422).render('user/new', {
      title: 'New User — TaksoChat',
      changeset: result.changeset,
    });
  }
});

// GET /users/:id/details
router.get('/:id/details', (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const user = id !== null ? UserRepo.get(id) : undefined;
  if (!user) {
    return res.status(404).json({ error: 'User not found.' });
  }
  const details = UserRepo.getDetails(user);
  const authUser = res.locals.authUser as { id: number } | null | undefined;
  return res.json({
    ...details,
    isCurrentUser: Boolean(authUser && authUser.id === user.id),
  });
});

// GET /users/:id
router.get('/:id', (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const user = id !== null ? UserRepo.get(id) : undefined;
  if (!user) {
    req.session.flash = { error: 'User not found.' };
    return res.redirect('/users');
  }
  res.render('user/show', {
    title: `${user.name} (@${user.username}) — TaksoChat`,
    user,
  });
});

// GET /users/:id/edit
router.get('/:id/edit', (req: Request, res: Response) => {
  const id = parseId(req.params.id);
  const user = id !== null ? UserRepo.get(id) : undefined;
  if (!user) {
    req.session.flash = { error: 'User not found.' };
    return res.redirect('/users');
  }
  res.render('user/edit', {
    title: `Edit ${user.name} — TaksoChat`,
    user,
    changeset: buildChangeset(user, null),
  });
});

// POST/PUT/PATCH /users/:id
function handleUpdate(req: Request, res: Response) {
  const id = parseId(req.params.id);
  const user = id !== null ? UserRepo.get(id) : undefined;
  if (!user) {
    req.session.flash = { error: 'User not found.' };
    return res.redirect('/users');
  }

  const body = (req.body?.user ?? req.body ?? {}) as Record<string, string>;
  const result = UserRepo.update(user, {
    name: body.name,
    username: body.username,
    password: body.password,
  });

  if (result.ok) {
    req.session.flash = { info: 'User updated successfully.' };
    res.redirect(`/users/${result.user.id}`);
  } else {
    res.status(422).render('user/edit', {
      title: `Edit ${user.name} — TaksoChat`,
      user,
      changeset: result.changeset,
    });
  }
}

router.post('/:id', handleUpdate);
router.put('/:id', handleUpdate);
router.patch('/:id', handleUpdate);

// POST/DELETE /users/:id/delete
function handleDelete(req: Request, res: Response) {
  const id = parseId(req.params.id);
  if (id !== null && UserRepo.delete(id)) {
    req.session.flash = { info: 'User deleted successfully.' };
  } else {
    req.session.flash = { error: 'User not found.' };
  }
  res.redirect('/users');
}

router.post('/:id/delete', handleDelete);
router.delete('/:id', handleDelete);

export default router;
