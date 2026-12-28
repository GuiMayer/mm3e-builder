# Character portraits

Click the person or portrait icon in the character sheet header to open the editor. The preview can be enlarged; Choosing a new image does not modify the character sheet until you click **Save portrait**. Cancel keeps the previous portrait.

## Image link

Enter a direct HTTPS address for the image and upload the preview. When saving, `header.portraitUrl` accompanies the JSON of the character sheet, along with the docking mode when it was chosen. The image is in a separate IndexedDB database whenever the server allows you to download it.

The app uses this local copy for subsequent opens. **Update image** allows you to renew the content when the address remains the same. In another browser, the app tries to download again from the exported address.

Some servers allow showing the image, but block the download via CORS. In these cases, the editor informs **Available only via link; no offline copy**. You can save the link after the preview loads. The image depends on connection and server availability. Links that do not load cannot be applied by the editor. Local files are an alternative.

## File for this device

The warning appears before the selection:

> This image will be saved in this browser only. To take it to another browser
> or device, choose to include images when exporting the character sheet or draft
> in ZIP. Isolated JSON and JSONL do not include images. If you clear the data
> from the website, you can restore it via ZIP or upload it again.

The app reads the file locally. The image is associated with the character's persisted identifier in IndexedDB. The header identifies the **Local** mode. When exporting, you choose between the isolated data and a ZIP package that also carries the image.

Changing a link per file removes the previous address from the character sheet. A local image receives no path, base64, or media reference within JSON.

## ZIP export and import

**Export** asks if you want to include the portrait when the character sheet has an associated local image. **Export Draft** asks a single question for all local images of exported tabs. You can cancel, export just JSON/JSONL or include the images in ZIP. The choice only applies to that export. Without a local portrait, the download maintains the usual format and does not display the question. Portraits by URL continue to be represented by the link, without including their cache in the ZIP.

Use **Import** for character ZIP and **Import Draft** for draft ZIP. The import applies the same validations, reviews and choices as the original formats. When updating a character sheet, the package portrait replaces the local portrait of that identity; when opened as a copy, it is associated with the new identity, preserving the original. Images missing from the package do not delete local portraits. The draft retains your tabs, active selection, and resource library.

The ZIP contains `manifest.json`, `character.json` or `draft.jsonl`, and the files in `portraits/`. The manifest uses format `mm3e-portrait-bundle`, version `1`, type `character` or `draft`, `dataFile`, and `{ characterId, path, mime }` associations. The internal JSON/JSONL is the same as that used in the isolated export; can be extracted and imported by previous versions of the app, without transporting the images. Automatic recovery and pre-upgrade backups continue in JSONL.

Before recording, the importer validates structure, names, associations, actual format, and decoding of all images. Limits: 100 MiB for ZIP, 200 MiB after unzipping, 20 MiB JSON/JSONL, 1,000 files, and image limits below. Incomplete packages or packages with additional files are not accepted. Previous data and associations are restored if a persistence step fails; IndexedDB and localStorage do not constitute a single transaction. Images already limited to 1024 pixels are preserved without further recompression; Thumbnails are regenerated in the target browser.

## Image fitting

Before saving, choose **Keep with borders** (entire image, proportion preserved), **Crop to center** (fills with center crop, without distortion) or **Stretch to fill** (fills the entire space, being able to change the aspect ratio). The preview uses the same frame component as the character sheet, with the same borders, background and proportion of available space in the current screen width. Zooming in preserves this aspect ratio. The original image remains available and cropping is non-destructive. The same snap is used in the header and PDF.

You can open an existing portrait and save just the snap change, without reloading the image. Cancel keeps the previous choice. `header.portraitFit` stores only `contain`, `cover` or `fill` and tracks JSON copies and export. Contains no image or reference to local file. Without this field, portrait shows the entire image with borders.

## Persistence, copies and limits

- Renaming or reloading the character sheet keeps the portrait local.
- Duplicating a character sheet or importing as a copy associates the known local image with the new character. Replacing/removing a copy does not change the original.
- Closing a tab maintains the association to undo the closure or reimport the same identity in this browser.
- **Remove** detaches the portrait from that character and restores the icon.
- **Clearing all local data** also clears the portrait bank. The confirmation text includes this information.
- IndexedDB is neither backup nor synchronization. Persistence requested from the browser may be denied, and manually cleaning the site removes the images.
- JPEG, PNG and WebP: limit of 10 MiB file and 20 megapixels. Images are reduced to a maximum of 1024 pixels on the longest side; Thumbnails use up to 256 pixels.
- The character sheet portrait uses a fixed aspect ratio of 3:4 (width:height). In interface, it measures 160 × approximately 213 pixels on desktop/tablet and 120 × 160 pixels up to 768 pixels wide. The frame remains aligned to the top and does not change when fields break lines or details are opened. The editor preview uses the same aspect ratio and can be enlarged; the three docking modes are still available.
- The character sheet's undo/redo history continues to cover the link as a header field; local files are independent operations in the image database.

## PDF and compatibility

In PDF customization, check **Include portrait**. This option starts off disabled and is saved alongside existing export preferences. The portrait is next to the entire header (name, details and point summary), with 112 pixels in width and height accompanying this section. The base of the portrait is aligned with the bottom separation line, even in pencil fill mode. The exporter applies the snap to the copy used in the PDF, without changing the original media; the remainder of the document remains selectable text. The PDF and exported HTML can embed the image; the JSON remains without bytes. If the image is unavailable for rendering, the app warns you and generates a character sheet without a portrait. The PDF text remains selectable. Legacy PDF exporter with fixed form does not include portraits.

Character sheet schema **2.2.0** added `header.portraitUrl` and `header.portraitFit`, both optional. Schemas 1.0.0, 2.0.0 and 2.1.0 continue to be accepted, without mass migration. An unlinked character sheet does not automatically receive portrait fields. No abilities, powers, resources, rules or calculations are changed. Previous versions of the app may discard the URL when re-exporting, preserving the game data they support. ZIP does not add fields or change the current version of the character sheet schema (2.3.0).
