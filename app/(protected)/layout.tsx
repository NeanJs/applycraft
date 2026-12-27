import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { currentUser } from "@clerk/nextjs/server";
import WorkspaceShell from "@/app/components/workspace/WorkspaceShell";
import { canAccessAnalytics } from "@/app/lib/internal-access";
import { syncUser } from "@/app/lib/sync-user";
import AccountSyncNotice from "@/app/components/workspace/AccountSyncNotice";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/");
  }

  const [user, dbUser] = await Promise.all([currentUser(), syncUser()]);
  const canSeeAnalytics = user
    ? canAccessAnalytics({
        userId: user.id,
        emails: user.emailAddresses.map((email) => email.emailAddress),
      })
    : false;
  return (
    <WorkspaceShell canSeeAnalytics={canSeeAnalytics}>
      {dbUser ? children : <AccountSyncNotice />}
    </WorkspaceShell>
  );
}
