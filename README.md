# Adarsholio

An interactive portfolio built with Next.js, React and TypeScript, set in a vintage computer room rendered with Three.js.

Click the monitor to enter the desktop, or the keyboard to play **typetypetype**. Drag the drawer handle, spin the chair, or pull the light chain. The convex mirror offers an optional webcam view after you select Enable Camera. Turning off the lights stops the webcam. The desktop includes Photo, animated wallpapers, movable windows, sidebar minimization, Calculator and a terminal-style Text Editor. Saved `.txt` documents stay inside the simulated computer in browser localStorage; they can be reopened, moved to Trash and restored. They are not downloaded to the host computer.

The default wallpaper is Mountain day & night. Other choices include Dusk lake, Blue & white, Winter forest lake and Psychedelic rain. Shutdown returns along the original camera route. Reduced-motion settings are respected.

## Run locally

Use Node.js 26 or newer for the project's TypeScript-based test imports.

```sh
npm ci
npm run dev
```

Open http://localhost:3000. Browser-local text documents and settings are specific to that browser and site origin.

## Checks

```sh
npm run lint
npm run typecheck
npm test
npm run build -- --webpack
```

Webpack is useful in environments that restrict the local process/port access used by Turbopack.

## Project files

- `src/app/`: app routes, layout and styles.
- `src/features/home/components/`: room camera, typing game, desktop and wallpaper components, with regression tests.
- `public/` contains the room model, baked lighting, keyboard layout, wallpapers, photographs, icons and sound.

The room loads `public/workspace/Light_On.glb` for both lighting states. Camera movement and lighting changes run in the browser. The build uses the supplied assets directly and requires no Blender installation.
