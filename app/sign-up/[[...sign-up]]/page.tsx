import { SignUp } from "@clerk/nextjs";
import Link from "next/link";
import { headers } from "next/headers";
import {
  getAuthCancellationHref,
  getAuthPageHref,
  getRequestOrigin,
  getSafeReturnPath,
} from "@/app/lib/billing/pricing-flow";

type SignUpSearchParams = Record<string, string | string[] | undefined>;

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<SignUpSearchParams>;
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
    <div className="flex min-h-[70vh] w-full flex-col items-center justify-center gap-4 px-5">
      <SignUp
        forceRedirectUrl={returnPath}
        fallbackRedirectUrl={returnPath}
        signInUrl={getAuthPageHref("sign-in", returnPath)}
      />
      {cancelHref && (
        <Link
          href={cancelHref}
          className="text-sm font-medium text-[var(--muted)] underline underline-offset-4 hover:text-[var(--brand-cobalt)]"
        >
          Cancel and return to pricing
        </Link>
      )}
      <p className="text-center text-xs text-[var(--muted)]">
        By creating an account, you agree to the{" "}
        <Link className="underline" href="/terms">Terms of Service</Link>{" "}
        and{" "}
        <Link className="underline" href="/privacy">Privacy Policy</Link>.
      </p>
    </div>
  );
}
