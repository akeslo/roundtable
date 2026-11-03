/**
 * Writes the review shots of the room — day, night, the arena (neon 1) and the office half-way to
 * the arena (neon 0.5) — to `.previews/`, at 3x nearest-neighbour.   npx tsx scripts/neonPreview.ts
 *
 * The arena shots are wound for longer than the office ones: `neon` eases in over about a second
 * and a half, and a shot taken mid-ease is a picture of the crossfade, not of the room.
 */
import { paintRoom } from './roomCast';
import { save } from './pixpreview';
for (const [name, night, neon, secs] of [
  ['room-day', 0, 0, 3],
  ['room-night', 1, 0, 3],
  ['room-neon', 1, 1, 4],
  ['room-neon-half', 1, 0.5, 4],
] as const) {
  console.log(save(name, paintRoom(night, secs, neon), 3, '.previews'));
}
