/**
 * A four-point sparkle star as SVG, the sky the app's icon set
 * (tools/generate-icons.ts) and the share card (tools/generate-share-card.ts)
 * both draw their stars from: one shape, so the two renders stay the same sky.
 */
export function star4({
  cx,
  cy,
  r,
  fill,
  opacity,
}: {
  cx: number;
  cy: number;
  r: number;
  fill: string;
  opacity: number;
}): string {
  const ir = r * 0.24;
  return `<path d="M ${cx} ${cy - r} Q ${cx} ${cy - ir} ${cx + r} ${cy} Q ${cx} ${cy + ir} ${cx} ${cy + r} Q ${cx} ${cy + ir} ${cx - r} ${cy} Q ${cx} ${cy - ir} ${cx} ${cy - r} Z" fill="${fill}" opacity="${opacity}"/>`;
}
