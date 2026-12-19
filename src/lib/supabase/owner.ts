export function isStudioOwner(userId: string | undefined, ownerId = process.env.STUDIO_OWNER_USER_ID) {
  return Boolean(ownerId && /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(ownerId) && userId === ownerId);
}
