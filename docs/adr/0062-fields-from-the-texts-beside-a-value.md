# 62. The preview finds the field of a value from the texts beside it

**Status:** Accepted. Replaces the reading of the templates in [37](0037-live-preview.md).

## Context

A text on a page carries an invisible marker with its field ([37](0037-live-preview.md)). A date, a number or an option cannot. Its template says which key it shows, `tour.altitude`, but not of which entry. A page shows many entries, and a website often makes its own objects from them, so the place on the page is a bad guess: a wrong field is worse than none. A website must not change its templates for the preview, and gets no attribute or function to write.

## Decision

- The texts of an object say where the object is from. When `tour.title` carries the marker of `title` of the entry `alps`, then `tour.altitude` is the field `altitude` of `alps`. This is also true for an object that the website copied field by field. The name of the text must be the one in its marker, and all texts of the object must be of one document. Else the value has no field.
- Before Astro or Vue compiles a template of the website, Mica adds to each element what its expressions read: `data-mica-fields={__mica.fields([tour, ["altitude"]])}`. This happens in memory and only in the preview, the same in `astro dev` and in the bundle ([60](0060-preview-pages-from-a-bundle.md)). The call runs with the page, and its result is the complete field: document, entry and path. In the page, the script only checks that the model has the path.
- The step at compile time knows names and keys only. It also writes what a variable was made from: `const { altitude } = tour` gives `[altitude, [], { is: [tour, ["altitude"]] }]`. When the page renders, this counts only if the variable still has the same value. So a search, a filter or a later change cannot give the field of another entry.
- An item of a loop without a text of its own, such as opening hours, has its row from its place in the list.
- A value that is computed from fields, such as a formatted date, has these fields. A part of it has a field only when there is one that it can be.
- The props of a component are from several places. The element that uses the component says the field of each prop (`data-mica-props`), in the order of the attributes, and the component looks there. What stands inside the component is a field of the element with its `<slot>`. For a component of a package, which Mica does not compile, the element that gets the attribute offers all of them.
- An Astro component does not find Mica's attribute in its own props. Vue passes attributes on to the root element, so a component there gets it under a next name (`data-mica-props-1`), and an element says with `data-mica-known` that the attribute is not for it.
- An element offers first a value that nothing else on the page stands for, then a text, such as a label for a screen reader.
- Vue is read with the compiler of the website's own Vue, in files with `<script setup>`. Mica has no dependency on it.

## Consequences

- An object without any text, a renamed field that the website's code makes (`{ height: data.altitude }`) and a value that is only in the code of another module have no field. The element cannot be clicked, and the field is in the form.
- The website's code can change a value and keep its name: `{ ...tour, price: tour.price / 100 }`, a list of an entry that it sorts in place, or an object of its own that it changes later. This gives the field that has the name, also when the value is another one. The same is true for an object that code makes from the props of a component (`structuredClone(Astro.props)`), and for a part of what a function makes from one field and other values.
- `tour.isOpen ? tour.price : "Sold out"` has the field `price` in both cases: the text is there in place of it.
- Mica does not read the templates of other frameworks, such as React and Svelte. Such a component has a mark only when it gives its other props to its element.
- A Vue component that lists its `$attrs` also finds Mica's attribute there, in the preview only.
- The marks make a page of the preview larger, by about a sixth on a large website. The pages of a build do not change.
- Change this decision when: the content of Astro can carry the origin of each value.
