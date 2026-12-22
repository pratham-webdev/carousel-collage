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

## Eight milestones in 100 minutes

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

## Planning goes round and round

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

## Then I threw out the look

Using it on a phone showed what the screenshots hid. The menus were hard to reach and took too much effort. I asked for alternatives and got three. My reply: “aren't all of these just color swaps rather than alts?” They were.

![Three sketches of the same editor in white and blue, plum and peach, and black and yellow](docs/story-swaps.webp "1440x810")

The next round changed how you edit, not only the colours. That helped me say what I wanted: “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach”.

So the live editing stayed and the menus moved. Undo and every tool now sit in one tray at the bottom, and each menu opens out of the button you tapped. A browser test checks that every text menu's controls stay in the bottom 45% of the screen. There's a light and a dark theme, and the colour menu suggests colours from your own photos.

I also dropped an idea. I'd asked for photo editing on top, then decided “photo editing is best handled by the other tools”.

![The same colour menu in two designs, labelled The one I binned and The one I kept](docs/before-after.webp "1440x810")

## The templates went too

Then I looked at the templates again. There were thirteen, mostly cream paper and grey boxes where your photos would go. My note was “our designs are old and not with the times”. So Claude went through what's trending and what other carousel apps offer, for inspiration rather than copying.

Then I said “let's redo all of our templates”, and all thirteen went. The twelve that replaced them are built around the photos: film reels, prints on a view, a year in review. The picker now shows them full, so you can see what you're getting. They also brought a film look, because I sent Claude a picture with one and said “we need that too”.

![Two phones showing the template picker: grey boxes on cream paper, labelled “old”, and layouts full of photos, labelled Redone](docs/story-templates.webp "1440x810")

## Two agents, one audit

With everything working, I ran two agents over the whole app at once: one on how it looks, one on how it feels to use. Same loop as the plan. They attacked, I cut. I dropped their notes on very small phones, since I don't expect anyone to use one, and parked the ones on using the canvas with a screen reader. We did the rest.

The best finds weren't about looks. Peeking at a template left an empty project behind, and a quick reload could lose your last change. Neither happens now.

I still had to push back on the design. Claude's first sketch marked the open menu with a solid blue pill, and I said it “doesn't fit the current vibe of the app”. Three options later, “color only is the way to go”. The home page got the biggest change. It used to open with two big buttons, and now it opens with the templates themselves.

![The home page in two versions: two big buttons, labelled Before the audit, and a row of templates, labelled After](docs/story-audit.webp "1440x810")

## The right skill at the right time

A skill is a set of instructions Claude loads for one kind of work. It's tempting to switch them all on at the start. I used two, plus a few extra agents, and *when* I used them mattered more than which ones.

- **Before any code:** a second agent, to attack the plan.
- **Once the app worked:** the frontend design skill, to plan a new look.
- **After I'd used it on my phone:** the same skill again, to rework the menus.
- **When the guide showed an odd gap:** Google's Modern Web Guidance, to check the CSS.
- **Once it all worked:** two agents at once, to audit the design.

The design skill is the best example. The first time, I asked for “ultra modern and chic” and got the look I threw out the same day. The second time, I knew the problem was reaching the menus. It was the same skill with a better brief, and that's the design I kept.

So picking skills is part of the planning, and you have to be pragmatic about it. Certain skills only make sense at certain points, so you need to be intimately familiar with them. Nobody needs design advice while autosave is being built.

The other half is context management: balancing how much I need to remember against how much my AI tool does. It can only hold so much of a long conversation, and so can I. I kept the parts that needed me: why I was building this, what bugged me on the phone, and what to drop. The plan file kept the decisions and the milestones. Later, a short instructions file took over the rules I didn't want to repeat, like “show a sketch before changing how something looks”.

## What broke

It wasn't all smooth. The first time I opened the live link, I got a white page. Later I had another agent review the code, and it found worse: leave a project while photos were still importing, and they landed in the next project you opened. One damaged template could blank the whole app. The tests hadn't caught either, and neither had I. They're fixed now, and it's why a second pair of eyes is worth having, even when it's another agent.

Even the last update had one. The new home page looked great and took 4.1 seconds to show its main picture in the slow-phone test. That was over the speed budget I'd asked for in the plan, so the automatic check failed it. It took 2.4 seconds in the same test once Claude had fixed it. That one line, “keep performance in mind”, was still doing its job.

## Under the hood

- React and TypeScript on Vite, as an installable web app that works offline
- Konva for the canvas: one wide stage that pans like the carousel, and skips drawing what's off screen so it stays smooth
- Zustand with undo history: a whole gesture or slider drag is one step
- IndexedDB, so projects and photos stay on the device, with zip backup and restore
- A web worker that decodes and resizes photos without freezing the editor

It was about 6,000 lines of TypeScript at the 100-minute mark. It's about 8,900 now, with 228 tests.

[See the parts and how they fit together](#/how-it-works).

## The page you're reading came from another app

This article was going to live only on LinkedIn. Then I remembered the Markdown reader in my to-do app, a project with nothing to do with photos. Why not put the guide and the story inside this app, the same way?

The first idea was to borrow that reader. The better one was to stop building it twice:

> “Let's build the parser to be reusable across all our projects so it's a drop in for any kind of documentation”

So the reader became [its own small package](https://github.com/pratham-webdev/carousel-collage/tree/main/packages/docs-reader). Give it Markdown files and it gives you a full screen with an outline, callouts, and light and dark themes. It takes on the colours of whatever app it sits in, and it knows nothing about carousels.

![The in-app guide on a phone, in the light and dark themes](docs/story-guide.webp "1440x810")

The next project can have its documentation built in from the start. The guide sits next to the code, so a new feature and the words that explain it can go out in the same update.

I didn't plan that. Things can come together even when they seem completely unconnected at the start.

## If you try this

**Write the plan down, then have it attacked.** The review sharpened the plan before any code existed, and the plan file kept later sessions on the same page.

**Ship in slices you can check.** Small milestones meant I could check each one before starting the next.

**Complain precisely.** “The keypad covers the canvas” got a precise fix. “Make mobile better” wouldn't have.

**Ask for different ideas, not different colours.** Sketches cost minutes. It took several rounds of them to work out that my problem was the menus, not the palette.

## Tools for a life of one

The future looks to be very specialised, personal tools, built on adaptive MCPs and APIs. This one and the five others I've built in December target a specific set of my day-to-day needs, and may or may not fit in someone else's life.

AI now lets us take on the areas of our lives we find challenging or frustrating. Or sometimes it just becomes a side project, like my tarot app thing.

The keyword here is planning: planning enough, and understanding what your version of an acceptable MVP is going to be. Everything else is use, test, build and iterate, consistently. The job is now focused on the product experience and, with a little bit of applied development skill (yours or your tools'), usable engineering.

Overall, can my life work without these new tools? Sure. But do I have fun building and using them? Yep.

---

*By pratham-webdev, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The photos in the template previews are by [the people credited here](https://github.com/pratham-webdev/carousel-collage/blob/main/templates/samples/README.md), [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/). The rest is sample artwork.*
