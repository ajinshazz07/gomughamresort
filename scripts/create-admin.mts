/**
 * Creates a staff account (the only way to get admin-panel access; there is no public admin signup).
 *
 *   npm run create-admin -- --email owner@example.com --password '...' --name "Owner" [--role admin|manager|editor|front_desk]
 *
 * Refuses to touch a non-local Supabase project unless --allow-remote is passed.
 */
import { parseArgs } from "node:util";
import { createClient } from "@supabase/supabase-js";

const ROLES = ["admin", "manager", "editor", "front_desk"] as const;
type StaffRole = (typeof ROLES)[number];

function fail(message: string): never {
  console.error(`create-admin: ${message}`);
  process.exit(1);
}

const { values } = parseArgs({
  options: {
    email: { type: "string" },
    password: { type: "string" },
    name: { type: "string" },
    role: { type: "string", default: "admin" },
    "allow-remote": { type: "boolean", default: false },
  },
});

const email = values.email?.trim().toLowerCase();
const password = values.password;
const name = values.name?.trim();
const role = values.role as StaffRole;

if (!email || !/^\S+@\S+\.\S+$/.test(email)) fail("--email is required and must be a valid address");
if (!password || password.length < 12 || password.length > 72) fail("--password is required (12–72 characters)");
if (!name) fail("--name is required");
if (!ROLES.includes(role)) fail(`--role must be one of: ${ROLES.join(", ")}`);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
if (!url || !serviceKey) fail("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SECRET_KEY) must be set (see .env.example)");

const host = new URL(url).hostname;
if (!["localhost", "127.0.0.1"].includes(host) && !values["allow-remote"]) {
  fail(`refusing to create staff on ${host} without --allow-remote`);
}

const supabase = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

const { data, error } = await supabase.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: name },
});
if (error || !data.user) fail(error?.message ?? "could not create the user");

const userId = data.user.id;
const { error: roleError } = await supabase.from("profiles").update({ role }).eq("id", userId);
if (roleError) {
  await supabase.auth.admin.deleteUser(userId);
  fail(`could not set role (user removed again): ${roleError.message}`);
}

const { error: auditError } = await supabase.from("admin_audit_logs").insert({
  actor_id: null,
  action: "staff.created",
  entity_type: "profile",
  entity_id: userId,
  metadata: { role, via: "scripts/create-admin.mts" },
});
if (auditError) console.warn(`create-admin: user created, but the audit log failed: ${auditError.message}`);

console.log(`Created ${role} ${email} (${userId}). Log in at /admin/login.`);
