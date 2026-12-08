import { getTranslations } from "next-intl/server";
import Link from "next/link";

export default async function Home() {
  const [site, auth] = await Promise.all([
    getTranslations("site"),
    getTranslations("auth"),
  ]);

  return (
    <div className="mx-auto max-w-4xl px-5 sm:px-8">
      <main className="py-16 sm:py-24">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          {site("title")}
        </h1>
        <p className="mt-4 max-w-prose text-lg text-muted-foreground">
          {site("description")}
        </p>
        <p className="mt-12 border-t pt-6 text-sm text-muted-foreground">
          {site("empty")}
        </p>
        <Link
          href="/login"
          className="mt-8 inline-block text-sm text-primary underline underline-offset-4"
        >
          {auth("signIn")}
        </Link>
      </main>
    </div>
  );
}
