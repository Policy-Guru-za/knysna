// Astronomical arguments, nodal factors and satellite terms adapted from
// UTide 0.4.0 (see UTIDE-LICENSE.txt). Gauge coefficients from TICON-4,
// Hart-Davis, Dettmering & Seitz (2025), doi:10.17882/109129, CC BY 4.0.
import station from "./knysna.json";
import { dayMs } from "../time";

const circle = 2 * Math.PI;
const polynomials = [
  [270.434164, 13.1763965268, -0.000085, 0.000000039],
  [279.696678, 0.9856473354, 0.00002267, 0],
  [334.329556, 0.1114040803, -0.0007739, -0.00000026],
  [-259.183275, 0.0529539222, -0.0001557, -0.00000005],
  [281.220844, 0.0000470684, 0.0000339, 0.00000007],
];

function angles(ms: number) {
  const ordinal = ms / dayMs + 719163;
  const d = ordinal - 693595.5;
  const t = d / 10000;
  const a = polynomials.map(([c, v, q, k]) => ((c + v * d + (q + k * t) * t * t) / 360) % 1);
  return [(ordinal % 1) + a[1] - a[0], ...a];
}

// Signed astronomical displacement from the model mean. No chart datum.
export function height(ms: number) {
  const a = angles(ms);
  const phases: number[] = [];
  const factors: number[] = [];
  let metres = 0;
  for (const term of station) {
    let phase = 0,
      factor = 1;
    if (term.parents) {
      for (const [parent, power] of term.parents) {
        phase += phases[parent] * power;
        factor *= factors[parent] ** Math.abs(power);
      }
    } else {
      phase = term.doodson.reduce((sum, n, i) => sum + n * a[i], term.semi);
      let x = 1,
        y = 0;
      for (const [p, n, s, offset, ratio] of term.satellites) {
        const angle = circle * (p * a[3] + n * a[4] + s * a[5] + offset);
        x += ratio * Math.cos(angle);
        y += ratio * Math.sin(angle);
      }
      phase += Math.atan2(y, x) / circle;
      factor = Math.hypot(x, y);
    }
    phases.push(phase);
    factors.push(factor);
    metres += term.metres * factor * Math.cos(circle * (phase - term.lag / 360));
  }
  return metres;
}
