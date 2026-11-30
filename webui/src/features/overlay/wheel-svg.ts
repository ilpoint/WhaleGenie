/** SVG text and sector helpers shared by the static wheel and its aim layer. */

export function escapeXml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function sectorPath(centreX: number, centreY: number, from: number, to: number,
  index: number, count: number): string {
  const step = (Math.PI * 2) / count;
  const start = index * step - step / 2;
  const points: string[] = [];
  const segments = 12;
  for (let part = 0; part <= segments; part += 1) {
    const at = start + step * (part / segments);
    points.push(point(centreX, centreY, to, at));
  }

  for (let part = segments; part >= 0; part -= 1) {
    const at = start + step * (part / segments);
    points.push(point(centreX, centreY, from, at));
  }

  return 'M ' + points.join(' L ') + ' Z';
}

function point(centreX: number, centreY: number, radius: number, angle: number): string {
  return (centreX + radius * Math.sin(angle)).toFixed(2) + ' '
    + (centreY - radius * Math.cos(angle)).toFixed(2);
}