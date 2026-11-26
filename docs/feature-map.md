# What Blikra kept from PhotoSensei

The app reads through `src/data/source.ts`. `DATA_MODE` in `src/data/mode.ts` is `"mock"` until a critique key is set. Change that one word to `"live"`. `?preview=1` forces demo data. `?live=1` forces the service. The menu switch "Demo data" does the same for this visit.

In demo mode a new photo gets preview notes made on this phone from the picture, and the screen says so. Those notes are kept out of "What I notice". The eight examples stay in their own group.

## Kept

| Feature | Where it lives | What it uses |
| --- | --- | --- |
| Demo data | The whole app, until `DATA_MODE` is `"live"` | A new photo gets preview notes from the picture. The eight examples stay in Past photos. A new photo's preview is labeled and left out of What I notice |
| Shot intent | After you choose or take a photo, before the notes | The chips and words you type, sent as `intent` |
| Larger text, higher contrast, reduce motion | Privacy | Your choice, or the system setting until you choose |
| Share notes or a card | Next time | The notes on this photo, and the photo itself for the card |
| Quiet score | Next time, behind "See the score" | This critique's overall score and the four scores |
| What I notice | Past photos | Your photos and the eight examples, in separate blocks. At most one change per pillar. No streak |
| Camera comparison | Camera settings | A close earlier photo of yours if you have one. Otherwise a labeled example, or the nearest lens if none is close |
| A short lesson | Next time | This critique's weak note and its first reshoot step |
| What you like, what you want to practice | About you | Chips and a note you save. The next critique receives them |
| Choose a few, then pick one | Home, "Choose a few" | The files you just picked. Only the one you choose is sent for notes |
| Viewfinder | Home, "Viewfinder" | The camera on this device, if it will open. Thirds grid, level when the device allows it, histogram from the live image. Take photo still opens the system camera |
| Genre | Under the notes list | `detectedGenre` already stored on the critique |
| Leading lines | Show me | Drawn only when that critique includes real line points. None of the eight samples have them, so the guide stays hidden |
| Shoot this again | Next time | The score and the fix from the photo you are leaving, then the new critique |

## Dropped

| Idea | Why it is not here |
| --- | --- |
| Community feed | Other people's photos are not part of this app |
| Badges and certificates | They are not a note about the photo |
| A five-tab bar | The photo and the small menu are the navigation |
| Marketing onboarding | The first screen already asks for a photo |
| An API key field in the browser | The key does not belong in the page |
| An on-device model toggle | There is no on-device model to switch |
| Streaks and score charts | Past photos speaks in sentences |
| A fake "previous best" photo | Comparison uses one of your real earlier shots, or it says nothing |
| A lesson library | The lesson is written from the critique in front of you |
| Leading lines drawn by the app | The engine does not send line points for the sample photos, and the app does not invent them |
