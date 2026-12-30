import Link from "next/link";
import SignOutButton from "@/components/SignOutButton";

/** "Logga in" för utloggade; e-post + "Logga ut" i den inloggade arbetsytan. */
export default function NavAuth({
  email,
  workspace,
}: {
  email: string | null | undefined;
  workspace: boolean;
}) {
  if (workspace) {
    return (
      <div className="flex min-w-0 items-center gap-4 max-[640px]:gap-3">
        {/* Högerställd före knappen: raden flyttar sig inte när adressen laddats. */}
        {email && (
          <span title={email} className="min-w-0 truncate font-mono text-[11px] tracking-[.04em] text-mute">
            {email}
          </span>
        )}
        <SignOutButton className="shrink-0 whitespace-nowrap max-[640px]:px-4 max-[640px]:py-2" />
      </div>
    );
  }

  /* Reserverad bredd tills sessionen lästs — undviker layouthopp i nav. */
  if (email === undefined) return <span className="inline-block h-10 w-[110px]" aria-hidden="true" />;

  return (
    <Link
      href="/login"
      className="rounded-full border border-hair-2 px-[22px] py-2.5 font-mono text-[11px] uppercase tracking-[.14em] text-ivory transition-colors duration-300 hover:border-ivory-2 hover:bg-[rgba(242,234,219,.05)]"
    >
      Logga in
    </Link>
  );
}
