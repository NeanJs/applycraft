import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/resume/(.*)/print",
  "/pricing(.*)",
  "/terms",
  "/privacy",
  // tools
  "/job-tracker(.*)",
  "/resume-tailor(.*)",
  "/ats-resume-checker(.*)",
  "/cover-letter-generator(.*)",
  "/resume-bullet-improver(.*)",
  "/resume-summary-generator(.*)",
]);

export default clerkMiddleware(async (auth, req) => {
  const isApiRoute = req.nextUrl.pathname.startsWith("/api");

  if (isApiRoute) return;
  if (!isPublicRoute(req)) await auth.protect();
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)"],
};
