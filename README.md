# Extent

A playable ringing room for English change ringing, in one HTML file. It has no dependencies and works offline.

Six bells can be rung in 720 different orders. Change ringers try to get through them from memory without ever repeating one, and between rows each bell can move by one place at most. Ringing every possible row exactly once is called an extent.

![The page: ropes, the method sheet, and a full board of 720 rows](docs/desktop.png)

## Try it

**[Play it in your browser](https://andrecarocha.github.io/extent/)**, or download [`extent.html`](extent.html) and open it offline.

- **Ring** plays any of 15 methods, with synthesised bells and moving ropes.
- **Take a rope** gives you one bell. Strike it with Space or a tap, and see how many milliseconds early or late you were.
- **Fill the board** runs through the touch in silence. The board has one square for each possible row, and repeated rows turn red.
- **Calling** lets you place bobs and singles yourself, or compose a true touch at random.

## The extents

`test/find-extents.js` searches for callings that ring every possible row once. It found one for 10 of the 15 methods, including 5,040 changes of Plain Bob Triples and of Grandsire Triples. The search looks for multi-part compositions: it fixes a part end, then looks for a path through the rows that remain once the parts are treated as equivalent. The engine tests prove each result again, row by row.

The search is random, so results differ between runs, and Triples may need a longer limit or several tries. It found none for Stedman Triples or Plain Bob Major in short runs. That doesn't mean none exist. Eight-bell methods are only searched when named, and the other three weren't tried.

## Development

```sh
npm install
npm run build          # src/ -> extent.html
npm test               # engine, method library and extent proofs
npm run test:browser   # drives the page in Google Chrome
npm run find-extents -- 20000 "Plain Bob Minor"   # time limit in ms, method name
```

Not tested on Safari, Firefox, a physical phone or real Bluetooth audio.

## Credits

Method names, notation and first-performance records come from the [Central Council of Church Bell Ringers method library](https://methods.cccbr.org.uk/), dated 22 December 2026. `test/extract.py` pulls the notation in `test/cccbr.json` from the library's XML.

Written by Claude (Anthropic) on a day off.

## License

The code is under the [MIT License](LICENSE). The method data belongs to its source, credited above.
