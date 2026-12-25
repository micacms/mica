import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { allFolders, foldersIn, isBelow, pathIn, toFolder, withoutExtension } from "../src/lib/media-folder.ts";

const PATHS = ["/media/logo.svg", "/media/tours/ridge/a.jpg", "/media/tours/ridge/b.jpg", "/media/tours/c.jpg", "/media/tours-old/d.jpg"];

describe("the folders of the library", () => {
  it("lists the folders in a folder, with the files in and below each", () => {
    assert.deepEqual(foldersIn(PATHS, ""), [
      { folder: "tours", name: "tours", count: 3 },
      { folder: "tours-old", name: "tours-old", count: 1 },
    ]);
    assert.deepEqual(foldersIn(PATHS, "tours"), [{ folder: "tours/ridge", name: "ridge", count: 2 }]);
    assert.deepEqual(foldersIn(PATHS, "tours/ridge"), []);
  });

  it("does not take a folder with a longer name for one below", () => {
    assert.equal(isBelow("/media/tours-old/d.jpg", "tours"), false);
    assert.equal(isBelow("/media/tours/ridge/a.jpg", "tours"), true);
    assert.equal(isBelow("/media/logo.svg", ""), true);
  });

  it("names every folder, also one that has only folders", () => {
    assert.deepEqual(allFolders(["/media/a/b/c.jpg", "/media/d.jpg"]), ["a", "a/b"]);
  });

  it("builds the path of a file at the top and in a folder", () => {
    assert.equal(pathIn("", "a.jpg"), "/media/a.jpg");
    assert.equal(pathIn("tours/ridge", "a.jpg"), "/media/tours/ridge/a.jpg");
  });
});

describe("withoutExtension", () => {
  it("leaves out the extension that the file has", () => {
    assert.equal(withoutExtension("salon.jpeg", ".jpeg"), "salon");
    assert.equal(withoutExtension("Salon.JPG", ".jpeg"), "Salon");
    assert.equal(withoutExtension("plan.pdf", ".PDF"), "plan");
  });

  it("keeps every other name", () => {
    for (const [name, extension] of [["salon", ".jpg"], ["dr.meier", ".jpg"], ["plan.pdf", ".jpg"], ["readme", ""]] as const) assert.equal(withoutExtension(name, extension), name);
  });
});

describe("toFolder", () => {
  it("makes a folder name from what the editor typed", () => {
    assert.equal(toFolder("Cities / Port of Hamburg", []), "cities/port-of-hamburg");
    assert.equal(toFolder("/tours/", []), "tours");
    assert.equal(toFolder("  ", []), "");
  });

  it("keeps the form of a folder that is there", () => {
    assert.equal(toFolder("tours/new one", ["Tours"]), "Tours/new-one");
    assert.equal(toFolder("img_2024", ["IMG_2024"]), "IMG_2024");
  });

  it("refuses a part without a letter or a digit", () => {
    assert.equal(toFolder("tours/../secrets", ["tours"]), null);
    assert.equal(toFolder("tours//x", ["tours"]), null);
  });
});
