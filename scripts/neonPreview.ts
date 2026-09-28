/**
 * Writes the three review shots of the room — day, night, and night with the neon dial up — to
 * `.previews/`, at 3x nearest-neighbour.   npx tsx scripts/neonPreview.ts
 */
import { paintRoom } from './roomCast';
import { save } from './pixpreview';
for (const [name, night, neon] of [
  ['room-day', 0, 0],
  ['room-night', 1, 0],
  ['room-neon', 1, 1],
] as const) {
  console.log(save(name, paintRoom(night, 3, neon), 3, '.previews'));
}
