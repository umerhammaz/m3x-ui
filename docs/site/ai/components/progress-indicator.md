# Progress Indicator (`progress-indicator`)

> Material 3 Expressive linear and circular progress indicators supporting determinate, indeterminate, and animated sinusoidal wavy tracks with a 4px track-indicator gap and end stop dot.

- **Category:** Feedback and Notifications
- **Runtime:** Interactive (CSS + JS)
- **CDN CSS:** `https://m3x.umer.ai/cdn/v1/components/progress-indicator.min.css`
- **CDN JS:** `https://m3x.umer.ai/cdn/v1/components/progress-indicator.min.js`
- **CLI Install:** `npx m3x add progress-indicator --registry https://m3x.umer.ai/registry`
- **Core Dependencies:** `m3x.js`

## When to Use

- **Use when:** Showing measurable completion percentage (`aria-valuenow="0..100"`) or sustained linear/circular progress (`--circular`, `--wavy`, `--indeterminate`) for uploads, downloads, or multi-step completion.
- **Avoid when:** Playful short indeterminate loading states under 5 seconds where expressive polygon morphing fits better (`loading-indicator`).
- **Alternatives:** `loading-indicator`, `banner`
- **Pairs well with:** `card`, `button`, `dialog`, `snackbar`

## Placement & Sizing

- **Allowed Regions:** `page-header`, `main-content`, `overlay`
- **Forbidden Regions:** `app-bar-search`, `nav-footer`, `account-menu`
- **Sizing:** Linear 4–10px bar spanning container width; circular 40–48px indicator.
- **Anti-Patterns:** Use loading-indicator for unmeasured waits <5s; use progress-indicator for measurable 0–100% progress.

## CSS Classes

- **Root / Containers:** `.m3-progress`
- **Modifiers:** `.m3-progress--circular`, `.m3-progress--complete`, `.m3-progress--indeterminate`, `.m3-progress--wavy`, `.m3-progress--zero`
- **Elements:** `.m3-progress__active`, `.m3-progress__active-secondary`, `.m3-progress__circle-active`, `.m3-progress__circle-track`, `.m3-progress__circle-wavy`, `.m3-progress__circular`, `.m3-progress__linear`, `.m3-progress__stop`, `.m3-progress__track`, `.m3-progress__wave-path`, `.m3-progress__wave-svg`

## Attributes (`data-m3-*` & `data-*`)

- **`data-m3-*`:** `data-m3-progress-delta`, `data-m3-progress-output`, `data-m3-progress-target`, `data-m3-progress-toggle`, `data-m3-progress-value`

## JavaScript API & Events

- **Exports:** `createProgressIndicator(el, options = {})`, `initProgressIndicator(root = document)`
- **Instance Lookup:** `M3X.getInstance(el, 'progress-indicator')`
- **Controller Methods / Props:** `el`, `setValue()`, `getValue()`, `setIndeterminate()`, `setWavy()`, `destroy()`
- **Custom Events:** Native DOM events (`change`, `input`, `click`)

## Minimal Working HTML

