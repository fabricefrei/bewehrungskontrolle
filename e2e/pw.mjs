// Playwright laden: lokal installiert oder global (z.B. in der Claude-Code-Umgebung unter /opt/node22).
let pw;
try {
  pw = await import('playwright');
} catch {
  pw = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
}
export const chromium = pw.chromium;

/** Editor → Durchsicht: «Zur Unterschrift». Sind noch Punkte offen, fragt ein Dialog nach: mit «Trotzdem zur Unterschrift» bestätigen. */
export async function zurUnterschrift(page) {
  await page.locator('.ed-foot').getByRole('button', { name: 'Zur Unterschrift' }).click();
  const trotzdem = page.getByRole('button', { name: 'Trotzdem zur Unterschrift' });
  await Promise.race([trotzdem.waitFor(), page.locator('.blatt').waitFor()]);
  if (await trotzdem.isVisible()) await trotzdem.click();
  await page.locator('.blatt').waitFor();
}
