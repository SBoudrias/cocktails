import { describe, expect, it } from 'vitest';
import { groupOutline } from './groupOutline';

describe('groupOutline', () => {
  it('lays the headings and rows out as one numbered outline', () => {
    expect(
      groupOutline([
        { label: 'A', count: 2 },
        { label: 'B', count: 1 },
        { label: 'C', count: 3 },
      ]),
    ).toMatchInlineSnapshot(`
      {
        "groupCounts": [
          2,
          1,
          3,
        ],
        "groupIndexByLabel": Map {
          "A" => 0,
          "B" => 1,
          "C" => 2,
        },
        "groupLabels": [
          "A",
          "B",
          "C",
        ],
        "groupPositions": [
          1,
          4,
          6,
        ],
        "groupStarts": [
          0,
          2,
          3,
        ],
        "itemPositions": [
          2,
          3,
          5,
          7,
          8,
          9,
        ],
        "setSize": 9,
        "totalCount": 6,
      }
    `);
  });

  it('lays out a list with no groups at all', () => {
    expect(groupOutline([])).toMatchInlineSnapshot(`
      {
        "groupCounts": [],
        "groupIndexByLabel": Map {},
        "groupLabels": [],
        "groupPositions": [],
        "groupStarts": [],
        "itemPositions": [],
        "setSize": 0,
        "totalCount": 0,
      }
    `);
  });
});
