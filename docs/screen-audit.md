# Screen audit

The notes screen is the model: the photo stays put, one primary action sits in the thumb zone, and the words sound like a photographer next to you. This is every other screen, what was wrong, and what changed.

## Welcome

**Today.** A black splash with a logo, three pulsing dots, and Skip. It waits about a second, then the home screen. That is an extra screen before any photo.

**Wrong.** It does not look like the rest of the app. A new person can be stuck on a brand screen. There is no optional question, and the old typed “what did you want” flow is not on screen at all.

**Changed.** The splash is gone. The app opens on home. The first time only, home asks how plain the words should be. Skip, or pick a level, and it does not ask again. The intent question stays on an improve note (“Did you want it this way?”), not as a gate. Try sample, then one photo, is two taps to notes.

## Home

**Today.** “Show a photo you took.” Choose photo is the full-width button. Take photo and Try sample sit beside it. The ground is the calm tint. No photo, because there is not one yet.

**Wrong.** A bad file had nowhere clear to say what failed. The level control lived only inside settings.

**Changed.** Same layout and type. Choose photo stays the one primary action. A bad file is a plain line above the buttons, with the same three actions. The first-visit level question sits above them and can be skipped.

## Sample picker

**Today.** A bottom sheet. Eight photos in a grid, each with a name. Close returns home.

**Wrong.** The help line sounded like a product (“how Blikra reads it”). Otherwise the photos were already the content.

**Changed.** Same sheet, same grid. The help line now says these are examples and the notes are already saved. Tap a photo and the notes open on that photo. Close is still the way back.

## Looking at a photo

**Today.** The photo is on screen, a pale bar sweeps over it, and a line says “Looking at your photo…”. Samples wait almost two seconds even though the notes are already on the phone.

**Wrong.** The sweep moves on its own. The sample wait is a fake delay, so the photo seems to pause before the dots.

**Changed.** The photo stays in the same place, a little dimmer, with only the line. No sweep and no spinner. A sample opens its notes on that same photo immediately. A real photo keeps that frame until the notes arrive.

## Errors

**Today.** Every failure used one line, “I can’t look at this photo right now.”, and one button, Try sample. The photo, if any, stayed up.

**Wrong.** A missing connection, a file that is not a photo, and a service that is down are different problems. One line did not say what to do.

**Changed.** A bad file stays on home and says to choose a different photo. No connection says to check it and try again. A service that does not answer says to try again in a moment, or use a sample. When the photo is already up, Try again and Try sample are both there.

## Past photos

**Today.** A list of rows: a small thumbnail, a date, and a sentence.

**Wrong.** The photo was not the hero. The row was a form list.

**Changed.** A two-column grid of the photos. The name or date sits under each one. Tap a photo to open its notes. Close returns to where you were. If there are none: “No photos yet. Choose a photo to start.”

## About you

**Today.** A form: a strength line, a habit checkbox, two empty text boxes, and Save. Choices marked “on purpose” were joined into one cramped line.

**Wrong.** It asked you to fill a profile instead of saying what had been noticed. There was no clear way to wipe that.

**Changed.** Plain sentences. The centre habit, if it is on. Each “on purpose” note as its own line. If there is nothing yet, one line says so. “Clear what I noticed” wipes those notes and turns the habit off. Close goes back.

## Menu

**Today.** Past photos, See profile, Open settings. Settings mixed reading aloud, word level, place, clear samples, and delete.

**Wrong.** “How I see you” and “Open settings” did not say what you would find. Place and delete were easy to miss in the pile. The old second shoot-notes sheet was still in the code and unused.

**Changed.** The menu is Past photos, About you, and Privacy. Privacy holds read-aloud, how plain the words are, the place opt-in, clear samples, and delete. Delete asks you to confirm, with Cancel back to that page. Every sheet has Close.

## Place, once

**Today.** If a photo had a saved place, the app set an old step that the notes screen never showed. The only control was a checkbox in settings.

**Wrong.** The question never appeared, so the opt-in was easy to miss and easy to ask forever in the unused flow.

**Changed.** The first time a photo has a place saved, a sheet asks once: use it only to talk about the light, or not now. Either answer is remembered. Privacy still has the switch. The place is never named.

## Shoot notes

**Today.** After the last note, Next time opens the steps on the same photo. Save notes stores them. Previous goes back to the last note. Close leaves.

**Wrong.** “Saved.” did not say where. The steps were already in the new voice.

**Changed.** Same sheet on the same photo. Save notes stays the primary button in the thumb zone. After saving, the line is “Saved on this phone.” Previous and Close both remain.
