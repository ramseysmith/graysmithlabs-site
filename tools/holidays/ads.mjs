// The AdSense head tag for pages that carry ads (holiday and countdown pages), read
// from tools/holidays/ads.json so one switch turns ads on or off everywhere.
// App, tool and studio pages never carry ads: their job is the App Store tap.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const ADS = (() => {
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(HERE, "ads.json"), "utf8"));
    return /^ca-pub-\d{10,20}$/.test(cfg.publisherId ?? "") ? cfg : null;
  } catch {
    return null;
  }
})();

export const ADS_HEAD = ADS?.enabled
  ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADS.publisherId}" crossorigin="anonymous"></script>\n`
  : "";
