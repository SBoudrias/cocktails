/**
 * The list's whole outline, from the groups alone: what virtuoso lays out
 * (each group's row count and where it starts) plus the flat outline as
 * assistive tech counts it — a heading and its rows each take one position, so
 * a row knows where it sits even when the rows between are not in the DOM.
 */
export function groupOutline(groups: { label: string; count: number }[]) {
  const groupCounts: number[] = [];
  const groupStarts: number[] = [];
  const groupLabels: string[] = [];
  const groupIndexByLabel = new Map<string, number>();
  const groupPositions: number[] = [];
  const itemPositions: number[] = [];
  let offset = 0;

  for (const [index, group] of groups.entries()) {
    groupCounts.push(group.count);
    groupStarts.push(offset);
    groupLabels.push(group.label);
    groupIndexByLabel.set(group.label, index);
    groupPositions.push(offset + index + 1);
    for (let row = 0; row < group.count; row += 1) {
      itemPositions.push(offset + index + row + 2);
    }
    offset += group.count;
  }

  return {
    groupCounts,
    groupStarts,
    groupLabels,
    groupIndexByLabel,
    totalCount: offset,
    groupPositions,
    itemPositions,
    setSize: offset + groups.length,
  };
}
