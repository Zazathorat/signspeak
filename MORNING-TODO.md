# Morning notes (SignSpeak)

Everything is pushed and live: https://signspeak-flame.vercel.app (repo https://github.com/Zazathorat/signspeak). Pushes to `main` auto-deploy on Vercel.

## Worth 5 minutes of your time
1. **Try it with your real webcam.** Every automated check used the sample photos, because the testing browsers have no camera. Open the site, click *Start camera*, allow access and spell a word. If letters are typed too fast or too slow, tune `holdMs`, `repeatMs` and `spaceMs` in `src/lib/smoother.ts`.
2. **Record a real webcam GIF** for LinkedIn if you can. `docs/demo.gif` was recorded from the `/#demo=HI,BY` deep link, which runs sample photos through the real pipeline. A clip of *you* signing is more convincing in a post.
3. **Read `LINKEDIN_POST.md`** and post it yourself (nothing was posted).

## Judgment calls I made
- **Datasets:** I used only permissively licensed data: EitanG98/asl_letters (Unlicense) and sid220/asl-now-fingerspelling (MIT). I skipped the popular Kaggle "ASL Alphabet" set because it needs a login and is GPL-2.0.
- **Glass cards have no `backdrop-filter` blur.** It dropped frames on the metrics page (it re-blurs the animated aurora behind every card each frame), so the cards use a translucent gradient instead.
- **Commit identity:** commits use your GitHub no-reply address, not your personal email.
- **Tools:** Node, Git and the GitHub CLI were installed as portable copies in `C:\Users\sangs\tools` (no admin rights, nothing added to the system PATH). Delete that folder whenever you like, or install them properly.
- **Vercel domain** is `signspeak-flame.vercel.app` (Vercel picked it because `signspeak.vercel.app` was taken). You can add a custom domain in the Vercel dashboard.
