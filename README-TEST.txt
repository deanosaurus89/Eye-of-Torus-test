Eye of Torus 2026.0.60 — local test
Commit: 92b8b888f9a4bf7e2dfc40738afbf440dfd2685f
Branch: cursor/dim-placement-060-6fc2 (PR #17)

This folder is the source tree only. It does not contain node_modules, dist, or .git.

1. Unzip
   unzip messwerk-3d-2026.0.60.zip
   cd messwerk-3d-2026.0.60

2. Install and start (Node.js required)
   npm install
   npm run dev

3. Open the local URL printed by Vite.
   It is usually http://localhost:5173/

4. Check the version.
   In the ribbon, the group labeled "Version" must read:
   Version 2026.0.60
   The same string is under Help › What's new.

To try the release: Start › Load sample, then create a distance and an angle.
The number sits on the dimension line, a dot is the anchor, and the annotation box is connected by a leader.
Drag an angle into a wedge other than the acute one (180−x or the opposite vertical angle).

npm test runs the unit tests. npm run build writes a production build to dist/.
