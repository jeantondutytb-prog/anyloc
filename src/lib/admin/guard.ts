import { getAuthenticatedUser, isAdminEmail } from "@/lib/subscription";

/** The signed-in admin, or null. The email must be confirmed: anyone can sign up with someone else's. */
export async function currentAdmin() {
  const user = await getAuthenticatedUser();
  return user?.email_confirmed_at && isAdminEmail(user.email) ? user : null;
}
