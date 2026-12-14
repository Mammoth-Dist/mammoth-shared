Check the UI change from this session against the app's existing look before showing Jared.

1. Run the app's demo (see this repo's CONTEXT.md) and screenshot the changed screen and the closest existing screen, in dark and light, at about 1400 px and 390 px wide. Use Playwright if it's available; otherwise say so and check the code only.
2. Compare them against the design rules and the "Copy these" examples in ../CONTEXT.md:
   - header is the kit's `<mammoth-header>`, page title a lowercase h1 in `.page-head`
   - labels use `.label`; no Title Case headings, banners or hero blocks
   - mono font only for numbers and codes
   - only kit CSS variables and classes; no new hex colours; works in dark mode
   - points as `m-tag` (0 pts plain grey, no box)
   - filters and sorts in column headers; lists scroll inside their card
   - spacing, card padding and font sizes match the neighbouring screen
3. Fix anything that doesn't match, then list in a few lines what you checked, what you fixed, and where the screenshots are.
