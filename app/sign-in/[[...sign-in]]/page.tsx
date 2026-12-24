import { SignIn } from "@clerk/nextjs";
import Link from "next/link";
import { headers } from "next/headers";
import {
  getAuthCancellationHref,
  getAuthPageHref,
  getRequestOrigin,
  getSafeReturnPath,
} from "@/app/lib/billing/pricing-flow";

type SignInSearchParams = Record<string, string | string[] | undefined>;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SignInSearchParams>;
}) {
  const params = await searchParams;
  const requestHeaders = await headers();
  const requestOrigin = getRequestOrigin(
    requestHeaders.get("host"),
    requestHeaders.get("x-forwarded-proto"),
  );
  const returnPath = getSafeReturnPath(params.redirect_url, requestOrigin);
  const cancelHref = getAuthCancellationHref(returnPath);

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-4 px-5">
      <SignIn
        forceRedirectUrl={returnPath}
        fallbackRedirectUrl={returnPath}
        signUpUrl={getAuthPageHref("sign-up", returnPath)}
      />
      {cancelHref && (
        <Link
          href={cancelHref}
          className="text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--brand-cobalt)]"
        >
          Cancel and return to pricing
        </Link>
      )}
    </div>
  );
}
