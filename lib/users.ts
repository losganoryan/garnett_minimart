import { prisma } from "@/db/prisma";

// Not in a "use server" file on purpose: everything exported from one of those
// can be called from the browser.
export async function getUserById(userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId },
    omit: { password: true },
  });
  if (!user) throw new Error("User not found");
  return user;
}
