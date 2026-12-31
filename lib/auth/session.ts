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
  let authUser:
    | {
        id: string;
        email?: string | null;
        name?: string | null;
        image?: string | null;
        emailVerified?: boolean;
      }
    | undefined;
  try {
    const { data: session } = await auth.getSession();
    authUser = session?.user as typeof authUser;
  } catch (err) {
    console.error("[getSessionUser auth.getSession]", err);
    return null;
  }
  if (!authUser?.id) return null;

  const existingByAuth = await prisma.user.findUnique({
    where: { authUserId: authUser.id },
  });
  if (existingByAuth) return existingByAuth;

  const email = (authUser.email ?? `${authUser.id}@socialize.local`).toLowerCase();
  const emailVerified = Boolean(authUser.emailVerified);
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

  try {
    const created = await prisma.user.create({
      data: {
        authUserId: authUser.id,
        email: safeEmail,
        name: displayName,
        username,
        avatarUrl: authUser.image ?? null,
      },
    });

    // Auto-follow the platform founder account for newly registered users
    const founder = await prisma.user
      .findFirst({
        where: {
          OR: [
            { email: { equals: "balamichael23@gmail.com", mode: "insensitive" } },
            { username: { equals: "milesnation", mode: "insensitive" } },
          ],
        },
        select: { id: true },
      })
      .catch(() => null);

    if (founder && founder.id !== created.id) {
      await prisma.follow
        .upsert({
          where: {
            followerId_followingId: {
              followerId: created.id,
              followingId: founder.id,
            },
          },
          update: {},
          create: {
            followerId: created.id,
            followingId: founder.id,
          },
        })
        .catch(() => undefined);
    }

    return created;
  } catch (err) {
    // Handle concurrent first-sign-in race where another request created the row first
    const raced = await prisma.user.findUnique({
      where: { authUserId: authUser.id },
    });
    if (raced) return raced;
    throw err;
  }
}

export async function requireSessionUser(): Promise<User> {
  const user = await getSessionUser();
  if (!user) {
    throw new Error("UNAUTHORIZED");
  }
  return user;
}
