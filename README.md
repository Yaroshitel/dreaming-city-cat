# Dreaming City Cat & Last City Ghost — Destiny 2 Desktop Companions

Always-on-top, click-through, battery-optimized desktop companions inspired by *Destiny 2* (the 9 hidden **Dreaming City Cat Statues**, the **Starcat**, and a realistic front-view **Last City Shell Ghost**) plus Bungie's *Marathon* (**KAAL1** pink cat).

Both apps share one install and can run **independently or side-by-side** at the same time.

## Repository Structure
```
dreaming-city-cat/
├── cat/                        # Dreaming City Cat app (code + sounds/)
├── ghost/                      # Last City Ghost app (code + real in-game sounds/)
├── Start-DreamingCityCat.bat   # One-click launcher for Cat
├── Start-LastCityGhost.bat     # One-click launcher for Ghost
└── package.json                # Shared Electron dependency & npm scripts
```

## Setup on Any PC
1. Make sure [Node.js](https://nodejs.org/) is installed.
2. Clone the repository:
   ```bash
   git clone https://github.com/Yaroshitel/dreaming-city-cat.git
   cd dreaming-city-cat
   ```
3. Launch either (or both!) companions:
   - **Dreaming City Cat**: Double-click **`Start-DreamingCityCat.bat`**, or run `npm start`
   - **Last City Ghost**: Double-click **`Start-LastCityGhost.bat`**, or run `npm run start:ghost`

   *(Both `.bat` launchers automatically run `npm install` and download Electron on first launch.)*

## Dreaming City Cat (`cat/`)
- **Pet to Purr**: Brush/stroke your cursor continuously over the cat for ~2 seconds to make it lean in, close its eyes, and purr softly.
- **Click to Meow**: Left-click gently for a polite meow (with a 2.5s cooldown).
- **Drag Anywhere**: Click and drag the cat to perch it anywhere on top of your apps. Empty space around the cat is click-through. Press **`Ctrl + Shift + K`** anytime to summon it back to the bottom-right corner.
- **Present "A Small Gift" & Triumphs**: Petting gathers **Mint Resonance** (*"Smells faintly of mint"*). Right-click the cat to present *A Small Gift*, collect classic Dreaming City rewards (*Tigerspite*, *Twilight Oath*, *Waking Vigil*, etc.), and complete the **Remember Your Manners (9/9)** Triumph.
- **Appearance Options**: Right-click menu lets you switch between *Dreaming Slate*, *Awoken Marble*, *Starcat*, *Tower Tabby*, and ***Marathon Pink (KAAL1)*** — plus size, sound, and movable popup windows.

## Last City Ghost (`ghost/`)
- **Realistic Front-View Last City Shell**: True 4-pointed 3D pyramidal Destiny 2 silhouette with satin crimson-red plating, ivory-white chevron bands & laurel leaf decals, brushed metallic chrome optic bezel, recessed sapphire glass dome, and a cursor-tracking glowing cyan diamond eye.
- **Real In-Game Destiny 2 Ghost Audio**: Uses authentic in-game Ghost chirps (`chirp1–4.mp3`), Ghost Light/Revive scan wave (`scan.mp3`), and Exotic Engram drop chime (`triumph.mp3`), plus a gentle Traveler-Light resonance hum that auto-suspends when idle.
- **Hover / Stroke to Resonate**: Brush your cursor over Ghost for ~2 seconds to expand its shell plates, emit a soft Light hum + chirp, and curl its optic into a happy glow.
- **Click to Chirp**: Left-click for a real in-game Ghost chirp and shell flourish spin (2.5s cooldown).
- **Drag Anywhere**: Click and drag Ghost anywhere on your desktop; empty space is click-through. Press **`Ctrl + Shift + G`** anytime to summon it back near the bottom-right corner (offset beside the cat).
- **Deploy Ghost Scan & Triumphs**: Interacting charges **Traveler's Light**. Right-click Ghost to **Deploy Ghost Scan** (projects a holographic scan beam), discover 9 Destiny 2 telemetry signals, and complete **Ghost Stories (9/9)**.
- **Shell Options**: Defaults to the **Last City Shell**, with optional variants in the right-click menu: *Last City Shell*, *Damaged Shell*, *Icon Gold*, and *Generalist*.
