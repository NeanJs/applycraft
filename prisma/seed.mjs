import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const plans = [
  {
    key: "FREE",
    name: "Free",
    description: "Five AI credits each calendar month.",
    billingInterval: null,
    currency: "CAD",
    priceMinor: 0,
    monthlyAiCredits: 5,
    featureConfig: {
      jobTrackerAccess: true,
      resumeStorage: true,
    },
    active: true,
    displayOrder: 1,
  },
  {
    key: "PRO_MONTHLY",
    name: "Pro Monthly",
    description: "Fifty AI credits each calendar month.",
    billingInterval: "MONTHLY",
    currency: "CAD",
    priceMinor: 1199,
    monthlyAiCredits: 50,
    featureConfig: {
      jobTrackerAccess: true,
      resumeStorage: true,
    },
    active: true,
    displayOrder: 2,
  },
  {
    key: "PRO_ANNUAL",
    name: "Pro Annual",
    description: "Fifty AI credits each calendar month.",
    billingInterval: "YEARLY",
    currency: "CAD",
    priceMinor: 9999,
    monthlyAiCredits: 50,
    featureConfig: {
      jobTrackerAccess: true,
      resumeStorage: true,
    },
    active: true,
    displayOrder: 3,
  },
];

try {
  for (const plan of plans) {
    await prisma.billingPlan.upsert({
      where: { key: plan.key },
      update: plan,
      create: plan,
    });
  }
  console.log("Billing plan catalog seeded.");
} finally {
  await prisma.$disconnect();
}
