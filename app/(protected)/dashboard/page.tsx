import { prisma } from "@/app/lib/prisma";
import { currentUser } from "@clerk/nextjs/server";
import DashboardUI from "@/app/components/dashboard/DashboardUI";
import { JobApplicationStatus } from "@prisma/client";
import AccountSyncNotice from "@/app/components/workspace/AccountSyncNotice";
import { syncUser } from "@/app/lib/sync-user";
import { getCreditStatus } from "@/app/lib/billing/credits";

async function getResumes(userId: string) {
  return prisma.resume.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    select: {
      id: true,
      title: true,
      createdAt: true,
      updatedAt: true,
      atsBefore: true,
      atsAfter: true,
      confidenceScore: true,
      generations: {
        orderBy: { createdAt: "desc" },
        take: 1,
        select: {
          jobTitle: true,
          companyName: true,
        },
      },
    },
  });
}
async function getRecentGenerations(userId: string) {
  return prisma.generation.findMany({
    where: {
      userId,
    },
    orderBy: {
      createdAt: "desc",
    },
    take: 5,
    select: {
      id: true,
      type: true,
      title: true,
      jobTitle: true,
      companyName: true,
      createdAt: true,
    },
  });
}

async function getApplicationDashboardData(userId: string) {
  const now = new Date();
  const nextSevenDays = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const nextThirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  const [groupedCounts, followUps, upcomingInterviews] = await Promise.all([
    prisma.jobApplication.groupBy({
      by: ["status"],
      where: { userId },
      _count: { _all: true },
    }),
    prisma.jobApplication.findMany({
      where: {
        userId,
        followUpAt: { lte: nextSevenDays },
        status: { not: JobApplicationStatus.REJECTED },
      },
      orderBy: { followUpAt: "asc" },
      take: 5,
      select: {
        id: true,
        company: true,
        role: true,
        followUpAt: true,
        interviewAt: true,
      },
    }),
    prisma.jobApplication.findMany({
      where: {
        userId,
        status: { not: JobApplicationStatus.REJECTED },
        interviewAt: { gte: now, lte: nextThirtyDays },
      },
      orderBy: { interviewAt: "asc" },
      take: 5,
      select: {
        id: true,
        company: true,
        role: true,
        followUpAt: true,
        interviewAt: true,
      },
    }),
  ]);
  const countFor = (status: JobApplicationStatus) =>
    groupedCounts.find((group) => group.status === status)?._count._all ?? 0;

  return {
    stats: {
      total: groupedCounts.reduce((total, group) => total + group._count._all, 0),
      interviews: countFor(JobApplicationStatus.INTERVIEW),
      offers: countFor(JobApplicationStatus.OFFER),
    },
    followUps,
    upcomingInterviews,
  };
}

export default async function DashboardPage() {
  const clerkUser = await currentUser();

  if (!clerkUser) return <AccountSyncNotice />;

  const dbUser = await syncUser();

  if (!dbUser) {
    return <AccountSyncNotice />;
  }

  const [resumes, generations, applicationData, credits] = await Promise.all([
    getResumes(dbUser.id),
    getRecentGenerations(dbUser.id),
    getApplicationDashboardData(dbUser.id),
    getCreditStatus(dbUser.id),
  ]);

  const firstName = clerkUser?.firstName ?? "there";

  return (
    <>
      <DashboardUI
        resumes={resumes}
        generations={generations}
        applicationStats={applicationData.stats}
        followUps={applicationData.followUps}
        upcomingInterviews={applicationData.upcomingInterviews}
        firstName={firstName ?? "there"}
        credits={{
          planKey: credits.planKey,
          available: credits.available,
          allowance: credits.allowance,
          monthlyAvailable: credits.monthlyAvailable,
          purchasedAvailable: credits.purchasedAvailable,
          monthlyUsed: credits.monthlyUsed,
          monthlyReserved: credits.monthlyReserved,
          resetAt: credits.resetAt,
        }}
      />
    </>
  );
}
