# Phase 5 drafts (nothing here is published)

| File | Step |
|---|---|
| `download-page.md` | 5.1 one download page |
| `search-pages/*.md` | 5.2 four search pages |
| `gif-storyboard.md` | 5.3 60-second GIF (shot list; you record it) |
| `winget/`, `scoop/` | 5.4 manifests only, no pull request |
| `../../../README.md` | 5.5 README as a sales page |

## Decisions I made, and one thing to check

- **Upstream credit line.** The plan asks for it on the page, the README's first line and About, but you later told me to remove credit lines. I followed the later instruction. The MIT notice stays in `LICENSE`, which is what the license requires. To bring the credit back, add this as the first line of the README and the download page:
  `Built on skills-manager by Tianliang Zhang (MIT).`
- **Screenshot.** `assets/screenshots/insights.png` is a capture of your own library (plugin names such as hostinger and instagram, your presets). Retake it with a demo library before you push. The file is not committed.
- **Numbers.** Every figure in the drafts comes from `docs/launch-prep/INSIGHTS-VERIFICATION.md`. The 1,536 character limit and the roughly 10k-token listing budget were measured on `claude-sonnet-5-5`. The budget depends on the model, so the pages say "about".
- **Download size and version** are 1.55.0 and 13.6 MiB (Windows installer). Update them from the real release.
