# GitHub publishing plan — 10 days

This plan publishes the code and assets present when this document was prepared, in **10 daily batches**. Day 1 is the day you start; Day 10 is nine calendar days later. Later features need separate commits and do not extend this snapshot automatically. No commits, remote repository, scheduled task or pushes have been created by preparing this plan.

## How the daily contribution works

Create each day's commit on that actual day and push it that day. GitHub uses the author date for profile contributions: pushing ten commits authored today on ten different days will not create ten contribution days. Use an email linked to your GitHub account (including its GitHub noreply address), and push to the repository's default branch, normally `main`. For a private repository, enable private contribution visibility if desired. Follow GitHub's [contribution rules](https://docs.github.com/en/account-and-profile/reference/profile-contributions-reference) and [missing-contribution guidance](https://docs.github.com/en/account-and-profile/how-tos/contribution-settings/troubleshooting-missing-contributions). Graph updates can take time; a daily push is not an unconditional guarantee of a green square.

These are publication batches of an existing, interconnected app. The early remote snapshots are incomplete and are **not deployment-ready**. Shared imports are completed by Day 8, tests arrive on Day 9, and Day 10 completes the audit and documentation. Keep automatic deployment disabled until the final verification. The complete working copy on your laptop stays intact throughout; `git add` selects what enters each commit.

## One-time setup

This folder did not contain a `.git` repository when inspected. Create an empty GitHub repository without a generated README, license or gitignore, then run the following from this project. Replace the placeholders with your own details. If Git has already been initialized by the time you start, inspect `git status` and `git remote -v` before repeating setup.

```sh
git init -b main
git config user.name "YOUR NAME"
git config user.email "YOUR GITHUB-LINKED EMAIL"
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
```

**What these setup commands mean**

1. `git init -b main` creates a local Git repository in this folder. Git stores its history and settings in a hidden `.git` directory. `-b main` names the initial branch `main`; a branch is a named line of commits. This command does not create a repository on GitHub.
2. `git config user.name "YOUR NAME"` sets the author name for commits in this repository. Without `--global`, this setting applies only here. This is your displayed author name, not a login command.
3. `git config user.email "YOUR GITHUB-LINKED EMAIL"` sets the email recorded in your commits. Use an email connected to your GitHub account so GitHub can attribute the commits to you. This does not sign you into GitHub.
4. `git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git` saves the address of your GitHub repository under the local nickname `origin`. A remote is another copy of the repository. This command saves the address; it does not upload files yet. GitHub authentication may be requested when you push.


Run one batch per day. Review `git diff --cached --stat` and `git diff --cached` before committing. Do not use `git add .` before the final audit: it would include future batches. On Day 1 use `git push -u origin main`; later days use `git push`. Each day's section supplies the exact staging targets and suggested commit message.

## What stays local

`.gitignore` excludes dependency/build caches, credentials, logs, Blender intermediate renders/patch backups, original reference image folders (`markdown/refrence`, `photo`, `papernote`), private handoff notes, old cursor versions, generation prompts and superseded scene exports. The second audit also excludes the camera contact sheet, retired depth/metadata exports and rest-key render intermediates. Recreate rest-key patches with the documented `render_keyboard_note.py -- key-rest` step before rebuilding key deltas. Nothing has been deleted. The published photographs remain in `public/photos`; the photo preservation test now checks their original SHA-256 hashes so a fresh checkout does not need the ignored reference copies.

The repository keeps current `public` assets, asset fixtures still needed by tests, source `.blend` scenes, Blender rendering scripts, application code, tests, lockfile and useful documentation. Do not ignore all PNGs, MP4s, JSON files, `.bin` files or `.blend` scenes: the app or its rebuild workflow needs them. `.gitignore` does not untrack files already committed; this folder had no tracked history to clean up.

## The three steps you will repeat

Your **working folder** contains the files you edit. The **staging area** holds the exact file versions selected for your next commit. A **commit** saves those staged versions as a named point in your local history. A **push** sends local commits to GitHub.

The sequence is: edit files → `git add` → review → `git commit` → `git push`. If you change a file after staging it, run `git add` on that file again to include its latest changes. `git commit` includes everything already staged, so check the staging area for files accidentally left there from another batch. A push sends all commits needed to update the remote branch, not individual loose files.

Commit message prefixes in this plan are conventions: `chore:` means setup or maintenance, `feat:` means a feature, `test:` means tests, and `docs:` means documentation. Git does not require these prefixes.

## Daily batches

### Day 1: Project setup

```sh
git add -- .gitignore AGENTS.md GITHUB_PUSH_PLAN.md eslint.config.mjs next.config.ts package-lock.json package.json postcss.config.mjs tsconfig.json
git diff --cached --stat
git commit -m 'chore: add project configuration and publishing plan'
git push -u origin main
```

