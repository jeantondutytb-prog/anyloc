import { cache } from "react";
import {
  getAuthenticatedUser,
  getSubscriptionAccessForUser,
} from "@/lib/subscription";

// For layouts and pages only: both need these, and each would ask Supabase again.

/** The signed-in user, asked once per page load. */
export const getPageUser = cache(getAuthenticatedUser);

/** The signed-in user's access, asked once per page load. */
export const getPageAccess = cache(async () => {
  const user = await getPageUser();
  return user ? getSubscriptionAccessForUser(user.id, user.email) : null;
});
