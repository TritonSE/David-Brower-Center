import { randomUUID } from "node:crypto";

import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import app from "../src/app";
import { prisma } from "../src/lib/prisma";

import type { Response as TestResponse } from "supertest";

// Refuse to run against anything but a local database: these tests truncate tables.
const dbUrl = process.env.DIRECT_URL ?? "";
if (!/@(?:localhost|127\.0\.0\.1)[:/]/.test(dbUrl)) {
  throw new Error(`Refusing to run tests against non-local database: ${dbUrl}`);
}

// Unlike organizations.test.ts, the real auth middleware runs here so the role checks are
// exercised. Only Supabase is faked: a bearer token is accepted as the Supabase user id.
const getUser = vi.hoisted(() =>
  vi.fn(async (token: string) => ({ data: { user: { id: token } }, error: null })),
);

const authAdmin = vi.hoisted(() => ({
  createUser: vi.fn(async (_input: { email: string }) => ({
    data: { user: { id: crypto.randomUUID() } },
    error: null,
  })),
  inviteUserByEmail: vi.fn(async (email: string, _options?: unknown) => ({
    data: { user: { id: crypto.randomUUID(), email } },
    error: null,
  })),
  deleteUser: vi.fn(async (_id: string) => ({ data: {}, error: null })),
  updateUserById: vi.fn(async (_id: string, _input: unknown) => ({ data: {}, error: null })),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({ auth: { getUser } }),
}));

vi.mock("../src/lib/supabaseClients", () => ({
  supabaseAdmin: { auth: { admin: authAdmin } },
  supabaseAuth: { auth: { getUser } },
}));

type UserJson = { id: string; email: string; role: string };

const userOf = (res: TestResponse) => (res.body as { user: UserJson }).user;
const errorOf = (res: TestResponse) => (res.body as { error: string }).error;
const as = (userId: string) => ({ Authorization: `Bearer ${userId}` });

async function createUserRow(role: string, email = `${randomUUID()}@example.org`) {
  return prisma.user.create({ data: { supabase_user_id: randomUUID(), email, role } });
}

let owner: Awaited<ReturnType<typeof createUserRow>>;
let admin: Awaited<ReturnType<typeof createUserRow>>;

beforeAll(async () => {
  await prisma.$connect();
});

beforeEach(async () => {
  vi.clearAllMocks();
  await prisma.$executeRawUnsafe('TRUNCATE "users", "account_creation_requests", "tags" CASCADE');
  owner = await createUserRow("owner");
  admin = await createUserRow("admin");
});

afterAll(async () => {
  await prisma.$disconnect();
});

