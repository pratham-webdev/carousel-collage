# I built a free carousel app with no ads, and didn't write a line of it

I don't like apps that put ads in front of simple tools. They get in the way and slow down the experience for the person using them. A business needs a path to profit, but there are better ways to get there than ads on basic UI. If your app is great, the users will be there.

I also like building free apps that people can use, build on or learn from. It's my way of giving back to the community I learn from. The code is MIT licensed, and the templates and this article are CC BY 4.0.

So I made my own carousel collage maker: one wide canvas that splits into Instagram slides, so a photo can spill across the swipe. It's an original build with its own templates and design.

![Three exported slides side by side; a sunset photo crosses from the first into the second](docs/cover.webp "1440x810")

I knew where I'd use it, too: “I imagine using this more on my phone than anywhere else.” So it's built for Android, works offline, has no ads and no account, and photos never leave the device.

It started as a 4am brain fart and turned into a full-scale project, done mostly on my phone. Claude Code wrote all of it. The first full version took about 100 minutes, from the first commit of the plan to the fourth merge, going by the git history. The thinking before that first commit isn't counted. Then I used it, wasn't happy, and had the whole interface redone later the same day.

You're reading this inside the app it describes, which lives at [pratham-webdev.github.io/carousel-collage](https://pratham-webdev.github.io/carousel-collage/). The code is on GitHub at [pratham-webdev/carousel-collage](https://github.com/pratham-webdev/carousel-collage).

## Plan before code

The first twenty minutes produced no app. The first eleven went on a plan and on picking it apart. I asked for a markdown plan, then asked for “an adversarial review with a subagent”: a second agent whose only job was to find holes. It questioned the scope, the font approach and the export sizes.

The decisions were mine: fonts from the Google Fonts library, exports at 2×, “ignore iOS since I don't use an iphone”, no video, and “keep performance in mind”. The plan's performance budget now runs as a size check on every push.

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

## My notes were the spec

Once it ran, the useful work was using it and saying what bugged me. Here's what I typed, and what came back.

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

Seven single-slide layouts in 4:5, 1:1 and 9:16, polaroid included.

## Then I threw out the look

Using it on a phone showed what the screenshots hid. The menus were hard to reach and took too much effort. I asked for alternatives and got three. My reply: “aren't all of these just color swaps rather than alts?” They were.

The next round changed how you edit, not only the colours. That helped me say what I wanted: “I still prefer today's iteration because it allows the user to configure and see in realtime. I have more issues with the menu design and how it is to reach”.

So the live editing stayed and the menus moved. Undo and every tool now sit in one tray at the bottom, and each menu opens out of the button you tapped. A browser test checks that every text menu's controls stay in the bottom 45% of the screen. There's a light and a dark theme, and the colour menu suggests colours from your own photos.

I also dropped an idea. I'd asked for photo editing on top, then decided “photo editing is best handled by the other tools”.

![The editor and colour menu in light, the font menu and polaroid template in dark](docs/screens.webp "1400x875")

## The right skill at the right time

A skill is a set of instructions Claude loads for one kind of work. It's tempting to switch them all on at the start. I used two, and *when* I used them mattered more than which ones.

- **Before any code:** a second agent, to attack the plan.
- **Once the app worked:** the frontend design skill, to plan a new look.
- **After I'd used it on my phone:** the same skill again, to rework the menus.
- **When the guide showed an odd gap:** Google's Modern Web Guidance, to check the CSS.

The design skill is the best example. The first time, I asked for “ultra modern and chic” and got the look I threw out the same day. The second time, I knew the problem was reaching the menus. It was the same skill with a better brief, and that's the design I kept.

So picking skills is part of the planning. You need to know a skill well enough to say what it's good at, when it helps and when it gets in the way. While autosave is being built, design advice is only noise.

The other half is context: deciding what I need to remember and what the AI does. It can only hold so much of a long conversation, and so can I. I kept the parts that needed me: why I was building this, what bugged me on the phone, and what to drop. The plan file kept the decisions and the milestones. Later, a short instructions file took over the rules I didn't want to repeat, like “show a sketch before changing how something looks”.

If I'd held on to everything, I'd have been the slow part. If I'd left it all to Claude, nobody would have noticed the menus were hard to reach.

## Under the hood

- React and TypeScript on Vite, as an installable web app that works offline
- Konva for the canvas: one wide stage that pans like the carousel, and skips drawing what's off screen so it stays smooth
- Zustand with undo history: a whole gesture or slider drag is one step
- IndexedDB, so projects and photos stay on the device, with zip backup and restore
- A web worker that decodes and resizes photos without freezing the editor

[See the parts and how they fit together](#/how-it-works).

## The page you're reading came from another app

This article was going to live only on LinkedIn. Then I remembered the Markdown reader in my to-do app, a project with nothing to do with photos. Why not put the guide and the story inside this app, the same way?

The first idea was to borrow that reader. The better one was to stop building it twice:

> “Let's build the parser to be reusable across all our projects so it's a drop in for any kind of documentation”

So the reader became [its own small package](https://github.com/pratham-webdev/carousel-collage/tree/main/packages/docs-reader). Give it Markdown files and it gives you a full screen with an outline, callouts, and light and dark themes. It takes on the colours of whatever app it sits in, and it knows nothing about carousels.

The next project can have its documentation built in from the start. The guide sits next to the code, so a new feature and the words that explain it can go out in the same update.

I didn't plan that. When I built the to-do app, it had no connection to this one. Things you build can look unrelated at the start and still come together later, and you only find out by building them.

## If you try this

**Write the plan down, then have it attacked.** The review sharpened the plan before any code existed, and the plan file kept later sessions on the same page.

**Ship in slices you can check.** With small milestones, each one came with tests, so “does it still work?” took a minute, not an afternoon.

**Complain precisely.** “The keypad covers the canvas” got a precise fix. “Make mobile better” wouldn't have.

**Ask for different ideas, not different colours.** Sketches cost minutes. It took several rounds of them to work out that my problem was the menus, not the palette.

## Tools for a life of one

I think the future is very specialised, personal tools, built on adaptive MCPs and APIs. This app and the five others I've built in December each cover a specific day-to-day need of mine. They may or may not fit in someone else's life.

AI now gives us the capacity to take on the parts of our lives that we find challenging or frustrating. Sometimes that just becomes a side project, like my tarot app.

Can my life work without these new tools? Sure. Do I have fun building and using them? Yep.

The key is planning sufficiently, and understanding what your version of an acceptable MVP is going to be. Everything else is use, test, build and iterate, consistently. The job is now focused on the product experience and, with a little applied development skill (yours or your tools'), usable engineering.

---

I didn't read every line. What I did was use it every few minutes and say what was wrong. That turned out to be most of the job.

*By pratham-webdev, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Sample artwork in the pictures, not real photos.*
