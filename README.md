# SHS Z-Wave Dictionary

Parameter data for Z-Wave devices, used by the **SHS System Doctor** QuickApp (Fibaro HC3)
to explain, check and template device configuration parameters.

## Contents

| Path | What it is |
|---|---|
| `index.json` | List of manufacturers (`0xMMMM` id → name, file, number of models, size) |
| `manufacturers/0xMMMM.json` | All device models of one manufacturer with their configuration parameters |
| `tools/builddict.js` | Script that regenerates the files from the Z-Wave JS device database |

A QuickApp downloads `index.json` and then only the manufacturer files it needs, e.g.
`https://raw.githubusercontent.com/GIGS1975/SHS_ZWAVE_DICTIONARY/main/manufacturers/0x010f.json`.

## Format (format 2)

```
{ "mfr": "0x010f", "name": "Fibargroup",
  "devices": [ { "label": "FGMS-001", "desc": "Motion Sensor",
                 "match": [ { "t": "0x0801", "i": "0x1002", "fw": ["3.2","255.255"] } ],
                 "params": [ { "n": 2, "l": "After Motion Blind Time", "s": 1,
                               "min": 0, "max": 15, "d": 15, ... } ] } ] }
```

Parameter keys: `n` number, `m` bit mask (partial parameter), `l` label, `ds` description,
`s` size in bytes, `min`/`max`, `d` default, `u` unit, `us` unsigned, `ro` read-only,
`wo` write-only, `pu` purpose tag, `nm` no manual entry (options only), `o` options `[value, label]`,
`fv` firmware range `[from, to)` in which the parameter exists (`from` inclusive, `to` exclusive,
`null` = open). A parameter without `fv` exists on every firmware the model covers. The same
parameter number can appear more than once with different `fv` ranges when its definition changes
between firmware versions.

Device matching: manufacturer id (file) + product type `t` + product id `i`
(from the HC3 `productInfo`), optionally limited to a firmware range `fw`.

## Source and licence

Generated from the **Z-Wave JS device database** (`@zwave-js/config`), see `index.json` for the
exact version. The Z-Wave JS configuration files are published under the MIT licence;
see `LICENSE`. Thanks to the Z-Wave JS project and its contributors.
