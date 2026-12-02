// Jest's babel transform with the React Compiler on, as Metro runs it (app.json experiments.reactCompiler).
// A module rather than inline options: Jest sends inline options to its workers as JSON, which drops `sources`.
const path = require("node:path");
const expoPreset = require("jest-expo/jest-preset");

const [babelJestPath, babelOptions] = expoPreset.transform?.["\\.[jt]sx?$"] ?? [];
if (typeof babelJestPath !== "string" || !Array.isArray(babelOptions?.presets) || babelOptions.presets.length !== 1) {
  throw new Error("jest.transformer.js: jest-expo's babel-jest transform changed shape; update this file to match it.");
}
const [expoBabelPreset] = babelOptions.presets;
const { createTransformer } = require(babelJestPath);

const APP_SOURCE = path.join(__dirname, "src") + path.sep;
const TEST_ONLY = /[\\/](__tests__|__mocks__|test)[\\/]|\.test\.[jt]sx?$/;

// Compiles app code only, as Metro does; test files and mocks stay plain.
function isCompiledSource(filename) {
  return filename.startsWith(APP_SOURCE) && !TEST_ONLY.test(filename.slice(APP_SOURCE.length - 1));
}

module.exports = createTransformer({
  ...babelOptions,
  presets: [[expoBabelPreset, { "react-compiler": { sources: isCompiledSource } }]],
  caller: { ...babelOptions.caller, supportsReactCompiler: true },
});
