import { createAdminClient } from "@/lib/supabase/admin";

// Signed IPAs live in a private Supabase Storage bucket. The re-sign workflow asks
// /api/ios/builds/upload-url for a one-file link and sends the IPA straight to the
// bucket: it is too big for a Vercel request, and GitHub needs no Supabase key.

const BUCKET = "ios-adhoc";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

const ipaPath = (buildId: string) => `builds/${buildId}.ipa`;

/** A link that accepts this build's IPA, and nothing else. */
export async function createIpaUploadUrl(buildId: string) {
  const storage = createAdminClient().storage;
  const create = () => storage.from(BUCKET).createSignedUploadUrl(ipaPath(buildId), { upsert: true });

  let { data, error } = await create();
  if (error && /bucket not found|related resource/i.test(error.message)) {
    await storage.createBucket(BUCKET, { public: false });
    ({ data, error } = await create());
  }
  if (error || !data) throw error ?? new Error("Lien d'envoi indisponible.");
  return data.signedUrl;
}

/** Path of the uploaded IPA, or null when nothing usable arrived. */
export async function findUploadedIpa(buildId: string) {
  const path = ipaPath(buildId);
  const { data } = await createAdminClient().storage.from(BUCKET).info(path);
  return data?.size ? path : null;
}

export async function signedIpaUrl(path: string) {
  const { data, error } = await createAdminClient()
    .storage.from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error) throw error;
  return data.signedUrl;
}
