import { redirect } from "next/navigation";
import { resolveAuthenticatedUser } from "@/lib/auth";
import { GenieChat } from "@/components/GenieChat";

export const dynamic = "force-dynamic";

export default async function ChatPage() {
  const auth = await resolveAuthenticatedUser();
  if (!auth) {
    redirect("/login");
  }
  return <GenieChat profile={auth.profile} />;
}
