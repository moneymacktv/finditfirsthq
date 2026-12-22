# Seeing where buyers come from

`track.json` holds the settings:

- `goatcounter`: the site code of the GoatCounter account (the `CODE` in `CODE.goatcounter.com`). Empty means nothing is counted.
- `tags`: one Amazon tracking ID per platform, made in Associates Central under Manage Your Tracking IDs. Only enter IDs that exist there, or sales may earn nothing. Empty means the link keeps the tag from the product page.

Which address goes where:

| Platform | Link to use |
| --- | --- |
| TikTok bio | `/tiktok/` |
| Instagram bio | `/instagram/` |
| YouTube channel | `/youtube/` |
| Anywhere else | add `?from=name` to any page's address |

What the numbers mean:

- GoatCounter lists each page's visits, and one `buy-SOURCE-PRODUCT` line for each source and product with Amazon clicks.
- Amazon's Tracking ID report shows clicks, orders and earnings for each platform's ID. It only covers people who tapped Buy on the platform's own page. People who open the product page first are counted under the main tag.
- Amazon doesn't say who bought or where they live.

Each platform page has one fixed tag for every visitor. Don't change tags per visitor: Amazon's Associates policies (Participation Requirements 2(b)) forbid it.

New product pages need `<script src="../track.js" defer></script>` before `</body>`.
