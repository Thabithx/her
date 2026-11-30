# Romantic 3D Surprise Experience

An interactive, full-viewport 3D romantic experience featuring real-time webcam eye tracking, a dense studio-lit 3D botanical flower garden, Christina Perri's *"A Thousand Years"* background audio, a luminous pink glass-like 3D heart, and a cinematic photo and floating quote reveal.

## Stages

1. **Eye-Closing Instruction** (`eye_instruction`): Prompts `"Close Your Eyes For A Few Seconds..."` and starts MediaPipe Face Landmarker webcam tracking (with a graceful hold-to-close fallback if no camera is available).
2. **Eye-Closure Detection** (`eye_closing`): Tracks both eyes using Eye Aspect Ratio (EAR) and neural blink blendshapes continuously for 2 seconds.
3. **Eye-Opening Detection** (`eye_opening`): Signals completion and waits for your eyes to reopen.
4. **Magical Flower Explosion** (`flower_explosion`): Erupts a dense, layered 3D botanical garden (roses, peonies, cherry blossoms, tulips, white daisies, baby's breath sprays, and delicate wildflowers) alongside 2,600 volumetric floating petals, while fading in *"A Thousand Years"*.
5. **Central Spinning Heart** (`central_heart`): Reveals a glossy, luminous pink glass-like 3D heart with `"Tap To Pop"`.
6. **Heart Pop** (`heart_pop`): Bursts the heart into crystal shards, shockwave rings, and golden-rose stardust.
7. **Photo & Floating Quote Reveal** (`photo_reveal`): Launches floating 3D framed photographs from inside the heart alongside continuously drifting, fading romantic quotes.

## Customizing Photos & Quotes

- **Background Music**: Uses the official YouTube IFrame Player API (`videoId: CXkjMNHOBQI`) for Christina Perri – *"A Thousand Years (Lyrics)"* with fade-in and a minimal top-right pause/resume toggle.
- **Photos**: Replace `public/photos/memory-1.png` through `public/photos/memory-8.png` with your own photos (`.jpg`, `.png`, `.webp`), or update paths and captions in `src/data/memories.ts`. Any aspect ratio is cropped cleanly to fit.
- **Quotes**: Edit `ROMANTIC_QUOTES` in `src/data/memories.ts`.

## Running Locally

```bash
pnpm install
pnpm dev
```

Build for production:

```bash
pnpm run build
```
