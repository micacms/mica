/**
 * Changes to the dependency lists of other packages, for `rush install` and `rush deploy`.
 *
 * sharp also gets its WebAssembly build, which runs on every platform of the image. sharp takes it only when the
 * native build is not there, and deploy.json leaves that one out. Its version is always the version of sharp.
 */
module.exports = {
  hooks: {
    readPackage(manifest) {
      if (manifest.name === "sharp") manifest.dependencies["@img/sharp-wasm32"] = manifest.version;
      return manifest;
    },
  },
};
