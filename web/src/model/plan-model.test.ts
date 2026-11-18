import { describe, expect, it } from 'vitest';
import P from './plan-model.js';

// a 6 × 3 m planned annex on pillars, a gable roof with two support posts, one window
const building = { id: 'b', type: 'building', name: 'Annex', pts: [[0, 0], [600, 0], [600, 300], [0, 300]], height: 250, wall: 20, foundation: 'posts', status: 'planned', storeys: 1, roof: 'gable' };
const roof = { id: 'r', type: 'roof', bldg: 'b', roofType: 'gable', pitch: 30, overhang: 50, overhangs: [], ridgeAxis: 'auto', ridgePos: null, rafter: 20, cover: 8, covering: 'shingle', posts: [2] };
const win = { id: 'w', type: 'window', host: 'b', edge: 0, t: .5, width: 120, height: 120, sill: 90 };
const items = [building, roof, win];

describe('geometry', () => {
  it('measures area in cm²', () => { expect(P.area(building.pts)).toBe(180000); });
  it('reads compass directions through the north arrow', () => {
    expect(P.compassOf([0, -1], 0)).toBe('north');
    expect(P.compassOf([0, -1], -30)).toBe('north-east');
  });
});

describe('foundations', () => {
  it('raises the floor 60 cm on pillars by default', () => { expect(P.foundH(building)).toBe(60); });
  it('places a pillar in each corner and a grid at most 2 m apart', () => { expect(P.foundPosts(building)).toHaveLength(9); });
  it('leaves buildings without a foundation on the ground', () => { expect(P.foundH({ ...building, foundation: undefined })).toBe(0); });
});

describe('roofs', () => {
  const g = P.roofGeom(roof, items);
  it('runs the ridge along the long side, over the middle', () => { expect(g.type).toBe('gable'); expect(g.ridge).toEqual([[-50, 150], [650, 150]]); });
  it('puts top of roof at wall + rise + build-up', () => { expect(P.roofHeights(roof, items, g).top).toBeCloseTo(368.9, 1); });
  it('lines support posts up with the walls, just inside the roof edge', () => { expect(P.roofPosts(roof, g)[0].pts).toEqual([[6, -34], [594, -34]]); });
  it('follows its building when asked if it is planned', () => { expect(P.isPlanned(roof, items)).toBe(true); expect(P.isPlanned(win, items)).toBe(true); });
});

describe('windows', () => {
  it('gives wide windows one vertical bar unless set', () => {
    expect(P.winBars(win)).toEqual({ v: 1, h: 0 });
    expect(P.winBars({ ...win, width: 60 })).toEqual({ v: 0, h: 0 });
    expect(P.winBars({ ...win, vBars: 2, hBars: 1 })).toEqual({ v: 2, h: 1 });
  });
});

describe('render prompt', () => {
  const prompt: string = P.renderPrompt({ name: 'x', items, north: 0 }, { camera: 'aerial', dir: 'SW', style: 'photo', light: 'summer', json: false, highlight: 'planned' }, [{ note: 'from the south' }]);
  it('names no image service, so any provider can use it', () => { expect(prompt).not.toMatch(/openai|chatgpt/i); });
  it('carries the sections image models need', () => {
    for (const s of ['COLOUR ONLY THE NEW PARTS', 'PHOTOS OF THE PROPERTY TODAY', 'SURROUNDINGS (keep neutral)', 'DOORS AND WINDOWS', 'divided into 2 × 1 panes']) expect(prompt).toContain(s);
  });
});
