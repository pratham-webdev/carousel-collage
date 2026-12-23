# A 4am brain fart became a free carousel app with no ads

![The app on a phone with a sunset photo open, between the words No and ads; the same sunset carries on in blue behind it](docs/story-cover.webp "1440x810")

I hate apps with ads. They take away from the experience for the user. Sure, making a profitable business should be a directional goal, but there are better ways to make money than hammering ads into simple UI functions and slowing everything down for the person using them. If your app is great, the users will be there.

![Two phones: Apps with ads, buried in banners and a pop-up, and This one, showing only the carousel](docs/story-ads.webp "1440x810")

I also like building free apps that people can use, build on or learn from. It's a way of giving back to the community I learn from.

So I made my own carousel collage maker: one wide canvas that splits into Instagram slides, so a photo can spill across the swipe. It's an original build with its own templates and design.

![One mountain photo split across three fanned-out slides, captioned One photo. Three slides.](docs/story-one-photo.webp "1440x810")

I knew where I'd use it, too: “I imagine using this more on my phone than anywhere else.” So it's built for Android, works offline, has no ads and no account, and photos never leave the device.

![Three giant zeros filled with photos: 0 ads, 0 accounts, 0 uploads](docs/story-zeros.webp "1440x810")

The brain fart became a full-scale project, done mostly on my phone. Claude Code and I built it together. I brought the idea, the decisions and the complaints; Claude brought the code. The first full version took about 100 minutes, from the first commit of the plan to the fourth merge, going by the git history. The thinking before that first commit isn't counted. Then I used it, wasn't happy, and had the whole interface redone later the same day.

You're reading this inside the app it describes, which lives at [pratham-webdev.github.io/carousel-collage](https://pratham-webdev.github.io/carousel-collage/). The code is on GitHub at [pratham-webdev/carousel-collage](https://github.com/pratham-webdev/carousel-collage).

