import { stripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseUserEvents, userEventsQuery, type Device, type IosInstall, type Profile } from "./journey";
import { likePattern } from "./labels";
import { hogql } from "./posthog";

/** Everything here reads, nothing writes. */

export type FoundClient = { id: string; email: string | null; planId: string | null; status: string | null };

function rows<T>({ data, error }: { data: T | null; error: { message: string } | null }): T {
  if (error) throw new Error(error.message);
  return data as T;
}

const FOUND = "id, email, plan_id, subscription_status";
const found = (r: { id: string; email: string | null; plan_id: string | null; subscription_status: string | null }): FoundClient => ({
  id: r.id,
  email: r.email,
  planId: r.plan_id,
  status: r.subscription_status,
});

export async function findClients(email: string): Promise<FoundClient[]> {
  const query = createAdminClient().from("profiles").select(FOUND).ilike("email", likePattern(email));
  return rows(await query.order("created_at", { ascending: false }).limit(8)).map(found);
}

export async function latestClients(): Promise<FoundClient[]> {
  return rows(await createAdminClient().from("profiles").select(FOUND).order("created_at", { ascending: false }).limit(10)).map(found);
}

type ProfileRow = {
  id: string;
  email: string | null;
  plan_id: string | null;
  subscription_status: string | null;
  stripe_customer_id: string | null;
  created_at: string;
};

export async function clientProfile(id: string): Promise<Profile | null> {
  const r = rows<ProfileRow | null>(
    await createAdminClient()
      .from("profiles")
      .select("id, email, plan_id, subscription_status, stripe_customer_id, created_at")
      .eq("id", id)
      .maybeSingle(),
  );
  return (
    r && {
      id: r.id,
      email: r.email,
      planId: r.plan_id,
      status: r.subscription_status,
      stripeCustomerId: r.stripe_customer_id,
      createdAt: new Date(r.created_at),
    }
  );
}

export async function clientDevices(id: string): Promise<Device[]> {
  const devices = rows(
    await createAdminClient().from("device_tokens").select("platform, device_name, created_at, last_seen_at").eq("user_id", id).order("created_at"),
  );
  return devices.map((r) => ({
    platform: r.platform,
    name: r.device_name,
    createdAt: new Date(r.created_at),
    lastSeenAt: r.last_seen_at ? new Date(r.last_seen_at) : null,
  }));
}

export async function clientIosInstalls(id: string): Promise<IosInstall[]> {
  const installs = rows(
    await createAdminClient()
      .from("ios_devices")
      .select("status, error, created_at, registered_at")
      .eq("user_id", id)
      .order("created_at", { ascending: false }),
  );
  return installs.map((r) => ({
    status: r.status,
    error: r.error,
    createdAt: new Date(r.created_at),
    registeredAt: r.registered_at ? new Date(r.registered_at) : null,
  }));
}

/** Whether the location is on, never the coordinates. */
export async function clientLocation(id: string) {
  const r = rows<{ is_active: boolean; updated_at: string } | null>(
    await createAdminClient().from("location_settings").select("is_active, updated_at").eq("user_id", id).maybeSingle(),
  );
  return r && { isActive: r.is_active, updatedAt: new Date(r.updated_at) };
}

export async function clientCharges(customerId: string) {
  if (!stripe) throw new Error("clé Stripe absente");
  return (await stripe.charges.list({ customer: customerId, limit: 20 })).data;
}

export const clientEvents = async (id: string) => parseUserEvents(await hogql(userEventsQuery(id, false), "fiche client"));
