import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { columnAt, curlPoint, heightInColumn, sampleFace, sigmaInColumn } from '../game/wave.ts';

describe('wave model', () => {
  it('keeps the rideable face continuous from the flats to the lip', () => {
    for (const x of [-30, 5, 16, 40, 90, 400]) {
      let previous = sampleFace(x, -1.5, 0);
      for (let sigma = -1.5; sigma <= 1.0001; sigma += 0.01) {
        const sample = sampleFace(x, sigma, 0);
        const gap = Math.hypot(sample.position.y - previous.position.y, sample.position.z - previous.position.z);
        assert.ok(gap < 0.6, `gap ${gap.toFixed(2)} at x=${x} sigma=${sigma.toFixed(2)}`);
        assert.ok(Math.abs(Math.hypot(sample.normal.x, sample.normal.y, sample.normal.z) - 1) < 1e-6);
        previous = sample;
      }
    }
  });

  it('builds a trough, a steepening face and a lip', () => {
    const lip = sampleFace(20, 1, 0);
    const mid = sampleFace(20, 0.5, 0);
    const low = sampleFace(20, 0.15, 0);
    assert.ok(lip.slope > mid.slope && mid.slope > low.slope, 'face steepens toward the lip');
    assert.ok(lip.slope > 1.0, 'upper face is steep');
    const trough = Math.min(...[-0.1, -0.2, -0.3].map((s) => sampleFace(20, s, 0).position.y));
    assert.ok(trough < sampleFace(20, -1.5, 0).position.y, 'trough dips below the flats');
  });

  it('uses the same surface for contact as for riding', () => {
    for (const sigma of [-0.4, 0, 0.3, 0.6, 0.9]) {
      const sample = sampleFace(33, sigma, 0);
      const column = columnAt(33, 0);
      assert.ok(Math.abs(heightInColumn(column, sample.position.z) - sample.position.y) < 0.01);
      assert.ok(Math.abs(sigmaInColumn(column, sample.position.z) - sigma) < 0.01);
    }
  });

  it('is broken whitewater behind the curl and open ahead', () => {
    assert.equal(sampleFace(-5, 0.5, 0).state, 'whitewater');
    assert.notEqual(sampleFace(20, 0.5, 0).state, 'whitewater');
    assert.ok(columnAt(-20, 0).height < columnAt(20, 0).height);
  });

  it('varies height and steepness along the beach', () => {
    const heights = [0, 40, 80, 120, 160].map((x) => columnAt(x + 20, x).height);
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.5);
  });

  it('keeps the curl geometry above or in front of the face, never inside the ridden surface', () => {
    const column = columnAt(1, 0);
    const point = { x: 0, y: 0, z: 0 };
    for (let a = 0; a <= 1; a += 0.1) {
      curlPoint(column, a, point);
      assert.ok(point.y >= heightInColumn(column, Math.max(point.z, 0)) - 0.05, `curl at a=${a.toFixed(1)}`);
    }
  });
});
