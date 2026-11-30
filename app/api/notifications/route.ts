import { auth } from "@clerk/nextjs/server";
import { JobApplicationStatus } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";

export async function GET() {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({
    where: { clerkId },
    select: { id: true },
  });
  if (!user) {
    return Response.json({ error: "User not found" }, { status: 404 });
  }

  const now = new Date();
  const nextSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const nextThirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
  const [followUps, interviews] = await Promise.all([
    prisma.jobApplication.findMany({
      where: {
        userId: user.id,
        followUpAt: { lte: nextSevenDays },
        status: { not: JobApplicationStatus.REJECTED },
      },
      orderBy: { followUpAt: "asc" },
      take: 20,
      select: {
        id: true,
        company: true,
        role: true,
        followUpAt: true,
      },
    }),
    prisma.jobApplication.findMany({
      where: {
        userId: user.id,
        status: { not: JobApplicationStatus.REJECTED },
        interviewAt: { gte: now, lte: nextThirtyDays },
      },
      orderBy: { interviewAt: "asc" },
      take: 20,
      select: {
        id: true,
        company: true,
        role: true,
        interviewAt: true,
      },
    }),
  ]);

  const notifications = [
    ...followUps.flatMap((application) =>
      application.followUpAt
        ? [
            {
              id: `follow-up:${application.id}`,
              type: "follow-up" as const,
              applicationId: application.id,
              company: application.company,
              role: application.role,
              dueAt: application.followUpAt,
            },
          ]
        : [],
    ),
    ...interviews.flatMap((application) =>
      application.interviewAt
        ? [
            {
              id: `interview:${application.id}`,
              type: "interview" as const,
              applicationId: application.id,
              company: application.company,
              role: application.role,
              dueAt: application.interviewAt,
            },
          ]
        : [],
    ),
  ]
    .sort((left, right) => left.dueAt.getTime() - right.dueAt.getTime())
    .slice(0, 20);

  return Response.json({ notifications });
}
