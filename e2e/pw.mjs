// Playwright laden: lokal installiert oder global (z.B. in der Claude-Code-Umgebung unter /opt/node22).
let pw;
try {
  pw = await import('playwright');
} catch {
  pw = await import('/opt/node22/lib/node_modules/playwright/index.mjs');
}
export const chromium = pw.chromium;
