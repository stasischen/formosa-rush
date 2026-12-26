import assert from 'node:assert/strict';

// Observe real finishes without loading the portal or contacting the ranking service.
export async function watchScores(page, standalone = false) {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(standalone => {
    window.submissions = [];
    if (!standalone) window.GameCabinet = { submit: (...args) => window.submissions.push(args) };
  }, standalone);
  return async (expected = []) => {
    const calls = await page.evaluate(() => window.submissions);
    assert.deepEqual(errors, []);
    assert.deepEqual(calls, expected);
  };
}
