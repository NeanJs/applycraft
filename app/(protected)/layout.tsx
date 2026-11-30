import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { currentUser } from "@clerk/nextjs/server";
import WorkspaceShell from "@/app/components/workspace/WorkspaceShell";
import { canAccessAnalytics } from "@/app/lib/internal-access";

export default async function ProtectedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { userId } = await auth();

  if (!userId) {
    redirect("/");
  }

  const user = await currentUser();
  const canSeeAnalytics = user
    ? canAccessAnalytics({
        userId: user.id,
        emails: user.emailAddresses.map((email) => email.emailAddress),
      })
    : false;

  return (
    <WorkspaceShell canSeeAnalytics={canSeeAnalytics}>
      {children}
    </WorkspaceShell>
  );
}