**What each command does on Day 1**

1. `git add -- …` selects the project settings, dependency list and lockfile, Git ignore rules, project instructions and this publishing plan. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'chore: add project configuration and publishing plan'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push -u origin main` uploads your local `main` branch and its commits to the remote named `origin`. `-u` (short for `--set-upstream`) records that `main` should track `origin/main`, so later pushes can use just `git push`. Your GitHub repository should use `main` as its default branch.


### Day 2: Visual assets and Blender pipeline

Publish the runtime images/videos/geometry, original scene sources and rendering tools. Ignore rules omit reference-only and superseded files automatically.

```sh
git add -- public/ blender/
git diff --cached --stat
git commit -m 'feat: add workspace assets and rendering pipeline'
git push
```

**What each command does on Day 2**

1. `git add -- …` selects files inside `public/` and `blender/`, including their subfolders. Git skips the untracked files covered by `.gitignore`; the source scenes and required published assets are included. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add workspace assets and rendering pipeline'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 3: Typing rules and key compositing

```sh
git add -- src/features/home/components/keyboard-compositor.ts src/features/home/components/keyboard-input.ts src/features/home/components/typing-session.ts
git diff --cached --stat
git commit -m 'feat: add typing session and keyboard input logic'
git push
```

**What each command does on Day 3**

1. `git add -- …` selects the typing-session rules, keyboard-input handling and key-compositing logic. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add typing session and keyboard input logic'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 4: Room camera and depth parallax

```sh
git add -- src/features/home/components/desk-scene.tsx src/features/home/components/room-camera-surface.tsx src/features/home/components/room-camera.ts src/features/home/components/room-parallax-layers.tsx src/features/home/components/room-parallax.ts src/features/home/components/workspace-renderer.ts
git diff --cached --stat
git commit -m 'feat: add room camera and depth-aware movement'
git push
```

**What each command does on Day 4**

1. `git add -- …` selects the room scene, rendering helpers, camera movement and depth-parallax code. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add room camera and depth-aware movement'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 5: Physical keyboard game

```sh
git add -- src/features/home/components/keyboard-key-surface.tsx src/features/home/components/typing-game.tsx src/features/home/components/typing-results.tsx
git diff --cached --stat
git commit -m 'feat: add keyboard game and typing results'
git push
```

**What each command does on Day 5**

1. `git add -- …` selects the visible keyboard game, key surfaces and typing-results components. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add keyboard game and typing results'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 6: Animated wallpapers

```sh
git add -- src/features/home/components/blue-white-wallpaper.tsx src/features/home/components/lake-wallpaper.tsx src/features/home/components/mountain-cycle.ts src/features/home/components/mountain-wallpaper.tsx src/features/home/components/rain-wallpaper.tsx src/features/home/components/winter-wallpaper.tsx
git diff --cached --stat
git commit -m 'feat: add animated wallpaper collection'
git push
```

**What each command does on Day 6**

1. `git add -- …` selects the animated wallpaper components and mountain color-cycle logic. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add animated wallpaper collection'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 7: Desktop windows and virtual text files

```sh
git add -- src/features/home/components/mac-desktop-model.ts src/features/home/components/mac-desktop.tsx src/features/home/components/mac-window.tsx src/features/home/components/terminal-text-editor.tsx src/features/home/components/text-documents.ts
git diff --cached --stat
git commit -m 'feat: add desktop windows and virtual text editor'
git push
```

**What each command does on Day 7**

1. `git add -- …` selects desktop behavior, window management, the terminal-style editor and virtual text-document storage. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: add desktop windows and virtual text editor'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 8: App integration and monitor finish

```sh
git add -- src/app/blog/page.tsx src/app/globals.css src/app/layout.tsx src/app/page.tsx src/app/projects/page.tsx src/components/mouse-click-sound.tsx src/features/home/components/computer-power.tsx src/features/home/components/monitor-finish.tsx src/features/home/components/photo-folder.tsx src/features/home/components/workspace-entrance.tsx
git diff --cached --stat
git commit -m 'feat: integrate desktop power and room experience'
git push
```

**What each command does on Day 8**

1. `git add -- …` selects app routes, shared styling, click sounds, power controls, monitor finish, the photo viewer and the component connecting the whole experience. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'feat: integrate desktop power and room experience'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 9: Regression tests

```sh
git add -- src/features/home/components/key-rendering.test.mjs src/features/home/components/keyboard-compositor.test.mjs src/features/home/components/keyboard-input.test.mjs src/features/home/components/mac-desktop.test.mjs src/features/home/components/monitor-finish.test.mjs src/features/home/components/mountain-cycle.test.mjs src/features/home/components/room-camera.test.mjs src/features/home/components/room-parallax.test.mjs src/features/home/components/text-documents.test.mjs src/features/home/components/typing-session.test.mjs src/features/home/components/workspace-markup.test.mjs src/features/home/components/workspace-power.test.mjs src/features/home/components/workspace-test-harness.mjs
git diff --cached --stat
git commit -m 'test: cover typing desktop power and visual assets'
git push
```

**What each command does on Day 9**

1. `git add -- …` selects the regression-test files and their shared test harness. Adding these files does not run the tests; run the verification commands below before committing. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'test: cover typing desktop power and visual assets'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


### Day 10: Documentation and final audit

```sh
git add -- README.md markdown/overalldiscript.md
git diff --cached --stat
git commit -m 'docs: document project and verify complete publication'
git push
```

**What each command does on Day 10**

1. `git add -- …` selects the main project README and the design-notes document. It does not automatically include other unstaged files; use the final audit below to check for anything missing. The `--` ends Git's options: everything after it is treated as a file or folder path. This prepares the next commit; it does not upload anything or remove the other days' files from your working folder.
2. `git diff --cached --stat` shows a summary of the staged changes compared with the last commit (or an empty starting point before your first commit). `--cached` means “look at staged changes”; `--stat` gives file names and change counts rather than the full text. Binary assets may show byte counts. To read the full staged text changes, also run `git diff --cached` before committing.
3. `git commit -m 'docs: document project and verify complete publication'` records all currently staged changes in your local history. `-m` supplies the commit message; the quotation marks keep its words together. The message describes this day's batch. This does not upload the commit to GitHub.
4. `git push` uploads your unpushed commits to the remote branch configured on Day 1 (`origin/main`). It does not stage or commit unsaved changes. If the push fails, your commit remains saved locally; read the error and resolve it before continuing.


## Final verification on Days 9–10

After Day 9 staging, run these checks before committing. On Day 10, run them in a **fresh clone** as well: the laptop contains ignored files that must not hide a missing runtime dependency.

```sh
npm ci
npm run lint
npm run typecheck
node --test src/features/home/components/*.test.mjs
npm run build -- --webpack
```

**What the verification commands mean**

These are Node/npm commands rather than Git commands; they check whether the published project works.

1. `npm ci` installs the dependency versions recorded in `package-lock.json`. It replaces an existing `node_modules` folder and fails if the lockfile and `package.json` disagree.
2. `npm run lint` runs the project's lint script to check code against its ESLint rules.
3. `npm run typecheck` runs TypeScript checks without generating application JavaScript.
4. `node --test src/features/home/components/*.test.mjs` runs the tests matching that file pattern with Node's test runner. `*` matches the test filenames in that folder.
5. `npm run build -- --webpack` runs the production-build script. The first `--` tells npm to pass the remaining option through to Next.js; `--webpack` chooses the Webpack bundler.


Before the final documentation commit, run `git ls-files --others --exclude-standard`. Every remaining file belonging to this snapshot must be staged in a meaningful batch; do not force-add ignored references or caches. `git status --short` should be clean after the final commit. Check `git ls-files` for accidental local files and confirm all needed public assets are present. After the final push, clone from GitHub into a separate folder and repeat the checks above, then manually check the room, camera paths, keyboard, wallpaper picker, editor save/reopen, Clean Up, drag to Trash and window restore.


**What the final Git audit commands mean**

- `git ls-files --others --exclude-standard` lists files Git is not tracking, while honoring `.gitignore` and other standard ignore rules. `--others` means untracked files. This helps find files that have not entered any commit yet; it does not list edits to files already tracked.
- `git status --short` gives a compact view of staged, unstaged and untracked changes. `??` means untracked; `A` means added; `M` means modified. The first of the two status columns describes the staging area, and the second describes changes in the working folder. No output means there are no reported changes.
- `git ls-files` lists tracked/indexed file paths, including newly staged additions. Check this list to see what Git has included; it does not upload or modify anything.
- `git remote -v` shows configured remote names and their fetch/push addresses. It is useful for confirming that `origin` points to the intended GitHub repository.
- `git clone https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git adarsholio-check` downloads the published repository into a new `adarsholio-check` folder. Run it from a separate parent folder, then enter the new folder and run the verification commands there. This checks the version available on GitHub rather than the full working copy on your laptop.

There is no background pushing automation. Open the project each day and carry out that day's batch (or ask the agent to carry it out). If you miss a day, resume with the next batch on the next actual day; the completion date moves accordingly.
