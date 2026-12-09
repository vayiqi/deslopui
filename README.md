# Deslop UI 2.0

One installable design skill for researching a flow, choosing a visual direction, improving the implementation and checking the result in a browser. The existing structural checks, design contract and optional blind grading loop remain available.

[Field guide](deslop-ui/references/studio.md) · [Seven sources](deslop-ui/references/sources.json) · [Skill](deslop-ui/SKILL.md)

## Install just Deslop UI

Run from your project. If upgrading, first move your old `.agents/skills/deslop-ui` outside the skills directory and preserve any local edits. The installer skips existing folders.

```sh
git clone https://github.com/vayiqi/deslopui.git ../deslopui-v2
python3 ../deslopui-v2/install.py --skill deslop-ui --install
```

Restart your agent and ask it to use deslop-ui on a specific task. The five upstream skills remain individually available in the catalog. ThinkUI and Uizze are optional reference providers. No subscriptions are required.

## What changed in 2.0

- **Brief and plan** turn sourced examples into decisions, rejected alternatives and tests.
- **Capture** records three browser profiles, screenshots, type and surface styles, structural failures and potential issues with motion, labels, clipping and navigation.
- **Compare** creates a portable side-by-side HTML board, flags changes and returns a nonzero exit status for measured Floor failures in the candidate.
- **Field guide** covers art direction, optical alignment, interrupted interactions, accessible recovery, localisation and regressions. Human judgment stays separate from automated observations.

Run `node deslop-ui/scripts/studio.mjs --help` from this repository. See the field guide for a complete example.

