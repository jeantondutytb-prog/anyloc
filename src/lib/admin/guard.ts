import { cache } from "react";
import { getAuthenticatedUser, isAdminEmail } from "@/lib/subscription";

/** Asked once per request, even when the layout and the page both need it. */
export const signedInUser = cache(getAuthenticatedUser);

/** The signed-in admin, or null. The email must be confirmed: anyone can sign up with someone else's. */
export async function currentAdmin() {
  const user = await signedInUser();
  return user?.email_confirmed_at && isAdminEmail(user.email) ? user : null;
}
