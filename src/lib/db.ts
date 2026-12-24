import { PrismaClient } from "@prisma/client";
import { activeProfileId, currentProfileId, DEFAULT_PROFILE_ID, hostedMode, profileDbFile } from "./profiles/registry";

/* One Prisma client per profile database. `prisma` always talks to the active profile's database,
   so the rest of the app doesn't need to know profiles exist. */
const g = globalThis as unknown as { prismaClients?: Map<string, PrismaClient> };
const clients = (g.prismaClients ??= new Map<string, PrismaClient>());

export function clientFor(id: string): PrismaClient {
  let c = clients.get(id);
  if (!c) {
    c = id === DEFAULT_PROFILE_ID ? new PrismaClient() : new PrismaClient({ datasources: { db: { url: `file:${profileDbFile(id)}` } } });
    clients.set(id, c);
  }
  return c;
}

/** Closes a profile's database so its files can be deleted. */
export async function forgetClient(id: string) {
  const c = clients.get(id);
  clients.delete(id);
  await c?.$disconnect();
}

/** Hosted: the profile comes from the request's cookie, which can only be read asynchronously,
    so every call resolves the client first. (Batch $transaction([...]) isn't supported there; the app doesn't use it.) */
function hostedProxy(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_t, prop) {
      if (typeof prop === "symbol" || prop === "then") return undefined;
      if (String(prop).startsWith("$")) {
        return async (...args: unknown[]) => {
          const c = clientFor(await currentProfileId());
          return (Reflect.get(c, prop, c) as (...a: unknown[]) => unknown).call(c, ...args);
        };
      }
      return new Proxy({}, {
        get(_m, method) {
          if (typeof method === "symbol" || method === "then") return undefined;
          return async (...args: unknown[]) => {
            const c = clientFor(await currentProfileId());
            const delegate = Reflect.get(c, prop, c) as Record<string | symbol, (...a: unknown[]) => unknown>;
            return delegate[method].call(delegate, ...args);
          };
        },
      });
    },
  });
}

function localProxy(): PrismaClient {
  return new Proxy({} as PrismaClient, {
    get(_t, prop) {
      const c = clientFor(activeProfileId());
      const v = Reflect.get(c, prop, c);
      return typeof v === "function" ? v.bind(c) : v;
    },
  });
}

export const prisma: PrismaClient = hostedMode() ? hostedProxy() : localProxy();
