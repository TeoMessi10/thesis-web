import LoginForm from "@/components/LoginForm";
import { redirectIfLoggedIn } from "@/lib/supabase/server";

export default async function LoginPage() {
  await redirectIfLoggedIn();
  return <LoginForm />;
}
