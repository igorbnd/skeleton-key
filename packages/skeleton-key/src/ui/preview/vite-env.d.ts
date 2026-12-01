// Vite asset-URL imports (`?url`). The kit's own tsconfig does not load vite/client types.
declare module '*?url' {
  const url: string;
  export default url;
}