```timeline
=== lead
> “If you're changing the UI, remember to sketch first”

A round is one set of sketches. “To merge” runs from my first message about it until it went live. Nothing had been committed for any sketch I turned down.

=== day 23 December

=== big the-bars The bars
title: “Why not tasteful line borders instead?”
release: 18
time: 7 rounds, 3 h 25 min to merge

--- Asked
> “I don't like the position of export and more options, they're definitely in the very difficult to reach for the phone screen. That should have come up in the audit, can you come up with sketches to move them in the easy to reach region?”

--- Round 1
![The bottom of the screen now, and three ways to move Export and More down](docs/diary/bar-1.webp "900x488")

*Top left as it was, then three places for Export and More.*

> “We can do A, I'm thinking let's look at making the export an icon button instead like more options and that will save us space. Can you do an iteration?”

--- Round 2
![Export as a plain icon beside More, and as a filled blue button](docs/diary/bar-2.webp "900x248")

*Export as an icon, plain or filled.*

> “I like plain but let's do the plain in the selected blue color for the icon and build that”

> “Hmmm did we explore export as an option in the tool bar itself?…”

> “let's sketch both side by side, I'm a bit divided with our approach because the done is also on the same bar”

--- Round 3
![Export in the top row or in the row of tools](docs/diary/bar-3.webp "900x488")

*Export in the top row or in the tool row.*

> “…i feel like the dedicated panel should sit at the bottom for slides, more and export. The more should be called settings or config instead.…”

--- Round 4
![Three stacked bars, the bottom one holding Slides, Settings and Export](docs/diary/bar-4.webp "900x248")

*Three bars.*

> “I like the 3 layer sandwich but let's make the zoom and layers icon buttons that are right aligned, it will save space too. And I think we need a better color scheme for the sandwich”

--- Round 5
![Three bars in grey, black and tinted colour schemes](docs/diary/bar-5.webp "900x488")

*Colour schemes.*

> “Maybe if all the icon buttons are left aligned the let's give the right aligned done more of an identity with an icon”

--- Round 6
![The colour schemes again with a filled Done button on the right](docs/diary/bar-6.webp "900x488")

*The same, with a Done that has an icon.*

> “Why not tasteful line borders instead?”

--- Round 7
![Three bars on one surface divided by thin lines, light and dark](docs/diary/bar-7.webp "900x488")

*Thin lines.*

> “yes, build it with the inset lines but let's make done more subtle in colors, it's popping out way more than it needs to”

+++
One picked sketch, the Export icon, was built and then replaced; release 18 is what stayed.

**What changed in release 18**

**Added**

- A Slides menu with a picture of every slide
- A Settings menu: light or dark, save as template

**Changed**

- Three bars at the bottom, with Export and the project menu moved down there
- One Done, always in the same corner
- While you type on a phone, the bottom bar makes room for the keyboard

**Fixed**

- Editing or styling text keeps your zoom and place

=== day 22 December

=== release story-page-caught-up
title: The story page caught up with the app
meta: Release 17

**Changed**

- The story page caught up with the app, with new pictures

=== point under-the-hood
title: Under the hood

- React and TypeScript on Vite, as an installable web app that works offline
- Konva for the canvas: one wide stage that pans like the carousel, and skips drawing what's off screen so it stays smooth
- Zustand with undo history: a whole gesture or slider drag is one step
- IndexedDB, so projects and photos stay on the device, with zip backup and restore
- A web worker that decodes and resizes photos without freezing the editor

It was about 6,000 lines of TypeScript at the 100-minute mark. It was about 9,000 at release 18, with 233 tests.

[See the parts and how they fit together](#/how-it-works).

=== point if-you-try-this
title: If you try this

**Write the plan down, then have it attacked.** The review sharpened the plan before any code existed, and the plan file kept later sessions on the same page.

**Ship in slices you can check.** Small milestones meant I could check each one before starting the next.

**Complain precisely.** “the keypad on the screen covers the canvas” got a precise fix. “Make mobile better” wouldn't have.

**Ask for different ideas, not different colours.** Sketches cost minutes. It took several rounds of them to work out that my problem was the menus, not the palette.

=== big what-blue-means What blue means
title: “…the selection style doesn't fit the current vibe of the app”
release: 16
time: 2 rounds, 54 min to merge

--- Round 1
![The bottom tray now, all blue, and proposed, with a solid blue pill on the switched-on tool](docs/diary/blue-1.webp "1200x1318")

*Now, and the proposal: blue only for what is switched on.*

> “blue means one thing needs some rework, the selection style doesn't fit the current vibe of the app”

--- Round 2
![Four rows of the tray comparing ways to mark what is switched on: tinted pills, coloured icons, dots and boxes](docs/diary/blue-2.webp "900x1032")

*Top to bottom: as it was, then coloured icons, dots and boxes.*

> “color only is the way to go”

+++
**What changed in release 16**

**Added**

- Rename, duplicate or delete a project from its ⋯ menu
- Swap two photos in a template
- Take the film look off every photo at once

**Changed**

- A new home page that opens on templates
- The template picker shows whole carousels
- Three templates have new lettering, and small captions are larger
- Calmer colours: blue means switched on, or Done

**Fixed**

- A quick reload no longer loses your last change
- Looking at a template no longer leaves an empty project
- Photos added together undo in one step
- Back closes the open menu first

=== point two-agents-one-audit
title: Two agents, one audit

With everything working, I ran two agents over the whole app at once: one on how it looks, one on how it feels to use. Same loop as the plan. They attacked, I cut. I dropped their notes on very small phones, since I don't expect anyone to use one, and parked the ones on using the canvas with a screen reader. We did the rest.

The best finds weren't about looks. Peeking at a template left an empty project behind, and a quick reload could lose your last change. Neither happens now.

I still had to push back on the design. Claude's first sketch marked the open menu with a solid blue pill, and I said it “doesn't fit the current vibe of the app”. Three options later, “color only is the way to go”. The home page got the biggest change. It used to open with two big buttons, and now it opens with the templates themselves.

![The home page in two versions: two big buttons, labelled Before the audit, and a row of templates, labelled After](docs/story-audit.webp "1440x810")

=== release things-catch-at-level
title: “…it's hard to tell when it rotates off the axis”
meta: Things catch at level, with a buzz, release 15

**Added**

- A grid and the angle while you turn something

**Changed**

- Things catch at level, with a buzz

**Fixed**

- Pinching to zoom no longer tilts a photo

=== big the-templates-went-too The templates
title: “…our designs are old and not with the times.”
release: 14
time: 1 round, 1 h 8 min to merge

--- Asked
> “…can you task another agent to look into sketching other templates for 1-3 slides”

--- Round 1
![Nine sketched layouts, among them balloons, a speech bubble, a recipe and a trip line](docs/diary/tpl-1.webp "1200x1480")

*Nine new layouts.*

> “hmmm let's do some research on trending templates”

--- Research
> “I'd call it inspiration rather than copying”

> “…our designs are old and not with the times.”

> “let's redo all of our templates, start with 10”

--- The templates went too
Then I looked at the templates again. There were thirteen, mostly cream paper and grey boxes where your photos would go. My note was “our designs are old and not with the times”. So Claude went through what's trending and what other carousel apps offer, for inspiration rather than copying.

Then I said “let's redo all of our templates”, and all thirteen went. The twelve that replaced them are built around the photos: film reels, prints on a view, a year in review. The picker now shows them full, so you can see what you're getting. They also brought a film look, because I sent Claude a picture with one and said “we need that too”.

![Two phones showing the template picker: grey boxes on cream paper, labelled “old”, and layouts full of photos, labelled Redone](docs/story-templates.webp "1440x810")

+++
One sheet of nine new layouts was left behind, with no app code committed for it. Release 14 replaced all thirteen old templates with twelve.

**What changed in release 14**

**Added**

- Twelve new templates, three of them film layouts
- A film look you can switch on for each photo, or all of them
- Sample photos in the template previews
- Three more fonts

**Changed**

- The thirteen old templates are gone, but projects made from them still open

=== release zoom
title: “did we consider zooming into the canvas for nuanced designs?”
meta: Zoom up to 300%, release 13

**Added**

- Zoom up to 300%, by button, pinch or Ctrl and scroll
- A Done button to let go of a selection

**Fixed**

- Pinching a small item no longer grabs a bigger one underneath

=== big the-cover The cover
title: “…I think the cover needs to be more striking”
release: 12
time: 2 rounds, 22 min to merge

--- Asked
> “…I think the cover needs to be more striking”

--- Round 1
![Three cover ideas: a large 4am, No ads around a phone, and No ads Just swipe](docs/diary/cover-1.webp "1400x273")

*A, B and C.*

> “let's combine A+B and include the app design in the phone screen”

--- Round 2
![The large 4am with No ads and the app inside a phone in front of it](docs/diary/cover-2.webp "900x506")

*A and B together.*

> “I like B's design so maybe we can keep just no ads and the app design inside the phone and 4am can stay in the title”

--- Built
![The words No and ads either side of a phone, on deep blue](docs/diary/cover-3.webp "900x506")

*The cover at the top of this page.*

+++
All of it was pictures; no app code changed.

**What changed in release 12**

**Added**

- Pictures in the story, and a new cover

=== point the-right-skill-at-the-right-time
title: The right skill at the right time
meta: Skills and context

A skill is a set of instructions Claude loads for one kind of work. It's tempting to switch them all on at the start. I used two, plus a few extra agents, and *when* I used them mattered more than which ones.

- **Before any code:** a second agent, to attack the plan.
- **Once the app worked:** the frontend design skill, to plan a new look.
- **After I'd used it on my phone:** the same skill again, to rework the menus.
- **When the guide showed an odd gap:** Google's Modern Web Guidance, to check the CSS.
- **Once it all worked:** two agents at once, to audit the design.

The design skill is the best example. The first time, I asked for “ultra modern and chic” and got the look I threw out the same day. The second time, I knew the problem was reaching the menus. It was the same skill with a better brief, and that's the design I kept.

So picking skills is part of the planning, and you have to be pragmatic about it. Certain skills only make sense at certain points, so you need to be intimately familiar with them. Nobody needs design advice while autosave is being built.

The other half is context management: balancing how much I need to remember against how much my AI tool does. It can only hold so much of a long conversation, and so can I. I kept the parts that needed me: why I was building this, what bugged me on the phone, and what to drop. The plan file kept the decisions and the milestones. Later, a short instructions file took over the rules I didn't want to repeat, like “show a sketch before changing how something looks”.

=== point what-broke
title: What broke
meta: And what caught it

It wasn't all smooth. The first time I opened the live link, I got a white page. Later I had another agent review the code, and it found worse: leave a project while photos were still importing, and they landed in the next project you opened. One damaged template could blank the whole app. The tests hadn't caught either, and neither had I. They're fixed now, and it's why a second pair of eyes is worth having, even when it's another agent.

Even the last update had one. The new home page looked great and took 4.1 seconds to show its main picture in the slow-phone test. That was over the speed budget I'd asked for in the plan, so the automatic check failed it. It took 2.4 seconds in the same test once Claude had fixed it. That one line, “keep performance in mind”, was still doing its job.

=== big this-story This story
title: “…they kinda took out the human element”
release: 11

--- Turned down
> “Hmmm it was worthwhile to have the agents look at it but they kinda took out the human element”

> “Let's revert back and start again, let's take the reviewers opinions as directional rather than a must”

--- Kept
> “…there was a collaboration rather than just vibing all the way. The story needs to be about what's fun rather than a magic tool”

+++
No sketches here. The reviewers' rewrite was set aside, and the story shipped in release 11.

**What changed in release 11**

**Added**

- Standard colours in every Colour menu
- A colour picker inside the menu, with Cancel
- Export only the slides you tick

**Changed**

- The story was rewritten

**Fixed**

- The canvas can no longer be left at the wrong sharpness

=== release new-file-names
title: “…when downloading images, they have the same default name…”
meta: New file names, and a round of fixes, release 10

**Changed**

- Text follows your browser's text size
- Two colours are easier to read

**Fixed**

- Every download gets its own file name
- Export says which slides are missing a photo or font
- One damaged template no longer blanks the app
- More works on text in templates
- No more gap under the screen when the address bar hides
- Swiping on text in a template moves the canvas
- Smaller editor and home page bugs

=== release a-new-address
title: A new address, and the last part of this page
meta: Releases 8 and 9

**Release 9**

**Added**

- “Tools for a life of one” on the story page

**Release 8**

**Changed**

- The app moved to its new address

**Fixed**

- The live site loads at that address

=== big the-app-icon The app icon
title: “…remember to ask for design before implementation”
release: 7
time: 2 rounds, 1 h 9 min to merge

--- Built first
![An icon showing one landscape split across two white slides on blue](docs/diary/icon-1.webp "320x320")

*Built without a sketch.*

> “Not sure about the new icon, can you propose some please and remember to ask for design before implementation”

--- Round 1
![Five icon ideas: peek, sliced circle, letter C, folded strip and cut paper](docs/diary/icon-2.webp "900x1043")

*Five ideas.*

> “I like the sliced circle, can we get a sliced C logo like version for checking”

--- Round 2
![The sliced circle and four sliced C versions, B1 to B4](docs/diary/icon-3.webp "900x1043")

*The circle opened into a C.*

> “B3 is good”

--- Built
![The final icon: a C cut into three slices in three blues](docs/diary/icon-4.webp "320x320")

*B3.*

+++
Only the first icon had been built.

**What changed in release 7**

**Added**

- A guide, this story and a diagram of how the app works
- A new app icon

**Fixed**

- Photos still importing no longer land in another project
- Closing a colour picker can't break undo or mix up projects
- A second tab can't delete photos the first one needs
- The home page no longer jumps while loading

=== point the-page-youre-reading-came-from-another-app
title: The page you’re reading came from another app
meta: The docs reader

This article was going to live only on LinkedIn. Then I remembered the Markdown reader in my to-do app, a project with nothing to do with photos. Why not put the guide and the story inside this app, the same way?

The first idea was to borrow that reader. The better one was to stop building it twice:

> “Let's build the parser to be reusable across all our projects so it's a drop in for any kind of documentation”

So the reader became [its own small package](https://github.com/pratham-webdev/carousel-collage/tree/main/packages/docs-reader). Give it Markdown files and it gives you a full screen with an outline, callouts, and light and dark themes. It takes on the colours of whatever app it sits in, and it knows nothing about carousels.

![The in-app guide on a phone, in the light and dark themes](docs/story-guide.webp "1440x810")

The next project can have its documentation built in from the start. The guide sits next to the code, so a new feature and the words that explain it can go out in the same update.

I didn't plan that. Things can come together even when they seem completely unconnected at the start.

=== day 21 December

=== big then-i-threw-out-the-look The look
title: “aren't all of these just color swaps rather than alts?”
release: 6
time: 4 rounds, 59 min to merge

--- Asked
> “…Let's come up with sketches and how can we optimize the UX and add a layer of photo editing on top…”

--- Round 1
![Three dark sketches with a champagne accent: an editor, a post preview and a text dial](docs/diary/look-1.webp "1069x732")

*A new editor, preview and text dial, from the set that also had photo editing.*

> “I'm still not sold on the UI update … Also not keen on the sketches here”

> “I agree with the direction, photo editing is best handled by the other tools. I didn't like the look itself, let's propose some alts and yes it is a bit of a pain point on the phone and doesn't flow that easily. It gets the job done but requires effort”

--- Round 2
![The same editor three times, in white and blue, plum and peach, and black and yellow](docs/diary/look-2.webp "1200x849")

*One layout in three colours.*

> “aren't all of these just color swaps rather than alts?”

--- Round 3
![Four sketches that edit in different ways: full screen, step by step, over the photo, and bottom panels](docs/diary/look-3.webp "1200x656")

*Different ways to edit: full screen, step by step, over the photo, bottom panels.*

> “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach, compared to what we have now I preferred the previous light label improvements”

> “let's use frontend design skill to reason this out as well”

--- Round 4
![The editor as it was, with every menu moved into a tray at the bottom, in dark and light](docs/diary/look-4.webp "1017x732")

*The live editor kept, the menus moved to the bottom.*

> “this looks significantly better, I think let's slap a dark mode and we're good to go”

--- Then I threw out the look
Using it on a phone showed what the screenshots hid. The menus were hard to reach and took too much effort. I asked for alternatives and got three. My reply: “aren't all of these just color swaps rather than alts?” They were.

![Three sketches of the same editor in white and blue, plum and peach, and black and yellow](docs/story-swaps.webp "1440x810")

The next round changed how you edit, not only the colours. That helped me say what I wanted: “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach”.

So the live editing stayed and the menus moved. Undo and every tool now sit in one tray at the bottom, and each menu opens out of the button you tapped. A browser test checks that every text menu's controls stay in the bottom 45% of the screen. There's a light and a dark theme, and the colour menu suggests colours from your own photos.

I also dropped an idea. I'd asked for photo editing on top, then decided “photo editing is best handled by the other tools”.

![The same colour menu in two designs, labelled The one I binned and The one I kept](docs/before-after.webp "1440x810")

+++
**What changed in release 6**

**Added**

- Light and dark themes
- Colour suggestions from your own photos

**Changed**

- Tools in one tray at the bottom, with menus that open from their button
- A new typeface

=== release named-carousel-collage
title: Named Carousel Collage
meta: Release 5

**Changed**

- The app is called Carousel Collage

=== release one-slide-templates
title: “There's also no templates for one slide, we should add that next”
meta: Seven one-slide templates, release 4

**Added**

- Seven one-slide templates
- A number box beside every text slider

**Changed**

- A dark new look (replaced in release 6)
- Text boxes widen to keep your line breaks

=== release crop-colour-and-text
title: “…I imagine using this more on my phone than anywhere else”
meta: Crop, colour and text menus, and your own templates, release 3

**Added**

- Five more templates, a picker with filters, and saving your own
- Colour and text style menus
- Crop presets, zoom and straighten

**Changed**

- Resizing keeps proportions unless you unlock it
- Two fingers resize and rotate
- The canvas zooms to the text you're typing

**Fixed**

- The selection box no longer grows past a cropped photo

=== release one-wide-canvas
title: One wide canvas split into slides, then photos, text and export
meta: Releases 1 and 2

**Release 2**

**Added**

- Photos in frames: move, zoom and rotate
- Projects save themselves, with backup and restore
- Export at 2160 or 1080 px: download, .zip or share
- Make your own: 1 to 20 blank slides, shapes and snapping
- Text in 23 fonts

**Release 1**

**Added**

- An installable app with one wide canvas split into slides
- A three-slide sample layout
- Add or remove slides, undo and redo

=== point eight-milestones-in-100-minutes
title: Eight milestones in 100 minutes
meta: 4am, mostly on the phone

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

=== point planning-goes-round-and-round
title: Planning goes round and round
meta: The loop, and what I cut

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

A dark, floating, champagne-accented redesign. It looked smart in screenshots. It didn't last the day, and that's the next section.

> “the slider can only do so much”

A number field beside every slider. Text boxes also widen just enough to keep their line breaks when letter spacing grows.

> “There's also no templates for one slide” … “We need a simple polaroid one as well”

Seven single-slide layouts in 4:5, 1:1 and 9:16, polaroid included. Those didn't last either.

![Three phone screens: the crop menu, text sliders with number fields, and the template picker](docs/story-notes.webp "1440x810")

=== first
title: “I need to make a photo collage template app for myself…”
meta: **4am**, the first message
```

## Tools for a life of one

The future looks to be very specialised, personal tools, built on adaptive MCPs and APIs. This one and the five others I've built in December target a specific set of my day-to-day needs, and may or may not fit in someone else's life.

AI now lets us take on the areas of our lives we find challenging or frustrating. Or sometimes it just becomes a side project, like my tarot app thing.

The keyword here is planning: planning enough, and understanding what your version of an acceptable MVP is going to be. Everything else is use, test, build and iterate, consistently. The job is now focused on the product experience and, with a little bit of applied development skill (yours or your tools'), usable engineering.

Overall, can my life work without these new tools? Sure. But do I have fun building and using them? Yep.

---

*By pratham-webdev, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The photos in the template previews and in some sketches are by [the people credited here](https://github.com/pratham-webdev/carousel-collage/blob/main/templates/samples/README.md), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The rest is sample artwork.*
