/**
 * Draws every icon of the project from one emblem: web, installed app, Android, iOS, macOS, Windows, link previews.
 *   node scripts/build-icons.mjs        (uses the installed Chrome)
 * Change the emblem here, run it, and commit what changed.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(join(ROOT, 'web-admin/package.json'))('@playwright/test');
const [BLUE, CYAN, DARK, WHITE] = ['#2563EB', '#06B6D4', '#0B1220', '#FFFFFF'];
// The shield and the heartbeat of components/brand/Logo.tsx, in a 48 x 48 box.
const SHIELD = 'M24 4L40 10V22C40 32.5 33 41 24 44C15 41 8 32.5 8 22V10L24 4Z';
const PULSE = 'M15 23H20L22.5 17.5L25.5 28.5L28 23H33';

const gradient = `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${BLUE}"/><stop offset="1" stop-color="${CYAN}"/></linearGradient></defs>`;
/** White shield on the blue tile. `mark`: how much of the tile the shield fills. `radius`: 0 to .5 of the side. */
function tile({ mark, radius, pad = 0 }) {
  const side = 512 - 2 * pad;
  const scale = (side * mark) / 40;
  const at = 256 - 24 * scale;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${gradient}<rect x="${pad}" y="${pad}" width="${side}" height="${side}" rx="${side * radius}" fill="url(#g)"/><g transform="translate(${at} ${at}) scale(${scale})"><path d="${SHIELD}" fill="${WHITE}"/><path d="${PULSE}" fill="none" stroke="${BLUE}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g></svg>\n`;
}
const APP = tile({ mark: 0.68, radius: 0.22 });
const FULL = tile({ mark: 0.6, radius: 0 }); // iOS and macOS-style masks cut the corners themselves
const MASKABLE = tile({ mark: 0.48, radius: 0 }); // the inner 80 % circle is always visible
const MAC = tile({ mark: 0.66, radius: 0.22, pad: 50 });

// The sign of a role on the same emblem. The drawings are shared with components/brand/Logo.tsx.
const ROLES = JSON.parse(readFileSync(join(ROOT, 'web-admin/lib/role-badges.json'), 'utf8'));
const roleTile = ({ hex, d }, base = {}) =>
  tile({ mark: 0.68, radius: 0.22, ...base }).replace('</svg>', `<g transform="translate(${base.at ?? 292} ${base.at ?? 292}) scale(8.4)"><circle cx="12" cy="12" r="12.4" fill="${WHITE}"/><path d="${d}" fill="none" stroke="${hex}" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" transform="translate(2.2 2.2) scale(0.82)"/></g></svg>`);

