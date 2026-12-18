/**
 * Collision-resistant local IDs. Good enough for an offline single-device app
 * and keeps rows readable while debugging (trip_..., person_...).
 */
export function createId(prefix: string): string {
  const time = Date.now().toString(36);
  const random = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${time}${random}`;
}
