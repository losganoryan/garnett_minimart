import { PrismaClient } from "@prisma/client";
import { hashSync } from "bcrypt-ts-edge";
import sampleData from "./sample-data";

async function main() {
  const prisma = new PrismaClient();

  // Checked before anything is deleted
  const seedPassword = process.env.SEED_PASSWORD;
  if (!seedPassword) throw new Error("Set SEED_PASSWORD before seeding");
  const password = hashSync(seedPassword, 10);

  await prisma.product.deleteMany();
  await prisma.account.deleteMany();
  await prisma.session.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.user.deleteMany();

  await prisma.product.createMany({ data: sampleData.products });
  await prisma.user.createMany({
    data: sampleData.user.map((user) => ({ ...user, password })),
  });

  console.log("Database seeded successfully!");
}

main();
