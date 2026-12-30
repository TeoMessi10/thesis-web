import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

/** Supabase-klient för Server Components, Route Handlers och Server Actions. */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Anrop från en Server Component — kan ignoreras eftersom
            // middleware uppdaterar sessionen.
          }
        },
      },
    }
  );
}

/** Inloggad användare enligt Supabase, annars null. */
export async function getCurrentUser() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user;
}

/** Skyddade sidor: skickar utloggade besökare till /login. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Publika ingångssidor: skickar inloggade användare direkt till arbetsytan. */
export async function redirectIfLoggedIn() {
  if (await getCurrentUser()) redirect("/dashboard");
}
