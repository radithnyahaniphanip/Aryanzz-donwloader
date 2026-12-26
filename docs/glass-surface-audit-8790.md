# Glass UI paint audit following build 2.0.8790

## Source and rendered scope

At base cf3ecc18, inventory of canonical top-level public assets was 70 CSS files (67 linked in index.html), 14 HTML files and 89 JS files. The audit classified literal blue/teal paint candidates by RGB hue, saturation, and value, reviewed computed background/color/border/outline/gradient/shadow on visible UI across 45 main-route selections in Chromium at 393px, and separately checked the actual Home entry buttons for About, Help, and the guide dialog. Existing historical CSS can retain unrelated or overridden colors; the scoped final Glass chrome stylesheet is authoritative for the default palette.

Corrections include the actual nested editorial cards, step strips, guide modal chrome/search/selected rows/steps/footer/progress, notification pane/update actions, privacy metrics, history rows, Home install and FAQ cards, and route-specific nested controls. The independently served music maintenance, two privacy notices, three download guides, main guide and MP3 converter now have a matching warm default palette. The separate standalone tools site has its own CSS and functional browser tests.

## Intentional exclusions

Official third-party service marks and artwork; user-chosen themes, colors/palette controls, edited images, audio and video players, QR content/white scan backgrounds, semantic success/warning/error colors, and held Creator Studio / Shiro experiences are deliberately not mapped indiscriminately. No changes to provider entitlement, download authorization, account data, purchases, payments or maintenance-release gates are part of this palette change.

## Automated regression scope

The Chromium route fixture exercises actual Home entry buttons, About/Help, guide search/filter/selection/progress persistence, keyboard focus, notification/update pane, and 8 separately served public pages at 360 and 393 pixels, in addition to existing Home mode searches with fixtures, all 45 canonical route identities, all 100 Lab route selections, and 4 responsive viewport sizes. Existing standalone full suite covers 118 generated pages and 100 local Lab outputs including representative dynamic CSV/regex/media cases. Screens with unseen data or future optional provider outputs cannot be exhaustively verified, and there is no claim that every hardcoded blue literal is gone.
