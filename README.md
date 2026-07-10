# person dialogue site

Interactive 3D character with branching dialogue and an "examine head" video moment.

## Files
- `index.html`  — page structure (rarely needs edits)
- `style.css`   — bubble / button / overlay styling
- `dialogue.js` — **YOUR CONVERSATION LIVES HERE** (see comments inside)
- `main.js`     — 3D scene + dialogue engine; tunable values at the top
- `person.glb`  — the character model
- `assets/head-contents.mp4` — the video shown when a dialogue node has
  `action: "examine"`. The included file is a placeholder test pattern:
  REPLACE IT with your own mp4 (keep the same filename, or update the
  `src` in index.html).

## Working locally (VS Code)
1. Open this folder in VS Code.
2. Install the "Live Server" extension.
3. Right-click `index.html` -> "Open with Live Server".
   (A local server is required — the .glb won't load from file://)
4. Edit `dialogue.js`, save, and the browser reloads automatically.

## Deploying for Readymag
Host the whole folder (Netlify Drop: drag the folder in; or GitHub Pages),
then embed in a Readymag Code widget:

    <iframe src="https://YOUR-URL/" style="width:100%;height:100%;border:0"></iframe>

Custom code renders only in Readymag Preview / published mode.
