# How to make your group's page (no programming needed)

*Prose: CC-BY-4.0.*

Your group can have its own page on the regional site. It shows your meeting, links back to your area and region, and picks up regional news and flyers on its own. You fill in **one file**. A robot on GitHub checks it and builds the page.

## What you need

- A GitHub account that the group's Web Servant has given access to the project (ask them).
- Your group conscience's OK for the details you publish.

## Steps

1. **Copy the example.** On github.com, open `apps/group-bootstrapper/examples/bottom-line-club-101.v2.json`, copy everything, and create a new file `forks/<your-group-name>/group.json` (lowercase, dashes instead of spaces) with the pasted text. Set `"slug"` inside the file to the same `<your-group-name>`. Tip: ask the Web Servant to do this step the first time.
2. **Change only the text between quotes.** Your group name, area, venue name, day, time, open or closed, in person, online or both. Anything you are not sure about: leave it as `[VERIFY]`. It will show as "not confirmed" and never be guessed.
3. **Leave out people.** There is no place for anyone's name, phone or email, by design. Use the group's service email or website only. The checks will stop the page if they find a name, phone number, email, shop, donation or treatment link.
4. **Save on a new branch** ("Propose changes").
5. **Press one button** (it appears under Actions once the project's main branch has the "Rebuild pages" workflow; until then, ask the Web Servant to run `npm run build`): Actions → **Rebuild pages** → Run workflow → pick your branch → Run. Green means your page was built and every safety check passed. Red means a check found something; the message says what. Fix it and press the button again.
6. **Ask for review.** Open a pull request. A second trusted servant approves it.

## What the page will show

Your meeting day and time, venue, in person or online, "What to expect at your first meeting", "No dues or fees", an "Add to calendar" button, and regional news. Nothing about members.

## Before it goes public

The regional service body decides when the site leaves beta. Until then every page tells search engines not to list it.
