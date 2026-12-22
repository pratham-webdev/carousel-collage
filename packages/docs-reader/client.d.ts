declare module "*.md" {
  const doc: import("./render.js").Doc;
  export default doc;
}
