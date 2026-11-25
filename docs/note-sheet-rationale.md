# Note sheet: which controls earn a place

The job of the sheet is to say what the note is about, why, what you can do, and where to go next. The photo, the numbered dots, and the back button stay on screen the whole time. Anything the sheet repeats is removed.

## Close (✕)

**Need.** Leave the note and see the photo.

**Already covered.** Tapping the photo is a single tap, not a path gesture. Swiping the sheet down does the same thing. The header back button and the Escape key do it too.

**Decision.** Remove the button. WCAG 2.5.1 asks for a simple pointer alternative to a swipe. The tap on the photo is that alternative, so a second close control inside the sheet is redundant. The header back button remains the persistent button for anyone who does not tap the photo.

## Previous

**Need.** Open the note before this one.

**Already covered.** Each note is a numbered dot on the photo, and those dots stay tappable while the sheet is open. A dot jumps to any note, not only the previous one. Swiping the sheet right also moves back one note. The dots are the simple pointer control for that swipe.

**Decision.** Remove the button. A disabled Previous on note 1 was using space without offering a new action.

## Next note / Next time

**Need.** A clear next step, in order, without hunting for a dot.

**Already covered.** The dots can jump, but they do not say “continue”. Swiping the sheet left moves forward, and that swipe needs a simple pointer control.

**Decision.** Keep. One filled primary button. On the last note it reads Next time and opens the shoot notes.

## Show me

**Need.** Open the crop or thirds tool for this note.

**Already covered.** Nothing else opens that tool. The dots only switch notes.

**Decision.** Keep, as a quiet text button, and only on a note that has a tool.

## I did this on purpose

**Need.** Tell the app this was a choice, so About you can remember it.

**Already covered.** Nothing else writes that choice. Not tapping is the “no”. There is no No button and no question block.

**Decision.** Keep, as a quiet text button, on improve notes. After a tap the same control becomes “Marked as your choice · Undo”. Undo removes the choice. No modal.

## Did you want it this way? / No / Yes

**Need.** The question was only there to collect the choice above.

**Already covered.** “I did this on purpose” is the yes. Silence is the no.

**Decision.** Remove the question and the No button.

## Pattern card

**Need.** Remind you of a habit.

**Already covered.** The same sentence is in About you, and it now appears once on the Next time sheet when this photo has that habit.

**Decision.** Remove it from the note. It was pushing the title and body off the sheet.

## Swipes

**Need.** A faster way to move, for people who gesture.

**Already covered.** Left is Next note. Right is a dot. Down is a tap on the photo.

**Decision.** Keep the gestures. Do not add buttons for them.

## What a sheet holds

Top to bottom: the kind and position (“Try this · 2 of 3”), the title, the body, at most two quiet text actions, then one primary. The title and body are not in a scroller. The sheet height does not change.

| State | Controls | Why each one stays |
| --- | --- | --- |
| Works note | 1. Next note | The only next step. |
| Improve note, no tool | 2. I did this on purpose, Next note | Record a choice, then continue. |
| Improve note, with a tool | 3. Show me, I did this on purpose, Next note | Open the tool, record a choice, then continue. None of these three does the others' job. |
| After “on purpose” | Same count. The choice line is now Undo | Undo is the same control, not a new one. |
| Show me (the tool) | Done, plus the crop pad and Reset | Done is the only primary. The pad is the tool itself. Reset puts the frame back. |
| Next time | Save notes, plus Camera settings when a camera line exists | Save is the next step. Camera settings is the only way to read the camera facts. |
