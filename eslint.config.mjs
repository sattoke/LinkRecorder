import js from "@eslint/js";
import globals from "globals";
const shared = Object.fromEntries(
  "guidePath japaneseUI makeIcon applyTheme quickFormats archiveAction savedRecordings ancestors outputRows trimBranch setTarget removeTarget followTarget broadcast updateTitle openRow selection combinations dataFormats linkInfo formatLinks sensitive enqueue save session slot readLinks loadState replaceLinks sizeOf MAX_BYTES change record display copy page $ t decorate"
    .split(" ")
    .map((name) => [name, "readonly"]),
);
export default [
  js.configs.recommended,
  {
    files: ["src/*.js"],
    languageOptions: {
      sourceType: "script",
      globals: {
        ...globals.browser,
        ...globals.serviceworker,
        ...shared,
        chrome: "readonly",
      },
    },
    rules: {
      "no-redeclare": ["error", { builtinGlobals: false }],
      "no-unused-vars": ["error", { vars: "local" }],
    },
  },
  {
    files: ["tests/*.{js,cjs}"],
    languageOptions: {
      sourceType: "commonjs",
      globals: {
        ...globals.node,
        ...globals.browser,
        chrome: "readonly",
        enqueue: "readonly",
        change: "readonly",
        pending: "readonly",
      },
    },
  },
];
