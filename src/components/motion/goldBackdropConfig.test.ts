import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DARK_GOLD_PALETTE,
  DARK_SUBTLE_SPARKS,
  LIGHT_GOLD_PALETTE,
  LIGHT_RICH_SPARKS,
  getBackdropContainerClasses,
  getGoldPalette,
  getSparksForThemeAndViewport,
  parsePercent,
} from './goldBackdropConfig';

test('light rich sparks provide fuller coverage and clear text corridor', () => {
  assert.ok(LIGHT_RICH_SPARKS.length >= 20);
  const seenIds = new Set<string>();

  for (const spark of LIGHT_RICH_SPARKS) {
    assert.ok(!seenIds.has(spark.id), `duplicate light spark id: ${spark.id}`);
    seenIds.add(spark.id);

    const top = parsePercent(spark.top);
    const left = parsePercent(spark.left);
    assert.ok(top >= 0 && top <= 100);
    assert.ok(left >= 0 && left <= 100);
    assert.ok(spark.size >= 2 && spark.size <= 4.5);
    assert.ok(spark.peakOpacity >= 0.75 && spark.peakOpacity <= 1);
    assert.ok(spark.haloBlur >= 6 && spark.haloBlur <= 14);

    // Ensure no light-mode spark sits directly behind the left hero subtitle text block
    const overlapsHeroSubtitle = top >= 30 && top <= 55 && left >= 8 && left <= 42;
    assert.equal(overlapsHeroSubtitle, false, `spark ${spark.id} overlaps hero subtitle corridor`);
  }
});

test('dark subtle sparks remain quiet and restrained', () => {
  assert.ok(DARK_SUBTLE_SPARKS.length >= 10 && DARK_SUBTLE_SPARKS.length < LIGHT_RICH_SPARKS.length);
  for (const spark of DARK_SUBTLE_SPARKS) {
    assert.ok(spark.size >= 1.5 && spark.size <= 2.5);
    assert.ok(spark.peakOpacity <= 0.7);
    assert.ok(spark.haloBlur <= 6);
  }
});

test('theme and viewport helper filters mobile density properly for both modes', () => {
  const lightDesktop = getSparksForThemeAndViewport('light', true);
  const lightMobile = getSparksForThemeAndViewport('light', false);
  const darkDesktop = getSparksForThemeAndViewport('dark', true);
  const darkMobile = getSparksForThemeAndViewport('dark', false);

  assert.equal(lightDesktop.length, LIGHT_RICH_SPARKS.length);
  assert.equal(darkDesktop.length, DARK_SUBTLE_SPARKS.length);
  assert.ok(lightMobile.length < lightDesktop.length);
  assert.ok(darkMobile.length < darkDesktop.length);
  assert.ok(lightMobile.every((s) => !s.desktopOnly));
  assert.ok(darkMobile.every((s) => !s.desktopOnly));
});

test('dark and light palettes preserve distinct dual-theme tokens and workspace classes', () => {
  assert.deepEqual(getGoldPalette(true), DARK_GOLD_PALETTE);
  assert.deepEqual(getGoldPalette(false), LIGHT_GOLD_PALETTE);
  assert.equal(getBackdropContainerClasses('hero'), 'opacity-100');
  assert.equal(getBackdropContainerClasses('workspace'), 'opacity-88 dark:opacity-80');
});
