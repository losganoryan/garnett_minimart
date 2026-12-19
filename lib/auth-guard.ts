import { auth } from "@/auth";
import { prisma } from "@/db/prisma";
import { redirect } from "next/navigation";

// Read the role from the database, not the session token. A token keeps the
// role it was created with, so a removed admin would otherwise keep access.
async function getAdminSession() {
  const session = await auth();
  const userId = session?.user?.id;
  if (!userId) return null;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  });

  return user?.role === "admin" ? session : null;
}

export async function isAdmin() {
  return (await getAdminSession()) !== null;
}

// For pages: send anyone who is not an admin to /unauthorized
export async function requireAdmin() {
  const session = await getAdminSession();
  if (!session) redirect("/unauthorized");

  return session;
}

// For server actions: anyone can call these directly, so each one must check
export async function assertAdmin() {
  if (!(await isAdmin())) throw new Error("Not authorized");
}
