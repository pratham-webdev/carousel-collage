# Working on this project

- **Web guidance:** before changing HTML, CSS or browser code, look the topic up in Google's Modern Web Guidance and follow it: `npx -y modern-web-guidance@latest search "<2 to 5 words>"`, then `npx -y modern-web-guidance@latest retrieve "<id>"`.
- **Browsers:** Chrome on Android first, then desktop browsers. iOS is out of scope.
- **Design:** show a sketch and get an OK before changing how something looks.
- **Reports:** Markdown is enough for reports and audits. Use a Claude artifact when pictures or layout matter. Never send an HTML file.
- **Checks:** `npm run typecheck`, `npx vitest run` (needs Node 26), `npm run build`, `npm run size`.
- **Text and sizes:** `rem` for text, `min-height` on boxes with text, `dvh` for full-screen heights.