```html
<!-- Linear Wavy Determinate Progress Indicator (Material 3 Expressive) -->
<div
  class="m3-progress m3-progress--wavy"
  role="progressbar"
  aria-label="Upload progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow="65"
>
  <div class="m3-progress__linear" aria-hidden="true">
    <div class="m3-progress__active">
      <svg class="m3-progress__wave-svg" viewBox="0 0 1680 12" width="1680" height="12">
        <path class="m3-progress__wave-path" d="M 0 6 C 8.49 1.73, 11.51 1.73, 20.00 6 C 28.49 10.27, 31.51 10.27, 40.00 6 C 48.49 1.73, 51.51 1.73, 60.00 6 C 68.49 10.27, 71.51 10.27, 80.00 6 C 88.49 1.73, 91.51 1.73, 100.00 6 C 108.49 10.27, 111.51 10.27, 120.00 6 C 128.49 1.73, 131.51 1.73, 140.00 6 C 148.49 10.27, 151.51 10.27, 160.00 6 C 168.49 1.73, 171.51 1.73, 180.00 6 C 188.49 10.27, 191.51 10.27, 200.00 6 C 208.49 1.73, 211.51 1.73, 220.00 6 C 228.49 10.27, 231.51 10.27, 240.00 6 C 248.49 1.73, 251.51 1.73, 260.00 6 C 268.49 10.27, 271.51 10.27, 280.00 6 C 288.49 1.73, 291.51 1.73, 300.00 6 C 308.49 10.27, 311.51 10.27, 320.00 6 C 328.49 1.73, 331.51 1.73, 340.00 6 C 348.49 10.27, 351.51 10.27, 360.00 6 C 368.49 1.73, 371.51 1.73, 380.00 6 C 388.49 10.27, 391.51 10.27, 400.00 6 C 408.49 1.73, 411.51 1.73, 420.00 6 C 428.49 10.27, 431.51 10.27, 440.00 6 C 448.49 1.73, 451.51 1.73, 460.00 6 C 468.49 10.27, 471.51 10.27, 480.00 6 C 488.49 1.73, 491.51 1.73, 500.00 6 C 508.49 10.27, 511.51 10.27, 520.00 6 C 528.49 1.73, 531.51 1.73, 540.00 6 C 548.49 10.27, 551.51 10.27, 560.00 6 C 568.49 1.73, 571.51 1.73, 580.00 6 C 588.49 10.27, 591.51 10.27, 600.00 6 C 608.49 1.73, 611.51 1.73, 620.00 6 C 628.49 10.27, 631.51 10.27, 640.00 6 C 648.49 1.73, 651.51 1.73, 660.00 6 C 668.49 10.27, 671.51 10.27, 680.00 6 C 688.49 1.73, 691.51 1.73, 700.00 6 C 708.49 10.27, 711.51 10.27, 720.00 6 C 728.49 1.73, 731.51 1.73, 740.00 6 C 748.49 10.27, 751.51 10.27, 760.00 6 C 768.49 1.73, 771.51 1.73, 780.00 6 C 788.49 10.27, 791.51 10.27, 800.00 6 C 808.49 1.73, 811.51 1.73, 820.00 6 C 828.49 10.27, 831.51 10.27, 840.00 6 C 848.49 1.73, 851.51 1.73, 860.00 6 C 868.49 10.27, 871.51 10.27, 880.00 6 C 888.49 1.73, 891.51 1.73, 900.00 6 C 908.49 10.27, 911.51 10.27, 920.00 6 C 928.49 1.73, 931.51 1.73, 940.00 6 C 948.49 10.27, 951.51 10.27, 960.00 6 C 968.49 1.73, 971.51 1.73, 980.00 6 C 988.49 10.27, 991.51 10.27, 1000.00 6 C 1008.49 1.73, 1011.51 1.73, 1020.00 6 C 1028.49 10.27, 1031.51 10.27, 1040.00 6 C 1048.49 1.73, 1051.51 1.73, 1060.00 6 C 1068.49 10.27, 1071.51 10.27, 1080.00 6 C 1088.49 1.73, 1091.51 1.73, 1100.00 6 C 1108.49 10.27, 1111.51 10.27, 1120.00 6 C 1128.49 1.73, 1131.51 1.73, 1140.00 6 C 1148.49 10.27, 1151.51 10.27, 1160.00 6 C 1168.49 1.73, 1171.51 1.73, 1180.00 6 C 1188.49 10.27, 1191.51 10.27, 1200.00 6 C 1208.49 1.73, 1211.51 1.73, 1220.00 6 C 1228.49 10.27, 1231.51 10.27, 1240.00 6 C 1248.49 1.73, 1251.51 1.73, 1260.00 6 C 1268.49 10.27, 1271.51 10.27, 1280.00 6 C 1288.49 1.73, 1291.51 1.73, 1300.00 6 C 1308.49 10.27, 1311.51 10.27, 1320.00 6 C 1328.49 1.73, 1331.51 1.73, 1340.00 6 C 1348.49 10.27, 1351.51 10.27, 1360.00 6 C 1368.49 1.73, 1371.51 1.73, 1380.00 6 C 1388.49 10.27, 1391.51 10.27, 1400.00 6 C 1408.49 1.73, 1411.51 1.73, 1420.00 6 C 1428.49 10.27, 1431.51 10.27, 1440.00 6 C 1448.49 1.73, 1451.51 1.73, 1460.00 6 C 1468.49 10.27, 1471.51 10.27, 1480.00 6 C 1488.49 1.73, 1491.51 1.73, 1500.00 6 C 1508.49 10.27, 1511.51 10.27, 1520.00 6 C 1528.49 1.73, 1531.51 1.73, 1540.00 6 C 1548.49 10.27, 1551.51 10.27, 1560.00 6 C 1568.49 1.73, 1571.51 1.73, 1580.00 6 C 1588.49 10.27, 1591.51 10.27, 1600.00 6 C 1608.49 1.73, 1611.51 1.73, 1620.00 6 C 1628.49 10.27, 1631.51 10.27, 1640.00 6 C 1648.49 1.73, 1651.51 1.73, 1660.00 6 C 1668.49 10.27, 1671.51 10.27, 1680.00 6" />
      </svg>
    </div>
    <div class="m3-progress__active-secondary"></div>
    <div class="m3-progress__track">
      <span class="m3-progress__stop"></span>
    </div>
  </div>
</div>

<!-- Circular Wavy Determinate Progress Indicator -->
<div
  class="m3-progress m3-progress--circular m3-progress--wavy"
  role="progressbar"
  aria-label="Sync progress"
  aria-valuemin="0"
  aria-valuemax="100"
  aria-valuenow="72"
>
  <svg class="m3-progress__circular" viewBox="0 0 48 48" aria-hidden="true">
    <circle class="m3-progress__circle-track" cx="24" cy="24" r="20" />
    <circle class="m3-progress__circle-active" cx="24" cy="24" r="20" />
    <path class="m3-progress__circle-wavy" d="M24.0 5.6C24.4 5.4 25.6 5.1 26.5 4.8C27.4 4.5 28.4 3.7 29.4 3.6C30.3 3.5 31.4 3.7 32.1 4.1C32.9 4.6 33.4 5.7 33.9 6.5C34.4 7.4 34.7 8.5 35.2 9.1C35.8 9.8 36.4 10.2 37.2 10.6C38.0 10.9 39.2 11.0 40.1 11.4C41.0 11.8 42.0 12.3 42.5 13.0C43.0 13.7 43.1 14.8 43.1 15.8C43.0 16.7 42.5 17.8 42.3 18.8C42.2 19.7 42.1 20.4 42.3 21.3C42.5 22.1 43.2 22.8 43.7 23.6C44.2 24.5 45.0 25.4 45.2 26.3C45.3 27.2 45.2 28.2 44.7 29.0C44.2 29.8 43.2 30.5 42.4 31.1C41.7 31.7 40.7 32.1 40.3 32.8C39.8 33.5 39.6 34.3 39.4 35.2C39.3 36.1 39.4 37.3 39.1 38.2C38.8 39.2 38.4 40.2 37.6 40.7C36.9 41.2 35.8 41.3 34.8 41.4C33.8 41.4 32.7 41.1 31.8 41.1C30.9 41.2 30.2 41.3 29.5 41.8C28.7 42.2 28.1 43.2 27.4 43.8C26.6 44.4 25.7 45.2 24.8 45.4C24.0 45.6 23.0 45.4 22.1 45.0C21.3 44.6 20.5 43.5 19.8 42.9C19.1 42.3 18.5 41.6 17.7 41.3C16.9 41.1 16.0 41.2 15.1 41.2C14.1 41.2 12.9 41.5 12.0 41.3C11.1 41.1 10.1 40.6 9.6 39.9C9.0 39.2 8.9 38.0 8.7 37.0C8.5 36.1 8.7 35.0 8.4 34.1C8.1 33.3 7.7 32.8 7.0 32.1C6.4 31.5 5.3 31.1 4.6 30.4C3.9 29.7 3.1 28.4 2.8 28.0" />
  </svg>
</div>
```

## Accessibility

- **Roles:** progressbar
- **ARIA:** role="progressbar" with aria-valuemin="0" and aria-valuemax="100"; aria-valuenow updated dynamically on determinate instances and omitted when indeterminate; aria-label or aria-labelledby required to identify the background operation; Visual SVG tracks marked aria-hidden="true"
- **Notes:** Reduced motion: Stops linear wave translation, circular wave phase motion, and indeterminate shuttle/rotation, presenting a calm static track.

## Design Tokens Used

`--md-sys-color-primary`, `--md-sys-color-secondary-container`, `--md-sys-shape-corner-full`, `--md-sys-motion-easing-default-effects`, `--md-sys-motion-duration-default-effects`
