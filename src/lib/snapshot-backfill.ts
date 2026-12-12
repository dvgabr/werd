/**
 * Which past days still need their activity snapshot frozen (Stage 6 §8, startup).
 *
 * The first launch used to walk 45 days on every start. The work only has to
 * happen once per day, so the last covered day is remembered and only the new
 * days are visited. Pure, so the rule is tested rather than assumed.
 */
import { addDays, dayKey } from './format';

export function daysToBackfill(args: { through: string | null; today: string; days: number }): string[] {
  const out: string[] = [];
  const todayDate = new Date(`${args.today}T12:00:00`);
  const oldest = dayKey(addDays(todayDate, -args.days));
  for (let i = 1; i <= args.days; i += 1) {
    const key = dayKey(addDays(todayDate, -i));
    if (args.through && key <= args.through && key >= oldest) continue;
    out.push(key);
  }
  return out;
}
