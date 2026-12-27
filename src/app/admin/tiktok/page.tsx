import { redirect } from "next/navigation";
import { currentAdmin } from "@/lib/admin/guard";
import { Screen } from "../ui";
import { TikTokView } from "./tiktok-view";

export default async function TikTokPage() {
  // The layout checks too, but it does not run again when moving between pages.
  if (!(await currentAdmin())) redirect("/login?next=/admin");
  return (
    <Screen>
      <TikTokView />
    </Screen>
  );
}
