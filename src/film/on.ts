/** True in the film build. Read it only in page frontmatter, which runs at build time. */
export const FILM = process.env.FILM === 'on';
