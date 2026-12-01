# jgab library catalog

`libraries/catalog.json` lists every original version of Jan Gabrielsson's
QuickApp libraries (fibaroExtra, EventLib, QwikChild) with a fingerprint and a
link pinned to the commit in his repository. **It contains no library code.**
The SHS Doctor uses it to recognise the version inside a QuickApp and to offer
the approved one (the newest that stayed unchanged for 14 days).

Fingerprint: sha256 of the file text with LF line ends, no trailing spaces on
any line and exactly one final line end.

Rebuild:

    # clones with full history of jangabrielsson/fibemu, plua, flua, TQAE,
    # EventRunner5, EventRunner6, EventRunner7, QuickAppManager, HC3_mcp, hc3-vfs
    JGAB_REPOS=/path/to/clones python3 tools/libraries/scan.py
    python3 tools/libraries/build.py
