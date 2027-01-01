# The film draws its objects with WebGL

The home page is becoming a short film: objects on a lit table that a visitor searches with a torch, runs with the pointer and freezes into printed posters. We draw each object as a distance field in a WebGL 2 fragment shader, written by hand. This replaces the earlier rule that the site uses no WebGL.

## Considered options

- **Recorded video or picture sequences.** They cannot answer the pointer, and 14 scenes would not fit in the 3 MB limit.
- **A 3D library such as three.js.** It adds a dependency and model files for what a few lines of shader per object already do.
- **CSS and SVG.** No real light, shadow or camera.

## Consequences

- A browser without WebGL 2, or too slow for it, needs finished pictures instead, with the same words and buttons.
- Each new project in the film needs an object written as shader code.
- The shaders compile on the visitor's device, so the first scene waits for them.
