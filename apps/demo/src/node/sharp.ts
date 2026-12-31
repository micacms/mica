/** The demo makes no small previews: the photos of the example are small. */
export default Object.assign(
  () => {
    throw new Error("The demo makes no pictures.");
  },
  { cache() {}, concurrency() {} },
);
