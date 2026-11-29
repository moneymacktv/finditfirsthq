# Adding TikTok videos to the site

Open `videos.json` and add the video's full TikTok link (the `tiktok.com/@finditfirsthq/video/...` one, not a short `vm.tiktok.com` link). Newest first:

```json
[
  {"url": "https://www.tiktok.com/@finditfirsthq/video/1234567890123456789", "title": "Butter squishy slow-rise test", "product": "slow-rising-butter-squishy-fidget-toy"},
  "https://www.tiktok.com/@finditfirsthq/video/9876543210987654321"
]
```

`title` and `product` (the product page's folder name) are optional. The first 4 videos loop along the home page edges on wide screens and show as a swipe strip on phones; all of them show on the Videos tab. With an empty list the edges stay hidden and the Videos tab shows a "first videos dropping soon" card.
