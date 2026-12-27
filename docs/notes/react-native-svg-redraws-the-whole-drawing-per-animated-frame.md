# react-native-svg redraws the whole drawing for each frame in which one part of it moves

An `Animated.createAnimatedComponent(Circle)` driven by `useAnimatedProps` looks like a cheap UI-thread animation. It is
not: every prop change invalidates the surrounding `<Svg>`, which is then drawn again in full on the CPU.

- Android: `SvgView.invalidate()` recycles `mBitmap`, and the next `onDraw` calls `drawOutput()`, which allocates a new
  bitmap of the view's size and draws every child into it.
- iOS: `RNSVGNode invalidate` goes up to `RNSVGSvgView invalidate`, which calls `setNeedsDisplay`, so `drawRect:` runs.

Read in the source of react-native-svg 15.16.0. The effect on frame rate has not been measured on a device.

An endless pulse (`withRepeat(…, -1)`) inside a large drawing therefore costs a full redraw per frame for as long as the
screen is mounted, so do not put one there. Moving the pulse to an `Animated.View` over the drawing, animating only
`transform` and `opacity`, still looked jerky on a phone (2026-12-27), so the dot in
`app/src/components/achievements/own-trail/walking-dot.tsx` has no pulse. A short one-off animation inside a small
drawing is fine (`app/src/components/home/get-started-card.tsx`).

Related: [[app-component-testing-what-layout-can-be-asserted]]
