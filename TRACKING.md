# Counting visits and Amazon clicks

Put the GoatCounter site code (the `CODE` in `CODE.goatcounter.com`) in `track.json`. Empty means nothing is counted.

- Each page's visits are listed by where the visitor came from. Each Amazon click is a `buy-SOURCE-PRODUCT` line.
- The source comes from the referring site. Apps don't always pass it on, and those visits show as `direct`. Adding `?from=name` to a link sets it for certain.
- Orders and earnings are only in Amazon's own reports. Amazon doesn't say who bought or where they live.
- Never change the Amazon tag per visitor: Amazon's Associates policies (Participation Requirements 2(b)) forbid it.

New product pages need `<script src="../track.js" defer></script>` before `</body>`.
