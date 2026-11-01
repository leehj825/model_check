# CMF: the common model file (version 1)

A `.cmf` file holds one rigged, skinned character: its bones, rest pose, mesh, skin weights and textures. It is meant to be read
by any game or tool. The reader in `src/cmf.js` has no dependencies and can be copied as it is (`decodeCmf`, `encodeCmf`).

## Layout

All numbers are little-endian.

| Offset | Size | Field |
| --- | --- | --- |
| 0 | 4 | the magic `CMF1` |
| 4 | 4 | `u32` version (1) |
| 8 | 4 | `u32` header length H |
| 12 | H | the header: UTF-8 JSON |
| 12 + H | rest | the binary data: streams and textures, each at the byte offset given in the header |

## The header (JSON)

```json
{
  "format": "cmf", "version": 1, "name": "Kyle", "nv": 3319, "nt": 4640, "headTop": 1.8,
  "bones": ["hips", "torso", "head", "hipL", "..."],
  "parents": { "hips": null, "torso": "hips", "head": "torso", "hipL": "hips", "...": "..." },
  "joints": { "hips": [0, 0.95, 0], "...": [0, 0, 0] },
  "streams": {
    "position":   { "type": "float32", "per": 3, "count": 3319, "offset": 0,     "length": 39828 },
    "normal":     { "type": "float32", "per": 3, "count": 3319, "offset": 39828, "length": 39828 },
    "uv":         { "type": "float32", "per": 2, "count": 3319, "offset": 0, "length": 0 },
    "skinIndex":  { "type": "uint8",   "per": 4, "count": 3319, "offset": 0, "length": 0 },
    "skinWeight": { "type": "float32", "per": 4, "count": 3319, "offset": 0, "length": 0 },
    "index":      { "type": "uint32",  "per": 3, "count": 4640, "offset": 0, "length": 0 }
  },
  "textures": { "base": { "mime": "image/jpeg", "offset": 0, "length": 0 }, "emissive": { "mime": "image/jpeg", "offset": 0, "length": 0 } }
}
```

The example's offsets and lengths are placeholders; read them from a real file's header.

- `bones`: the bone names. A skin index refers to a position in this list.
- `parents`: each bone's parent, `null` for the root (`hips`). Parents come before their children.
- `joints`: the rest position of each bone in metres, in the model's own space: feet at y = 0, facing +z, Left at +x.
- `headTop`: the height of the top of the head in metres.
- `streams`: each stream is a typed array of `count` items of `per` values, read from `length` bytes at `offset`.
  - `position`: vertex positions in metres.
  - `normal`: unit normals.
  - `uv`: texture coordinates (v = 0 at the top of the image, as in glTF).
  - `skinIndex`: up to four bone indices per vertex (into `bones`).
  - `skinWeight`: the weight of each of the four, summing to 1 per vertex.
  - `index`: triangles, three vertex indices each.
- `textures`: optional. `base` is the base colour and `emissive` the glow map, each as encoded image bytes (`mime`) at `offset`.

## Versions

A reader must refuse a file whose version is higher than it knows. A file that is missing a stream should be treated as having
no such data (for example, no `uv` means untextured).
