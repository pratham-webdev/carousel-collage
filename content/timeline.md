# The timeline

> “If you're changing the UI, remember to sketch first”

A round is one set of sketches. “To merge” runs from my first message about it until it went live. Nothing had been committed for any sketch I turned down.

## 23 December

### “Why not tasteful line borders instead?”

The bars, [release 18](#/docs/changelog?at=release-18-three-bars-at-the-bottom). 7 rounds, 3 h 25 min to merge.

**Asked**

> “I don't like the position of export and more options, they're definitely in the very difficult to reach for the phone screen. That should have come up in the audit, can you come up with sketches to move them in the easy to reach region?”

**Round 1**

![The bottom of the screen now, and three ways to move Export and More down](docs/diary/bar-1.webp "900x488")

*Top left as it was, then three places for Export and More.*

> “We can do A, I'm thinking let's look at making the export an icon button instead like more options and that will save us space. Can you do an iteration?”

**Round 2**

![Export as a plain icon beside More, and as a filled blue button](docs/diary/bar-2.webp "900x248")

*Export as an icon, plain or filled.*

> “I like plain but let's do the plain in the selected blue color for the icon and build that”

> “Hmmm did we explore export as an option in the tool bar itself?…”

> “let's sketch both side by side, I'm a bit divided with our approach because the done is also on the same bar”

**Round 3**

![Export in the top row or in the row of tools](docs/diary/bar-3.webp "900x488")

*Export in the top row or in the tool row.*

> “…i feel like the dedicated panel should sit at the bottom for slides, more and export. The more should be called settings or config instead.…”

**Round 4**

![Three stacked bars, the bottom one holding Slides, Settings and Export](docs/diary/bar-4.webp "900x248")

*Three bars.*

> “I like the 3 layer sandwich but let's make the zoom and layers icon buttons that are right aligned, it will save space too. And I think we need a better color scheme for the sandwich”

**Round 5**

![Three bars in grey, black and tinted colour schemes](docs/diary/bar-5.webp "900x488")

*Colour schemes.*

> “Maybe if all the icon buttons are left aligned the let's give the right aligned done more of an identity with an icon”

**Round 6**

![The colour schemes again with a filled Done button on the right](docs/diary/bar-6.webp "900x488")

*The same, with a Done that has an icon.*

> “Why not tasteful line borders instead?”

**Round 7**

![Three bars on one surface divided by thin lines, light and dark](docs/diary/bar-7.webp "900x488")

*Thin lines.*

> “yes, build it with the inset lines but let's make done more subtle in colors, it's popping out way more than it needs to”

One picked sketch, the Export icon, was built and then replaced; release 18 is what stayed.

## 22 December

### Under the hood

- React and TypeScript on Vite, as an installable web app that works offline
- Konva for the canvas: one wide stage that pans like the carousel, and skips drawing what's off screen so it stays smooth
- Zustand with undo history: a whole gesture or slider drag is one step
- IndexedDB, so projects and photos stay on the device, with zip backup and restore
- A web worker that decodes and resizes photos without freezing the editor

It was about 6,000 lines of TypeScript at the 100-minute mark. It was about 9,000 at release 18, with 233 tests.

[See the parts and how they fit together](#/how-it-works).

### If you try this

**Write the plan down, then have it attacked.** The review sharpened the plan before any code existed, and the plan file kept later sessions on the same page.

**Ship in slices you can check.** Small milestones meant I could check each one before starting the next.

**Complain precisely.** “the keypad on the screen covers the canvas” got a precise fix. “Make mobile better” wouldn't have.

**Ask for different ideas, not different colours.** Sketches cost minutes. It took several rounds of them to work out that my problem was the menus, not the palette.

### “…the selection style doesn't fit the current vibe of the app”

What blue means, [release 16](#/docs/changelog?at=release-16-a-new-home-page-and-calmer-colours). 2 rounds, 54 min to merge.

**Round 1**

![The bottom tray now, all blue, and proposed, with a solid blue pill on the switched-on tool](docs/diary/blue-1.webp "1200x1318")

*Now, and the proposal: blue only for what is switched on.*

> “blue means one thing needs some rework, the selection style doesn't fit the current vibe of the app”

**Round 2**

![Four rows of the tray comparing ways to mark what is switched on: tinted pills, coloured icons, dots and boxes](docs/diary/blue-2.webp "900x1032")

*Top to bottom: as it was, then coloured icons, dots and boxes.*

> “color only is the way to go”

### Two agents, one audit

With everything working, I ran two agents over the whole app at once: one on how it looks, one on how it feels to use. Same loop as the plan. They attacked, I cut. I dropped their notes on very small phones, since I don't expect anyone to use one, and parked the ones on using the canvas with a screen reader. We did the rest.

The best finds weren't about looks. Peeking at a template left an empty project behind, and a quick reload could lose your last change. Neither happens now.

I still had to push back on the design. Claude's first sketch marked the open menu with a solid blue pill, and I said it “doesn't fit the current vibe of the app”. Three options later, “color only is the way to go”. The home page got the biggest change. It used to open with two big buttons, and now it opens with the templates themselves.

![The home page in two versions: two big buttons, labelled Before the audit, and a row of templates, labelled After](docs/story-audit.webp "1440x810")

### “…it's hard to tell when it rotates off the axis”

Things catch at level, with a buzz, [release 15](#/docs/changelog?at=release-15-things-catch-at-level).

### “…our designs are old and not with the times.”

The templates, [release 14](#/docs/changelog?at=release-14-twelve-new-templates). 1 round, 1 h 8 min to merge.

**Asked**

> “…can you task another agent to look into sketching other templates for 1-3 slides”

**Round 1**

![Nine sketched layouts, among them balloons, a speech bubble, a recipe and a trip line](docs/diary/tpl-1.webp "1200x1480")

*Nine new layouts.*

> “hmmm let's do some research on trending templates”

**Research**

> “I'd call it inspiration rather than copying”

> “…our designs are old and not with the times.”

> “let's redo all of our templates, start with 10”

**The templates went too**

Then I looked at the templates again. There were thirteen, mostly cream paper and grey boxes where your photos would go. My note was “our designs are old and not with the times”. So Claude went through what's trending and what other carousel apps offer, for inspiration rather than copying.

Then I said “let's redo all of our templates”, and all thirteen went. The twelve that replaced them are built around the photos: film reels, prints on a view, a year in review. The picker now shows them full, so you can see what you're getting. They also brought a film look, because I sent Claude a picture with one and said “we need that too”.

![Two phones showing the template picker: grey boxes on cream paper, labelled “old”, and layouts full of photos, labelled Redone](docs/story-templates.webp "1440x810")

One sheet of nine new layouts was left behind, with no app code committed for it. Release 14 replaced all thirteen old templates with twelve.

### “did we consider zooming into the canvas for nuanced designs?”

Zoom up to 300%, [release 13](#/docs/changelog?at=release-13-zoom-up-to-300).

### “…I think the cover needs to be more striking”

The cover, [release 12](#/docs/changelog?at=release-12-pictures-in-the-story). 2 rounds, 22 min to merge.

**Round 1**

![Three cover ideas: a large 4am, No ads around a phone, and No ads Just swipe](docs/diary/cover-1.webp "1400x273")

*A, B and C.*

> “let's combine A+B and include the app design in the phone screen”

**Round 2**

![The large 4am with No ads and the app inside a phone in front of it](docs/diary/cover-2.webp "900x506")

*A and B together.*

> “I like B's design so maybe we can keep just no ads and the app design inside the phone and 4am can stay in the title”

**Built**

![The words No and ads either side of a phone, on deep blue](docs/diary/cover-3.webp "900x506")

*The cover at the top of the diary.*

All of it was pictures; no app code changed.

### The right skill at the right time

A skill is a set of instructions Claude loads for one kind of work. It's tempting to switch them all on at the start. I used two, plus a few extra agents, and *when* I used them mattered more than which ones.

- **Before any code:** a second agent, to attack the plan.
- **Once the app worked:** the frontend design skill, to plan a new look.
- **After I'd used it on my phone:** the same skill again, to rework the menus.
- **When the guide showed an odd gap:** Google's Modern Web Guidance, to check the CSS.
- **Once it all worked:** two agents at once, to audit the design.

The design skill is the best example. The first time, I asked for “ultra modern and chic” and got the look I threw out the same day. The second time, I knew the problem was reaching the menus. It was the same skill with a better brief, and that's the design I kept.

So picking skills is part of the planning, and you have to be pragmatic about it. Certain skills only make sense at certain points, so you need to be intimately familiar with them. Nobody needs design advice while autosave is being built.

The other half is context management: balancing how much I need to remember against how much my AI tool does. It can only hold so much of a long conversation, and so can I. I kept the parts that needed me: why I was building this, what bugged me on the phone, and what to drop. The plan file kept the decisions and the milestones. Later, a short instructions file took over the rules I didn't want to repeat, like “show a sketch before changing how something looks”.

### What broke

It wasn't all smooth. The first time I opened the live link, I got a white page. Later I had another agent review the code, and it found worse: leave a project while photos were still importing, and they landed in the next project you opened. One damaged template could blank the whole app. The tests hadn't caught either, and neither had I. They're fixed now, and it's why a second pair of eyes is worth having, even when it's another agent.

Even the last update had one. The new home page looked great and took 4.1 seconds to show its main picture in the slow-phone test. That was over the speed budget I'd asked for in the plan, so the automatic check failed it. It took 2.4 seconds in the same test once Claude had fixed it. That one line, “keep performance in mind”, was still doing its job.

### “…they kinda took out the human element”

This story, [release 11](#/docs/changelog?at=release-11-standard-colours-and-a-colour-picker).

**Turned down**

> “Hmmm it was worthwhile to have the agents look at it but they kinda took out the human element”

> “Let's revert back and start again, let's take the reviewers opinions as directional rather than a must”

**Kept**

> “…there was a collaboration rather than just vibing all the way. The story needs to be about what's fun rather than a magic tool”

No sketches here. The reviewers' rewrite was set aside, and the story shipped in release 11.

### “…when downloading images, they have the same default name…”

New file names, and a round of fixes, [release 10](#/docs/changelog?at=release-10-new-file-names-and-a-round-of-fixes).

### “…remember to ask for design before implementation”

The app icon, [release 7](#/docs/changelog?at=release-7-a-guide-and-a-new-app-icon). 2 rounds, 1 h 9 min to merge.

**Built first**

![An icon showing one landscape split across two white slides on blue](docs/diary/icon-1.webp "320x320")

*Built without a sketch.*

> “Not sure about the new icon, can you propose some please and remember to ask for design before implementation”

**Round 1**

![Five icon ideas: peek, sliced circle, letter C, folded strip and cut paper](docs/diary/icon-2.webp "900x1043")

*Five ideas.*

> “I like the sliced circle, can we get a sliced C logo like version for checking”

**Round 2**

![The sliced circle and four sliced C versions, B1 to B4](docs/diary/icon-3.webp "900x1043")

*The circle opened into a C.*

> “B3 is good”

**Built**

![The final icon: a C cut into three slices in three blues](docs/diary/icon-4.webp "320x320")

*B3.*

Only the first icon had been built.

### The page you’re reading came from another app

This article was going to live only on LinkedIn. Then I remembered the Markdown reader in my to-do app, a project with nothing to do with photos. Why not put the guide and the story inside this app, the same way?

The first idea was to borrow that reader. The better one was to stop building it twice:

> “Let's build the parser to be reusable across all our projects so it's a drop in for any kind of documentation”

So the reader became [its own small package](https://github.com/pratham-webdev/carousel-collage/tree/main/packages/docs-reader). Give it Markdown files and it gives you a full screen with an outline, callouts, and light and dark themes. It takes on the colours of whatever app it sits in, and it knows nothing about carousels.

![The in-app guide on a phone, in the light and dark themes](docs/story-guide.webp "1440x810")

The next project can have its documentation built in from the start. The guide sits next to the code, so a new feature and the words that explain it can go out in the same update.

I didn't plan that. Things can come together even when they seem completely unconnected at the start.

## 21 December

### “aren't all of these just color swaps rather than alts?”

The look, [release 6](#/docs/changelog?at=release-6-light-and-dark-themes). 4 rounds, 59 min to merge.

**Asked**

> “…Let's come up with sketches and how can we optimize the UX and add a layer of photo editing on top…”

**Round 1**

![Three dark sketches with a champagne accent: an editor, a post preview and a text dial](docs/diary/look-1.webp "1069x732")

*A new editor, preview and text dial, from the set that also had photo editing.*

> “I'm still not sold on the UI update … Also not keen on the sketches here”

> “I agree with the direction, photo editing is best handled by the other tools. I didn't like the look itself, let's propose some alts and yes it is a bit of a pain point on the phone and doesn't flow that easily. It gets the job done but requires effort”

**Round 2**

![The same editor three times, in white and blue, plum and peach, and black and yellow](docs/diary/look-2.webp "1200x849")

*One layout in three colours.*

> “aren't all of these just color swaps rather than alts?”

**Round 3**

![Four sketches that edit in different ways: full screen, step by step, over the photo, and bottom panels](docs/diary/look-3.webp "1200x656")

*Different ways to edit: full screen, step by step, over the photo, bottom panels.*

> “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach, compared to what we have now I preferred the previous light label improvements”

> “let's use frontend design skill to reason this out as well”

**Round 4**

![The editor as it was, with every menu moved into a tray at the bottom, in dark and light](docs/diary/look-4.webp "1017x732")

*The live editor kept, the menus moved to the bottom.*

> “this looks significantly better, I think let's slap a dark mode and we're good to go”

**Then I threw out the look**

Using it on a phone showed what the screenshots hid. The menus were hard to reach and took too much effort. I asked for alternatives and got three. My reply: “aren't all of these just color swaps rather than alts?” They were.

The next round changed how you edit, not only the colours. That helped me say what I wanted: “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach”.

So the live editing stayed and the menus moved. Undo and every tool now sit in one tray at the bottom, and each menu opens out of the button you tapped. A browser test checks that every text menu's controls stay in the bottom 45% of the screen. There's a light and a dark theme, and the colour menu suggests colours from your own photos.

I also dropped an idea. I'd asked for photo editing on top, then decided “photo editing is best handled by the other tools”.

![The same colour menu in two designs, labelled The one I binned and The one I kept](docs/before-after.webp "1440x810")

### “There's also no templates for one slide, we should add that next”

Seven one-slide templates, [release 4](#/docs/changelog?at=release-4-seven-one-slide-templates).

### “…I imagine using this more on my phone than anywhere else”

Crop, colour and text menus, and your own templates, [release 3](#/docs/changelog?at=release-3-crop-colour-and-text).

### Eight milestones in 100 minutes

4am, mostly on the phone.

Each milestone ended with type checks, unit tests, a production build and the size check. Claude then drove an emulated Pixel 7 with throwaway Playwright scripts, tapping, pinching and typing, before handing it back to me. I merged this version as four pull requests.

| Minutes | What was built |
| --- | --- |
| 0–11 | plan, review, scope cuts |
| 11–21 | installable app and the carousel canvas |
| 21–38 | photos in frames, autosave, backup |
| 38–45 | export at 2160 px, straight to the Android share sheet |
| 45–52 | a “make your own” free-form mode |
| 52–58 | text, with 23 Google Fonts bundled in the app |
| 58–64 | more templates, a picker, saving your own |
| 64–73 | a phone-first pass with pinch and aspect lock |
| 73–81 | colour and text-style panels, clearer cropping |
| 81–91 | a full visual redesign |
| 91–99 | typed values, one-slide templates, a polaroid |

![The same carousel in five versions of the app: at 21, 38, 81 and 91 minutes, and now](docs/story-timeline.webp "1440x702")

### Planning goes round and round

It's tempting to think of planning as one big prompt. For me it's a loop:

1. I ask questions and say what I want.
2. Claude builds on it.
3. I cut what's not needed.
4. A second agent attacks how it would be implemented.

Then we go round again, until there's enough of an idea for a speedy MVP.

![A loop of four steps: I ask, Claude builds, I cut, a second agent attacks, then round again until it is an MVP](docs/story-loop.webp "1440x810")

Here that took eleven minutes and three rewrites of the plan. The reviewer went after the scope, the font approach and the export sizes. I added Google Fonts, 2× exports and a “make your own” mode. I cut video and iOS (“ignore iOS since I don't use an iphone”). I also asked to “keep performance in mind”, so the plan got a performance budget, and its size limits are now checked on every push.

Everything after that moved into the spec, and the spec was mostly my notes. Once the app ran, I used it and said what bugged me. Here's what I typed, and what came back.

> “currently the keypad on the screen covers the canvas”

The canvas now zooms to the text you're editing and keeps it above the keyboard.

> “lock the aspect ratio unless the user needs to unlock it”

Corner handles keep the ratio, there's a lock toggle, and two fingers pinch to scale and rotate.

> “Cropping images needs to be more intuitive”

The whole photo now shows, dimmed, outside the crop window, with ratio presets and zoom and straighten sliders.

> “so that app feels like its ultra modern and chic”

A dark, floating, champagne-accented redesign. It looked smart in screenshots. It didn't last the day, and that's further up this page.

> “the slider can only do so much”

A number field beside every slider. Text boxes also widen just enough to keep their line breaks when letter spacing grows.

> “There's also no templates for one slide” … “We need a simple polaroid one as well”

Seven single-slide layouts in 4:5, 1:1 and 9:16, polaroid included. Those didn't last either.

![Three phone screens: the crop menu, text sliders with number fields, and the template picker](docs/story-notes.webp "1440x810")

### “I need to make a photo collage template app for myself…”

4am, the first message.
