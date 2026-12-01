# plotly-touchcancel-repro

A minimal reproduction for a plotly.js bug: if the browser cancels a touch pan, plotly.js keeps the pan preview on screen. The traces then sit away from the positions that the axes give them.

plotly.js issue: [plotly/plotly.js#8220](https://github.com/plotly/plotly.js/issues/8220)

## What happens

On a cartesian plot with `dragmode: 'pan'`:

1. Touch the plot and pan about 150 px.
2. The browser cancels the touch. It sends `touchcancel` (and `pointercancel`) instead of `touchend`. A system gesture that takes over the touch does this, for example.
3. plotly.js sends no `plotly_relayout`. The plot stays translated by the pan offset, and `gd._dragdata` keeps the offset.
4. A double tap resets the axis ranges, but the trace layer stays 150 px to the right. Shapes, annotations and hover labels follow the axes, so they no longer line up with the markers. `Plotly.redraw` replays the stale drag while `gd._dragdata` is set.

With `dragmode: 'zoom'`, a cancelled touch leaves the zoombox on screen and `gd._dragdata` set.

**Expected:** a cancelled touch discards the preview. The plot looks the same as before the touch.

**Actual:** the preview stays. The red crosshair below is a shape at (5, 5). The hover label for (5, 5) is on the crosshair, but the marker for (5, 5) is 150 px to the right of it.

![plotly.js 4.3.1 after a cancelled pan and a double tap](screenshots/plotly-4.3.1-pan-after-double-tap.png)

## Run it

Needs Node 20 or later.

```bash
npm install
npx playwright install chromium
npm run repro        # pan, plotly.js 3.7.0 and 4.3.1
npm run repro:zoom   # box zoom, plotly.js 4.3.1
```

`repro.mjs` opens `index.html` in Chromium with touch emulation. It sends real touch input through the Chrome DevTools Protocol (`Input.dispatchTouchEvent`): `touchStart`, ten `touchMove` steps to 150 px, `touchCancel`, then a double tap. After each step it measures the pixel distance between the marker at (5, 5) and the position that the axis ranges give for (5, 5). The script exits with code 1 when the bug reproduces.

`index.html` loads plotly.js from `cdn.plot.ly` at an exact version (`?v=3.7.0`). To test another build, pass its URL: `node repro.mjs --src=file:///path/to/plotly.js/build/plotly.js`.

## Output

```
plotly.js 3.7.0 (3.7.0), dragmode pan
┌────────────────┬───────────────┬───────────────┬────────────┬───────────────┬───────────────┬────────────────────────┐
│ (index)        │ offset x (px) │ offset y (px) │ x range    │ _dragdata set │ zoombox shown │ plotly_relayout events │
├────────────────┼───────────────┼───────────────┼────────────┼───────────────┼───────────────┼────────────────────────┤
│ before         │ 0             │ 0             │ '-1 .. 11' │ false         │ false         │ 0                      │
│ afterCancel    │ 150           │ 0             │ '-1 .. 11' │ true          │ false         │ 0                      │
│ afterDoubleTap │ 150           │ 0             │ '-1 .. 11' │ false         │ false         │ 1                      │
└────────────────┴───────────────┴───────────────┴────────────┴───────────────┴───────────────┴────────────────────────┘
RESULT: bug reproduced. The cancelled drag left its preview or its drag state behind.

plotly.js 4.3.1 (4.3.1), dragmode pan
┌────────────────┬───────────────┬───────────────┬────────────┬───────────────┬───────────────┬────────────────────────┐
│ (index)        │ offset x (px) │ offset y (px) │ x range    │ _dragdata set │ zoombox shown │ plotly_relayout events │
├────────────────┼───────────────┼───────────────┼────────────┼───────────────┼───────────────┼────────────────────────┤
│ before         │ 0             │ 0             │ '-1 .. 11' │ false         │ false         │ 0                      │
│ afterCancel    │ 150           │ 0             │ '-1 .. 11' │ true          │ false         │ 0                      │
│ afterDoubleTap │ 150           │ 0             │ '-1 .. 11' │ false         │ false         │ 1                      │
└────────────────┴───────────────┴───────────────┴────────────┴───────────────┴───────────────┴────────────────────────┘
RESULT: bug reproduced. The cancelled drag left its preview or its drag state behind.

plotly.js 4.3.1 (4.3.1), dragmode zoom
┌────────────────┬───────────────┬───────────────┬──────────────────┬───────────────┬───────────────┬────────────────────────┐
│ (index)        │ offset x (px) │ offset y (px) │ x range          │ _dragdata set │ zoombox shown │ plotly_relayout events │
├────────────────┼───────────────┼───────────────┼──────────────────┼───────────────┼───────────────┼────────────────────────┤
│ before         │ 0             │ 0             │ '-1 .. 11'       │ false         │ false         │ 0                      │
│ afterCancel    │ 0             │ 0             │ '-1 .. 11'       │ true          │ true          │ 0                      │
│ afterDoubleTap │ -0            │ 0             │ '-0.74 .. 10.74' │ false         │ false         │ 1                      │
└────────────────┴───────────────┴───────────────┴──────────────────┴───────────────┴───────────────┴────────────────────────┘
RESULT: bug reproduced. The cancelled drag left its preview or its drag state behind.
```

## Versions

- plotly.js 3.7.0 and 4.3.1 (the latest release on 2026-12-01), from `cdn.plot.ly`
- Chromium 159.0.8154.6 through Playwright 1.65.1, Linux

## Where we saw it

[Jan-IngenHousz-Institute/open-jii#2571](https://github.com/Jan-IngenHousz-Institute/open-jii/pull/2571) draws sloped reference lines from the axis ranges. After a cancelled touch pan, the review measured 70.98 px between a line and the markers it belongs to, for 1.5 s, on three fresh charts.
