// SPDX-FileCopyrightText: 2026 The Stigvidd Authors
// SPDX-License-Identifier: MPL-2.0
//
// This Source Code Form is subject to the terms of the Mozilla Public License,
// v. 2.0. If a copy of the MPL was not distributed with this file, You can
// obtain one at https://mozilla.org/MPL/2.0/.

import { StyleSheet, TextStyle, ViewStyle } from "react-native";
import type { TestInstance } from "test-renderer";
import { Align, Edge, FlexDirection, Gutter, Justify, loadYoga, MeasureMode, Node } from "yoga-layout/load";

interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

interface TextRect extends Rect {
  // keep-comment: false when the text is wider than its room, so the phone shrinks, cuts or wraps it
  fits: boolean;
}

export interface MeasuredLayout {
  rect: (testID: string) => Rect;
  text: (content: string) => TextRect;
}

type Style = ViewStyle & TextStyle;
type Setter = (node: Node, value: never) => void;

// keep-comment: a semibold letter's width per font size, on the wide side: Jest has no fonts to measure with
const LETTER_WIDTH = 0.6;
const LINE_HEIGHT = 1.2;

const ALIGN = {
  center: Align.Center,
  "flex-start": Align.FlexStart,
  "flex-end": Align.FlexEnd,
  stretch: Align.Stretch,
};
const DIRECTION = { row: FlexDirection.Row, column: FlexDirection.Column };
const JUSTIFY = {
  center: Justify.Center,
  "flex-start": Justify.FlexStart,
  "flex-end": Justify.FlexEnd,
  "space-between": Justify.SpaceBetween,
};

// keep-comment: a value it does not know is refused, as an unknown key is
function oneOf<T>(values: Record<string, T>, value: string): T {
  const known = values[value];
  if (known === undefined) throw new Error(`layout.ts cannot lay out the value "${value}"; add it to its list`);
  return known;
}

const SETTERS: Record<string, Setter> = {
  flex: (node, value) => node.setFlex(value),
  flexGrow: (node, value) => node.setFlexGrow(value),
  flexShrink: (node, value) => node.setFlexShrink(value),
  flexBasis: (node, value) => node.setFlexBasis(value),
  flexDirection: (node, value) => node.setFlexDirection(oneOf(DIRECTION, value)),
  justifyContent: (node, value) => node.setJustifyContent(oneOf(JUSTIFY, value)),
  alignItems: (node, value) => node.setAlignItems(oneOf(ALIGN, value)),
  alignSelf: (node, value) => node.setAlignSelf(oneOf(ALIGN, value)),
  gap: (node, value) => node.setGap(Gutter.All, value),
  width: (node, value) => node.setWidth(value),
  height: (node, value) => node.setHeight(value),
  minHeight: (node, value) => node.setMinHeight(value),
  minWidth: (node, value) => node.setMinWidth(value),
  marginHorizontal: (node, value) => node.setMargin(Edge.Horizontal, value),
  marginVertical: (node, value) => node.setMargin(Edge.Vertical, value),
  borderWidth: (node, value) => node.setBorder(Edge.All, value),
  padding: (node, value) => node.setPadding(Edge.All, value),
  paddingHorizontal: (node, value) => node.setPadding(Edge.Horizontal, value),
  paddingVertical: (node, value) => node.setPadding(Edge.Vertical, value),
};

// keep-comment: style that moves no box, or that the text's own measure reads; any other key without a setter is refused, so a measure is never quietly wrong
const NO_LAYOUT =
  /^(color|backgroundColor|opacity|overflow|shadow\w+|border(Color|Style|\w*Radius)|font\w+|lineHeight|letterSpacing|text\w+|writingDirection)$/;

function applyStyle(node: Node, style: Style) {
  for (const [key, value] of Object.entries(style)) {
    if (value === undefined || NO_LAYOUT.test(key)) continue;
    const set = SETTERS[key];
    if (!set) throw new Error(`layout.ts cannot lay out the style "${key}"; add it to SETTERS`);
    set(node, value as never);
  }
}

function contentOf(element: TestInstance): string {
  return element.children.map((child) => (typeof child === "string" ? child : contentOf(child))).join("");
}

// keep-comment: once per test file; compiling it takes most of a measure's time
let engine: ReturnType<typeof loadYoga> | undefined;

// keep-comment: lays out a rendered element with Yoga, the engine React Native uses on the phone, in a parent of the given width
export async function measureLayout(root: TestInstance, width: number, fontScale = 1): Promise<MeasuredLayout> {
  engine ??= loadYoga();
  const yoga = await engine;
  const rects = new Map<string, Rect>();
  const texts = new Map<string, TextRect>();
  const placed: { element: TestInstance; node: Node; naturalWidth: number | null }[] = [];

  function build(element: TestInstance): Node {
    const node = yoga.Node.create();
    const style = (StyleSheet.flatten(element.props.style) ?? {}) as Style;
    applyStyle(node, style);

    if (element.type === "Text") {
      const fontSize = (style.fontSize ?? 14) * fontScale;
      const lineHeight = style.lineHeight ? style.lineHeight * fontScale : fontSize * LINE_HEIGHT;
      const naturalWidth = contentOf(element).length * fontSize * LETTER_WIDTH;
      node.setMeasureFunc((room, mode) => {
        const textWidth = mode === MeasureMode.Undefined ? naturalWidth : Math.min(naturalWidth, room);
        const lines = Math.min(Math.ceil(naturalWidth / textWidth), element.props.numberOfLines || Infinity);
        return { width: mode === MeasureMode.Exactly ? room : textWidth, height: lines * lineHeight };
      });
      placed.push({ element, node, naturalWidth });
      return node;
    }

    // keep-comment: an icon is a mock that keeps its size as a prop
    if (typeof element.props.size === "number") {
      node.setWidth(element.props.size);
      node.setHeight(element.props.size);
    }
    placed.push({ element, node, naturalWidth: null });
    element.children.forEach((child) => {
      if (typeof child !== "string") node.insertChild(build(child), node.getChildCount());
    });
    return node;
  }

  const parent = yoga.Node.create();
  parent.setWidth(width);
  parent.insertChild(build(root), 0);
  parent.calculateLayout(width, undefined);

  for (const { element, node, naturalWidth } of placed) {
    let left = 0;
    let top = 0;
    for (let at: Node | null = node; at; at = at.getParent()) {
      left += at.getComputedLeft();
      top += at.getComputedTop();
    }
    const size = { width: node.getComputedWidth(), height: node.getComputedHeight() };
    const rect = { left, top, right: left + size.width, bottom: top + size.height, ...size };
    if (typeof element.props.testID === "string") rects.set(element.props.testID, rect);
    // keep-comment: whole pixels, as Yoga rounds
    if (naturalWidth !== null) texts.set(contentOf(element), { ...rect, fits: naturalWidth <= size.width + 1 });
  }
  parent.freeRecursive();

  function lookUp<T>(found: Map<string, T>, name: string): T {
    const value = found.get(name);
    if (!value) throw new Error(`"${name}" is not in the measured element; it has: ${[...found.keys()].join(", ")}`);
    return value;
  }

  return { rect: (testID) => lookUp(rects, testID), text: (content) => lookUp(texts, content) };
}