const text = {
  'web-admin/public/icon.svg': APP,
  'web-admin/public/brand/app-icon.svg': APP,
  'mobile-app/web/icons/icon.svg': APP,
  'web-admin/public/brand/roles/default.svg': APP,
};
const png = [
  ['web-admin/public/icon-192.png', APP, 192],
  ['web-admin/public/brand/roles/default.png', APP, 192],
  ['web-admin/public/icon-512.png', APP, 512],
  ['web-admin/public/icon-maskable-512.png', MASKABLE, 512],
  ['web-admin/public/apple-touch-icon.png', FULL, 180],
  ['mobile-app/web/favicon.png', APP, 48],
  ['mobile-app/web/icons/Icon-192.png', APP, 192],
  ['mobile-app/web/icons/Icon-512.png', APP, 512],
  ['mobile-app/web/icons/Icon-maskable-192.png', MASKABLE, 192],
  ['mobile-app/web/icons/Icon-maskable-512.png', MASKABLE, 512],
  ['mobile-app/web/icons/apple-touch-icon.png', FULL, 180],
];
const RES = 'mobile-app/android/app/src/main/res';
for (const [role, badge] of Object.entries(ROLES)) {
  text[`web-admin/public/brand/roles/${role}.svg`] = roleTile(badge);
  for (const dir of ['web-admin/public/brand/roles', 'mobile-app/assets/roles', 'mobile-app/web/icons/roles']) png.push([`${dir}/${role}.png`, roleTile(badge), 192]);
  png.push([`${RES}/mipmap-xxhdpi/ic_role_${role}.png`, roleTile(badge), 144]);
  // The installed app shows the sign of the role. The same `id` keeps it one app, whoever signs in.
  for (const lang of ['', '-en']) {
    const general = JSON.parse(readFileSync(join(ROOT, `web-admin/public/manifest${lang}.webmanifest`), 'utf8'));
    const own = [
      { src: `/brand/roles/${role}.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `/brand/roles/${role}.svg`, sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ];
    const icons = [...own, ...general.icons.filter((i) => i.purpose === 'maskable')];
    text[`web-admin/public/brand/roles/${role}${lang}.webmanifest`] = `${JSON.stringify({ ...general, icons }, null, 2)}\n`;
  }
}
for (const [name, size] of Object.entries({ mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  png.push([`${RES}/mipmap-${name}/ic_launcher.png`, APP, size], [`${RES}/mipmap-${name}/ic_launcher_round.png`, tile({ mark: 0.58, radius: 0.5 }), size]);
}
// Apple names its files after the size: Icon-App-20x20@3x.png is 60 pixels.
const IOS = 'mobile-app/ios/Runner/Assets.xcassets';
for (const file of readdirSync(join(ROOT, IOS, 'AppIcon.appiconset'))) {
  const m = /^Icon-App-([\d.]+)x[\d.]+@(\d)x\.png$/.exec(file);
  if (m) png.push([`${IOS}/AppIcon.appiconset/${file}`, FULL, Math.round(Number(m[1]) * Number(m[2])), true]);
}
for (const [name, size] of [['LaunchImage.png', 168], ['LaunchImage@2x.png', 336], ['LaunchImage@3x.png', 504]]) png.push([`${IOS}/LaunchImage.imageset/${name}`, APP, size]);
const MACOS = 'mobile-app/macos/Runner/Assets.xcassets/AppIcon.appiconset';
for (const size of [16, 32, 64, 128, 256, 512, 1024]) png.push([`${MACOS}/app_icon_${size}.png`, size < 64 ? APP : MAC, size]);

/** Android draws these itself, sharp at every size. The adaptive icon is 108 units wide and shows the inner 66. */
const vector = (size, box, body) => `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/build-icons.mjs -->
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="${size}dp" android:height="${size}dp" android:viewportWidth="${box}" android:viewportHeight="${box}">
${body}
</vector>
`;
const fill = (d, color) => `        <path android:pathData="${d}" android:fillColor="${color}" />`;
const line = (d, color, width) => `        <path android:pathData="${d}" android:strokeColor="${color}" android:strokeWidth="${width}" android:strokeLineCap="round" android:strokeLineJoin="round" />`;
const centred = (box, scale, body) => `    <group android:translateX="${box / 2 - 24 * scale}" android:translateY="${box / 2 - 24 * scale}" android:scaleX="${scale}" android:scaleY="${scale}">\n${body}\n    </group>`;
const emblem = `${fill(SHIELD, WHITE)}\n${line(PULSE, BLUE, 3)}`;
const outline = `${line(SHIELD, WHITE, 3.5)}\n${line(PULSE, WHITE, 3.5)}`;
Object.assign(text, {
  [`${RES}/drawable/ic_launcher_foreground.xml`]: vector(108, 108, centred(108, 1.3, emblem)),
  [`${RES}/drawable/ic_launcher_monochrome.xml`]: vector(108, 108, centred(108, 1.3, outline)),
  [`${RES}/drawable/ic_launcher_background.xml`]: `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/build-icons.mjs -->
<shape xmlns:android="http://schemas.android.com/apk/res/android">
    <gradient android:angle="315" android:startColor="${BLUE}" android:endColor="${CYAN}" />
</shape>
`,
  // The small picture in the status bar: Android uses only its outline and paints it itself.
  [`${RES}/drawable/ic_notification.xml`]: vector(24, 48, `    <group>\n${outline}\n    </group>`),
  [`${RES}/drawable/ic_splash.xml`]: vector(160, 160, centred(160, 2.2, `${fill(SHIELD, BLUE)}\n${line(PULSE, WHITE, 3)}`)),
  ...Object.fromEntries(
    ['ic_launcher', 'ic_launcher_round'].map((n) => [
      `${RES}/mipmap-anydpi-v26/${n}.xml`,
      `<?xml version="1.0" encoding="utf-8"?>
<!-- Made by scripts/build-icons.mjs -->
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
    <monochrome android:drawable="@drawable/ic_launcher_monochrome" />
</adaptive-icon>
`,
    ]),
  ),
});

// One launcher picture per role, for the activity-alias entries of AndroidManifest.xml.
for (const [role, { hex, d }] of Object.entries(ROLES)) {
  const sign = `    <group android:translateX="61" android:translateY="61" android:scaleX="0.95" android:scaleY="0.95">
        <path android:pathData="M0 12a12 12 0 1 0 24 0a12 12 0 1 0 -24 0" android:fillColor="${WHITE}" />
        <group android:translateX="2.2" android:translateY="2.2" android:scaleX="0.82" android:scaleY="0.82">
    ${line(d, hex, 2.3)}
        </group>
    </group>`;
  text[`${RES}/drawable/ic_role_${role}_foreground.xml`] = vector(108, 108, `${centred(108, 1.2, emblem)}\n${sign}`);
  text[`${RES}/mipmap-anydpi-v26/ic_role_${role}.xml`] = text[`${RES}/mipmap-anydpi-v26/ic_launcher.xml`].replace('@drawable/ic_launcher_foreground', `@drawable/ic_role_${role}_foreground`);
}

const save = (path, data) => {
  mkdirSync(dirname(join(ROOT, path)), { recursive: true });
  writeFileSync(join(ROOT, path), data);
};
for (const [path, data] of Object.entries(text)) save(path, data);

const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL ?? 'chrome' });
const page = await browser.newPage();
async function draw(svg, size, opaque = false) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  return page.screenshot({ omitBackground: !opaque });
}
for (const [path, svg, size, opaque] of png) save(path, await draw(svg, size, opaque));

/** An .ico file is a small table of contents followed by ordinary PNG files. */
async function ico(sizes) {
  const images = [];
  for (const size of sizes) images.push(await draw(APP, size));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size % 256, at);
    head.writeUInt8(size % 256, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(images[i].length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  return Buffer.concat([head, ...images]);
}
save('web-admin/public/favicon.ico', await ico([16, 32, 48]));
save('mobile-app/windows/runner/resources/app_icon.ico', await ico([16, 32, 48, 256]));

await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<html lang="ar" dir="rtl"><style>
  body{margin:0;width:1200px;height:630px;display:flex;align-items:center;justify-content:center;gap:70px;color:${WHITE};font-family:Cairo,"Segoe UI",Tahoma,sans-serif;
  background:radial-gradient(700px 500px at 85% 10%,${BLUE}88,transparent 70%),radial-gradient(600px 500px at 10% 95%,${CYAN}66,transparent 70%),${DARK}}
  svg{width:270px} h1{font-size:74px;margin:0;line-height:1.25} p{font-size:38px;margin:14px 0 0;opacity:.85}</style>
  ${APP}<div><h1>نظام الرعاية<br>الصحية الذكي</h1><p dir="ltr" style="text-align:right">Smart Healthcare System</p></div></html>`);
const og = await page.screenshot();
save('web-admin/public/og.png', og);
save('mobile-app/web/og.png', og);
await browser.close();
console.log(`${png.length + 4} pictures, ${Object.keys(text).length} drawings. Background ${DARK}; manifest reads it from ${JSON.parse(readFileSync(join(ROOT, 'web-admin/public/manifest.webmanifest'), 'utf8')).theme_color}.`);
