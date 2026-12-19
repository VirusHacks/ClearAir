import { rectangle } from "./lots";
import { seedRandom } from "./random";

// Only the separate procedural showcase uses a generated grid. The consumer
// map always draws the OpenStreetMap street network for the selected district.
export function makeBlocks(seed = 4242, size = 80, width = 12) {
  const random = seedRandom(seed);
  const half = Math.floor((500 - width / 2) / size);
  const axes = Array.from({ length: 2 * half + 1 }, (_, i) => (i - half) * size);
  const green: number[][] = [],
    parking: number[][] = [],
    buildings: [number, number[]][] = [];
  const inset = width / 2 + 3;
  for (const x of axes.slice(1))
    for (const z of axes.slice(1)) {
      //! City core inside 190 m, mainly homes out to 370 m, workshops beyond.
      const distance = Math.hypot(x - size / 2, z - size / 2);
      const downtown = distance < 190,
        industrial = distance > 370;
      const cell = size - 2 * inset;
      const halves = () => {
        const a = cell * (0.4 + random() * 0.2);
        return [a, cell - a];
      };
      let left = x - size + inset;
      for (const w of halves()) {
        let top = z - size + inset;
        for (const d of industrial && random() < 0.35 ? [cell] : halves()) {
          const plot = rectangle(left + w / 2, top + d / 2, w - 3, d - 3, 0);
          const use = random();
          if (use < 0.09) green.push(plot);
          else if (use < 0.16) parking.push(plot);
          else {
            const levels = downtown
              ? 9 + Math.floor(random() * 15)
              : industrial
                ? 1 + Math.floor(random() * 3)
                : 2 + Math.floor(random() * 5);
            buildings.push([levels * 3.25, plot]);
          }
          top += d;
        }
        left += w;
      }
    }
  return { axes, width, green, parking, buildings };
}