[Install the design skill directory for Codex or Antigravity](#install-the-design-skill-directory)

It covers:

- **Twelve values** distilled from Apple's Human Interface Guidelines, Dieter Rams' principles, Nielsen's heuristics, the Laws of UX, calm technology, inclusive design and WCAG, each with a question to ask and a way to check it.
- **A design contract** written before any screen: colour tokens with one job each, one type ramp, three radii, one shadow, motion rules, waivers with reasons.
- **Structural rules**: no control inside a control, no chip inside a chip, no card inside a card, no one-side colour stripes, no decorative dividers, no fact said twice, no stacked feature blocks.
- **Floor and reflex checks** for type, copy, colour, motion and touch targets.
- **Accessible colour**: WCAG 2.2 AA contrast for text (4.5:1, large 3:1), controls, icons and focus rings (3:1), no meaning by colour alone, colour-blind and forced-colours checks, scrims for text over images.
- **A build order** that tests the defining screen before extending its design system.
- **A review rubric** for fresh, no-context reviewers, with six dimensions (system, colour, type, layout, text, specificity) scored 1–10 and P0–P3 severity. The same scoring runs inside the loop.
- **Video rules** for product films: explain with the frame, not with captions.
- **A structural check script** that reads computed styles in a real browser and counts the patterns above, including text that fails AA contrast, and reports which Floor rules fail.
- **An optional grading loop**: each round, 10 blind expert jurors score every unit on six dimensions from 1 to 10, a script averages them, an Oracle turns their fixes into one ranked brief, and the build repeats until the score you set or a plateau. The skill asks before turning it on.

## Install the design skill directory

[Browse skills](skills.html) · [Pinned sources](skills.lock.json)

Run these commands from the project where you want the skills. Both [Codex](https://developers.openai.com/codex/skills/) and [Google Antigravity](https://antigravity.google/docs/skills) read the same project folder, `.agents/skills`. You need Python 3.9+, Git 2.27+ and internet access. On Windows, substitute `py -3` for `python3` if needed.

```sh
git clone https://github.com/vayiqi/deslopui.git ../deslopui-installer
python3 ../deslopui-installer/install.py --all
python3 ../deslopui-installer/install.py --all --install
```

The first Python command previews the changes offline. The second downloads the full catalog. For a smaller install, choose one of these alternatives.

```sh
python3 ../deslopui-installer/install.py --list
python3 ../deslopui-installer/install.py --skill deslop-ui impeccable ui-ux-pro-max --install
python3 ../deslopui-installer/install.py --category mobile --category type --install
```

For all projects, choose the command for your app.

```sh
python3 ../deslopui-installer/install.py --global codex --all --install
python3 ../deslopui-installer/install.py --global antigravity --all --install
```

Codex uses `~/.agents/skills` globally. Antigravity uses `~/.gemini/config/skills`. Reopen your project or restart the app if new skills do not appear.

### What gets installed

- Each skill comes from a pinned GitHub revision. Use `--list` to inspect sources. Review third-party instructions, scripts and licenses before use. The installer copies files without running skill scripts or installing their dependencies.
- The installer gives each skill a unique local name and copies its folder, including bundled references. Some skills need a particular agent, companion files outside that folder, separate tools or a service account. Follow the upstream setup for those features.
- Existing folders are skipped. Rerun after an interrupted download to pick up missing skills. To remove a skill, delete its installed folder after checking the `.deslop-source` file and saving local edits. To replace one, move its folder aside and rerun the installer.
- The full catalog of 472 skills used about 419 MiB in testing. Allow extra space for temporary downloads. Similar skills may overlap, and an app may limit how many it loads. Select a category or invoke a specific skill by name when needed.

## Deslop UI grading loop requirements

- Node 20 or later (Playwright needs it).
- Playwright with Chromium, for the structural check and for jurors to open your product:

  ```sh
  npm i -D playwright
  npx playwright install chromium
  ```

  The script finds Playwright in your project, next to the skill, or in the global npm folder (`npm i -g playwright`).

## Install

### Claude Code

Copy the skill folder into a skills directory, and, for the grading loop, the two agents into an agents directory. For one project (run from the project root):

```sh
git clone https://github.com/vayiqi/deslopui.git /tmp/deslopui
mkdir -p .claude/skills .claude/agents
cp -r /tmp/deslopui/deslop-ui .claude/skills/
cp /tmp/deslopui/deslop-ui/agents/*.md .claude/agents/
```

For every project, use `~/.claude/skills` and `~/.claude/agents` instead. The skill folder keeps its own copy of the agents so it can start them as general-purpose agents where they are not installed.

On Windows (PowerShell):

```powershell
git clone https://github.com/vayiqi/deslopui.git $env:TEMP\deslopui
New-Item -ItemType Directory -Force .claude\skills, .claude\agents | Out-Null
Copy-Item -Recurse $env:TEMP\deslopui\deslop-ui .claude\skills\
Copy-Item $env:TEMP\deslopui\deslop-ui\agents\*.md .claude\agents\
```

Restart Claude Code so it sees the new agents. It loads the skill when you ask for a de-slop, taste or "this looks AI-generated" pass, or you can name it: "use deslop-ui on the settings page". A single pass is the default.

Point it, and the jurors, at a local build, a staging site or a test account. They use the product for real. The skill tells them never to create, change or send anything other people can see, or anything that costs money, and asks before letting them browse a live production site read-only. A staging site is the safe default.

### Claude apps

Zip the `deslop-ui` folder and upload it as a custom skill in your Claude settings. The structural check and the grading loop need a code environment with Node and Playwright; without one, the method and rubric still apply.

### Other agents

Point the agent at `deslop-ui/SKILL.md`. It is plain Markdown; the references and scripts are linked from it. For the loop, start a fresh agent per juror with the body of `agents/deslop-juror.md` as its instructions.

## Run the structural check on its own

From your project, after installing as above:

```sh
node .claude/skills/deslop-ui/scripts/structure-check.mjs https://example.com            # desktop 1280x800
node .claude/skills/deslop-ui/scripts/structure-check.mjs https://example.com --phone    # phone 390x844
node .claude/skills/deslop-ui/scripts/structure-check.mjs dist/index.html                # a local file
```

(Use `~/.claude/skills/...` for a user-level install.)

If you installed with npm (`npm i -D github:vayiqi/deslopui`), the same commands are `npx deslop-check` and `npx deslop-aggregate`; copy `node_modules/deslopui/deslop-ui` into `.claude/skills/` as above to use the skill.

| Flag | Does |
|---|---|
| `--phone` | iPhone 390x844, touch, user agent; adds the 44px `touchTargets` house rule |
| `--dark` | Emulate `prefers-color-scheme: dark` |
| `--storage-state f.json` | Playwright storage state, for screens behind a sign-in |
| `--waive touchTargets,smallText,tinyCaps` | House rules your design contract waives (WCAG rules cannot be waived) |
| `--json` | Print the JSON result instead of the table |
| `--click "selector"` | Click before measuring, to reach a state; repeat for several steps |
| `--wait ms` | Wait after load and after each click (default 3000) |
| `--units A,B` | Name the scored units on this screen, for the grading loop |
| `--out file.json` | Save the full result |
| `--shot file.jpg` | Save a screenshot of the measured state (`.png` for PNG) |

Sample output:

```
phone 390x844  words 24/25  controls 7/5  font sizes 3  radii 2
controlInControl    1  floor
pillInPill          1
boxInBox            1
sideStripes         1
dividers            2
smallText           1  floor
tinyCaps            1  floor
middleDots          1
smallTargets        3  floor
touchTargets        6  floor
lowContrast         1  floor
contrastUnknown     1  (check by eye: text over images, gradients, canvas, blend modes or shadows)
Over budget: controls (judge: content does not count)
Floor: fails controlInControl, lowContrast, smallTargets, touchTargets, smallText, tinyCaps
```

Exit code 0 means the Floor passes, 2 that it fails, 1 that the check could not run (including a page that answers with an HTTP error), so you can use it as a CI gate. Words or controls over the first-view budget print an `Over budget` line; the script cannot tell interface text from content, so that is for you to judge.

The JSON lists every hit with its element and text (repeats as `x3`), so you can find it in the code. Rows marked `floor` block shipping; the others are candidates the skill judges. A segmented control's thumb or a waived brand element can be fine. Colours in any CSS format (hex, rgb, oklch, lab, color-mix) are read as the browser paints them, opacity included. Disabled controls, visually hidden text and anything inside a fully transparent parent are skipped. `smallTargets` is WCAG 2.5.8 with its spacing and native-control exceptions; `touchTargets` (phone only) is the stricter 44px house rule, and a checkbox counts its label as part of its target.

What it does not measure: anything below the first view (use `--click` to reach other states), content inside shadow DOM or iframes, backgrounds painted by `::before`/`::after`, placeholder text, non-text contrast (borders, icons), focus visibility, and text over images, video or canvas (`contrastUnknown`). Check those by eye.

## Grading loop

When you opt into grading, supply the target score (default 8.5), the round limit (default 6), jurors per round, the URL, a test account if needed, a one-sentence product description, the units to score and the domain expert for lens 6. Each round:

1. 10 new `deslop-juror` agents, each with a different expert lens (product designer, interaction designer, typographer, accessibility, brand, domain expert, first-time user, mobile, motion, copy), open the product blind and score each unit 1–10 on SYS, COL, TYP, LAY, TXT and SPEC, with fixes.
2. `aggregate.mjs` checks every juror file, averages them (dropping the highest and lowest), caps each unit at its weakest dimension + 1.5 and at 7.0 if its screen fails the structural Floor, and decides: continue, target reached, plateau, or round limit.
3. A `deslop-oracle` agent merges the fixes into one ranked brief of at most 8, or proposes 2–3 bolder directions on a plateau.
4. The builder applies the brief, and the next round starts with new jurors.

A plateau is two rounds in a row where the overall moves less than the panel's own noise (at least ±0.2). After a plateau you pick one of the Oracle's bolder directions, and a new series of rounds starts from it.

```sh
node .claude/skills/deslop-ui/scripts/aggregate.mjs deslop-review/round-4 deslop-review/round-3 --units CARD,NAV --target 8.5 --max-rounds 6
```

```
round 4  jurors 10  overall 7.2 (+0.05; moves within ±0.2 are noise)  target 8.5  decision plateau
CARD        6.9  jurors 10  lowest TXT  fixes 10
NAV         7.5  jurors 10  lowest SYS  fixes 10
```

See `deslop-ui/references/grading-loop.md` for the full protocol. A round of 10 jurors costs roughly ten single reviews; use 3–4 jurors for small changes.

## Files

```
deslop-ui/
  SKILL.md                      the method
  references/values.md          twelve design values and how to check them
  references/design-contract.md DESIGN.md template
  references/review-rubric.md   reviewer tiers and scoring outside the loop
  references/grading-loop.md    the optional jury + Oracle loop
  references/video.md           rules for product films
  agents/deslop-juror.md        blind expert juror (Claude Code subagent)
  agents/deslop-oracle.md       merges fixes into one brief
  scripts/structure-check.mjs   computed-style structural check
  scripts/aggregate.mjs         combines a round's scores, decides whether to stop
tests/                          node --test suites with HTML fixtures
```

## Develop

```sh
npm install
npx playwright install chromium
npm test
```

CI runs the tests on Node 20 and 22, on Linux.

## Licence

MIT, free for commercial use. See [LICENSE](LICENSE).

© Deepcake. Created by Yiqi Zhao.
