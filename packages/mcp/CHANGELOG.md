# Change Log - @micacms/mcp

This log was last generated on Sat, 02 Jan 2027 16:51:36 GMT and should not be manually modified.

## 0.22.0
Sat, 02 Jan 2027 16:51:36 GMT

### Updates

- The tests remove their temporary folders.

## 0.21.1
Fri, 01 Jan 2027 22:51:35 GMT

_Version update only_

## 0.21.0
Fri, 01 Jan 2027 08:01:46 GMT

### Updates

- The README names the command with the package name.

## 0.20.1
Thu, 31 Dec 2026 16:08:34 GMT

_Version update only_

## 0.20.0
Thu, 31 Dec 2026 15:11:30 GMT

_Version update only_

## 0.19.2
Wed, 30 Dec 2026 23:01:43 GMT

_Version update only_

## 0.19.1
Wed, 30 Dec 2026 22:16:49 GMT

_Version update only_

## 0.19.0
Wed, 30 Dec 2026 15:25:51 GMT

_Version update only_

## 0.18.1
Tue, 29 Dec 2026 07:32:03 GMT

_Version update only_

## 0.18.0
Mon, 28 Dec 2026 10:17:12 GMT

_Version update only_

## 0.17.0
Fri, 25 Dec 2026 14:30:05 GMT

### Minor changes

- Breaking: `upload_media` takes `folder` in place of `directory`, and gives the file that is there, with `existing`, for the same bytes. Media paths start with `/media/`.
- A save through MCP answers with the problems that stop the publication of the draft, and names a tag in a text that is no block.

### Patches

- Security: Hono is 4.13.26 or newer.
- `describe_model` gives the blocks of the model.
- An agent can read and write a `blocks()` field. `describe_model` gives each block one time.
- `describe_model` describes a place as a GeoJSON Feature.
- `describe_model` describes a media value as an object: `{ path }`, or `{ path, alt }`.
- `describe_model` says how a block in rich text is written.
- upload_media says when to give a folder: without one, the file goes into the main folder.

### Updates

- Only a test changed.

## 0.16.4
Mon, 07 Dec 2026 09:13:34 GMT

_Version update only_

## 0.16.3
Sun, 06 Dec 2026 15:54:41 GMT

_Version update only_

## 0.16.2
Tue, 10 Nov 2026 04:42:58 GMT

_Version update only_

## 0.16.1
Fri, 30 Oct 2026 14:29:32 GMT

### Updates

- The package homepage is mica.build.

## 0.16.0
Tue, 27 Oct 2026 16:53:31 GMT

### Minor changes

- On a multilingual site, list_entries gives the missing translations of each entry, and its option missing lists the entries that miss one locale.

## 0.15.0
Mon, 26 Oct 2026 14:15:44 GMT

### Minor changes

- Breaking: the tools take and give id in place of slug: get_entry({ collection, id }), save_entry, delete_entry, find_references, reorder_entries({ ids }), and the id of each entry in list_entries and get_entry.

## 0.14.0
Sun, 25 Oct 2026 18:05:04 GMT

_Version update only_

## 0.13.0
Sat, 24 Oct 2026 13:39:21 GMT

_Version update only_

## 0.12.0
Mon, 19 Oct 2026 07:02:35 GMT

### Patches

- An MCP tool writes a full or read-only disk to the log as an error, as the editor does.

## 0.11.0
Sun, 18 Oct 2026 06:05:29 GMT

### Minor changes

- upload_media takes GPX, KML, GeoJSON, ZIP and CSV files, and a list of types in accept.
- describe_model names the reference sets, and find_reference_items searches their items.
- While a newer content model cannot be read, the tools that write refuse with a message that says why; the tools that read go on.

### Patches

- describe_model says that a coordinates value can have a zoom.

### Updates

- Run the tests without a build first.

## 0.10.0
Thu, 15 Oct 2026 04:37:22 GMT

### Minor changes

- New package: the Mica tools for agents over the Model Context Protocol (2026-07-28, and the 2025 revisions). Agents read the model and the content, save drafts with revisions, upload media, and publish only when allowed.

