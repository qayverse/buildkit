import Link from "next/link";

export function Brand({
  href = "/",
  className = "logo",
}: {
  href?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={className} aria-label="BuildKit home">
      <span className="buildkit-lockup" aria-hidden="true" />
    </Link>
  );
}