describe("who can manage users", () => {
  it("lets admins list users but not add, edit, or remove them", async () => {
    expect((await request(app).get("/api/users").set(as(admin.supabase_user_id))).status).toBe(200);

    const create = await request(app)
      .post("/api/users")
      .set(as(admin.supabase_user_id))
      .send({ email: "new@example.org" });
    expect(create.status).toBe(403);
    expect(errorOf(create)).toBe("Owner access required");

    const edit = await request(app)
      .patch(`/api/users/${owner.supabase_user_id}`)
      .set(as(admin.supabase_user_id))
      .send({ role: "admin" });
    expect(edit.status).toBe(403);

    const remove = await request(app)
      .delete(`/api/users/${owner.supabase_user_id}`)
      .set(as(admin.supabase_user_id));
    expect(remove.status).toBe(403);

    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(authAdmin.deleteUser).not.toHaveBeenCalled();
    expect((await prisma.user.findUniqueOrThrow({ where: { email: owner.email } })).role).toBe(
      "owner",
    );
  });

  it("rejects accounts that were never provisioned", async () => {
    const res = await request(app).get("/api/users").set(as(randomUUID()));
    expect(res.status).toBe(403);
  });

  it("lets owners add users, defaulting to admin", async () => {
    const res = await request(app)
      .post("/api/users")
      .set(as(owner.supabase_user_id))
      .send({ email: "new@example.org", password: "secret123" });
    expect(res.status).toBe(201);
    expect(userOf(res).role).toBe("admin");
  });

  it("sends people added without a password an invite to set one", async () => {
    const res = await request(app)
      .post("/api/users")
      .set(as(owner.supabase_user_id))
      .send({ email: "invitee@example.org" });
    expect(res.status).toBe(201);
    expect(authAdmin.createUser).not.toHaveBeenCalled();
    expect(authAdmin.inviteUserByEmail).toHaveBeenCalledWith(
      "invitee@example.org",
      expect.objectContaining({ redirectTo: "http://localhost:3000/set-password" }),
    );
  });

  it("lets owners add another owner", async () => {
    const res = await request(app)
      .post("/api/users")
      .set(as(owner.supabase_user_id))
      .send({ email: "second-owner@example.org", password: "secret123", role: "owner" });
    expect(res.status).toBe(201);
    expect(userOf(res).role).toBe("owner");
  });

  it("refuses roles outside the fixed list, such as job titles", async () => {
    for (const role of ["CEO", "Owner", "", 7]) {
      // eslint-disable-next-line no-await-in-loop -- sequential on purpose: shared database
      const res = await request(app)
        .post("/api/users")
        .set(as(owner.supabase_user_id))
        .send({ email: "new@example.org", password: "secret123", role });
      expect(res.status).toBe(400);
      expect(errorOf(res)).toBe("role must be one of: owner, admin.");
    }
    expect(authAdmin.createUser).not.toHaveBeenCalled();

    const edit = await request(app)
      .patch(`/api/users/${admin.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ role: "CEO" });
    expect(edit.status).toBe(400);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: admin.email } })).role).toBe(
      "admin",
    );
  });

  it("lets owners promote and demote other users", async () => {
    const promote = await request(app)
      .patch(`/api/users/${admin.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ role: "owner" });
    expect(promote.status).toBe(200);
    expect(userOf(promote).role).toBe("owner");

    const demote = await request(app)
      .patch(`/api/users/${admin.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ role: "admin" });
    expect(demote.status).toBe(200);
    expect(userOf(demote).role).toBe("admin");
  });

  it("keeps the existing role when an edit leaves it out", async () => {
    const res = await request(app)
      .patch(`/api/users/${admin.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ firstName: "Ada" });
    expect(res.status).toBe(200);
    expect(userOf(res).role).toBe("admin");
  });

  it("stops owners changing their own role, so an owner always remains", async () => {
    const res = await request(app)
      .patch(`/api/users/${owner.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ role: "admin" });
    expect(res.status).toBe(403);
    expect(errorOf(res)).toBe("You cannot change your own role.");
    expect((await prisma.user.findUniqueOrThrow({ where: { email: owner.email } })).role).toBe(
      "owner",
    );

    // Editing their own details without touching the role is still fine.
    const rename = await request(app)
      .patch(`/api/users/${owner.supabase_user_id}`)
      .set(as(owner.supabase_user_id))
      .send({ firstName: "Grace", role: "owner" });
    expect(rename.status).toBe(200);

    const remove = await request(app)
      .delete(`/api/users/${owner.supabase_user_id}`)
      .set(as(owner.supabase_user_id));
    expect(remove.status).toBe(403);
  });

  it("lets owners remove other users", async () => {
    const res = await request(app)
      .delete(`/api/users/${admin.supabase_user_id}`)
      .set(as(owner.supabase_user_id));
    expect(res.status).toBe(204);
    expect(await prisma.user.count()).toBe(1);
  });
});

describe("who can handle account requests", () => {
  async function createRequest() {
    return prisma.accountCreationRequest.create({
      data: { email: "applicant@example.org", name: "Ann Applicant" },
    });
  }

  it("lets admins see requests but not approve or reject them", async () => {
    const pending = await createRequest();

    const list = await request(app)
      .get("/api/account-creation-requests")
      .set(as(admin.supabase_user_id));
    expect(list.status).toBe(200);

    const approve = await request(app)
      .post(`/api/account-creation-requests/${pending.id}/approve`)
      .set(as(admin.supabase_user_id));
    expect(approve.status).toBe(403);

    const reject = await request(app)
      .delete(`/api/account-creation-requests/${pending.id}`)
      .set(as(admin.supabase_user_id));
    expect(reject.status).toBe(403);

    expect(authAdmin.inviteUserByEmail).not.toHaveBeenCalled();
    expect(await prisma.accountCreationRequest.count()).toBe(1);
  });

  it("lets owners approve a request, creating an admin", async () => {
    const pending = await createRequest();

    const res = await request(app)
      .post(`/api/account-creation-requests/${pending.id}/approve`)
      .set(as(owner.supabase_user_id));
    expect(res.status).toBe(201);

    const created = await prisma.user.findUniqueOrThrow({
      where: { email: "applicant@example.org" },
    });
    expect(created.role).toBe("admin");
    // The invite email must land on the page where they choose a password.
    expect(authAdmin.inviteUserByEmail).toHaveBeenCalledWith(
      "applicant@example.org",
      expect.objectContaining({ redirectTo: "http://localhost:3000/set-password" }),
    );
  });
});

describe("content management", () => {
  it("is open to both owners and admins", async () => {
    for (const [user, name] of [
      [owner, "Owner Tag"],
      [admin, "Admin Tag"],
    ] as const) {
      // eslint-disable-next-line no-await-in-loop -- sequential on purpose: shared database
      const res = await request(app)
        .post("/api/tags")
        .set(as(user.supabase_user_id))
        .send({ name, visibility: "public" });
      expect(res.status).toBe(201);
    }
  });
});
