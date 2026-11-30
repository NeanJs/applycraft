import { SignUp } from "@clerk/nextjs";
import Link from "next/link";

export default function Page() {
  return (
    <div className="flex min-h-[70vh] w-full flex-col items-center justify-center gap-4 px-5">
      <SignUp />
      <p className="text-center text-xs text-[var(--muted)]">
        By creating an account, you agree to the{" "}
        <Link className="underline" href="/terms">Terms of Service</Link>{" "}
        and{" "}
        <Link className="underline" href="/privacy">Privacy Policy</Link>.
      </p>
    </div>
  );
}
