import "server-only";
import { auth } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { normalizeUsername, RESERVED_USERNAMES } from "@/lib/domain/username";
import type { User } from "@prisma/client";

async function generateUniqueUsername(
  email: string,
  name?: string | null
): Promise<string> {
  const emailPrefix = email.split("@")[0] ?? "user";
  let base = normalizeUsername(name || emailPrefix);
  if (base.length < 3 || RESERVED_USERNAMES.has(base)) {
    base = normalizeUsername(emailPrefix);
  }
  if (base.length < 3 || RESERVED_USERNAMES.has(base)) {
    base = "member";
  }
  base = base.slice(0, 22);

  const exact = await prisma.user.findUnique({ where: { username: base } });
  if (!exact) return base;

  for (let i = 0; i < 10; i++) {
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const candidate = `${base}_${suffix}`.slice(0, 30);
    const exists = await prisma.user.findUnique({
      where: { username: candidate },
    });
    if (!exists) return candidate;
  }

  return `${base}_${Date.now().toString(36).slice(-5)}`.slice(0, 30);
}

export async function getSessionUser(): Promise<User | null> {
  const { data: session } = await auth.getSession();
  const authUser = session?.user;
  if (!authUser?.id) return null;

  const existingByAuth = await prisma.user.findUnique({
    where: { authUserId: authUser.id },
  });
  if (existingByAuth) return existingByAuth;

  const email = (authUser.email ?? `${authUser.id}@socialize.local`).toLowerCase();
  const emailVerified = Boolean(
    (authUser as { emailVerified?: boolean }).emailVerified
  );
  const existingByEmail = await prisma.user.findUnique({
    where: { email },
  });
  if (existingByEmail) {
    // Only link an existing seed account when the auth provider verified the email;
    // never overwrite another real user's authUserId.
    if (emailVerified && existingByEmail.authUserId.startsWith("seed_")) {
      return prisma.user.update({
        where: { id: existingByEmail.id },
        data: { authUserId: authUser.id },
      });
    }
    if (existingByEmail.authUserId === authUser.id) {
      return existingByEmail;
    }
  }

  const displayName = authUser.name?.trim() || email.split("@")[0] || "Socialize Member";
  const username = await generateUniqueUsername(email, authUser.name);
  const safeEmail = existingByEmail
    ? `${authUser.id}@socialize.local`
    : email;

  return prisma.user.create({
    data: {
      authUserId: authUser.id,
      email: safeEmail,
      name: displayName,
      username,
      avatarUrl: authUser.image ?? null,
    },
  });
}

export async function requireSessionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}
