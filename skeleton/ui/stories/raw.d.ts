/** Vite's `?raw` import: the text of a file. Used by the foundations story to read tokens.css. */
declare module "*?raw" {
  const content: string;
  export default content;
}
