// Kořenová stránka – přesměruje podle session
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export default async function RootPage() {
  const session = await getSession();
  // Přihlášení uživatelé jdou na seznam dem (pracovní hub)
  if (session) redirect("/demo");
  // Nepřihlášení uživatelé jdou na login
  redirect("/login");
}
