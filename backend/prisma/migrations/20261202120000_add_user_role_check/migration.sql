-- Roles are access levels, not job titles. Only these values are allowed; keep this list in
-- sync with ROLES in src/lib/roles.ts. Anything else stored so far (e.g. a job title typed into
-- the old free-text Role field) becomes a plain admin. Promote owners with `npm run set-owner`.
UPDATE "public"."users"
SET "role" = 'admin'
WHERE "role" IS NULL OR "role" NOT IN ('owner', 'admin');

ALTER TABLE "public"."users"
DROP CONSTRAINT IF EXISTS "users_role_check";

ALTER TABLE "public"."users"
ADD CONSTRAINT "users_role_check" CHECK ("role" IN ('owner', 'admin'));
