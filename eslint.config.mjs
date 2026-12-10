import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// Accessibility rules from eslint-plugin-jsx-a11y (bundled with eslint-config-next),
// raised to errors so inaccessible markup fails the build.
const a11yRules = Object.fromEntries(
  [
    "alt-text", "anchor-has-content", "anchor-is-valid", "aria-activedescendant-has-tabindex", "aria-props",
    "aria-proptypes", "aria-role", "aria-unsupported-elements", "click-events-have-key-events", "control-has-associated-label",
    "heading-has-content", "html-has-lang", "iframe-has-title", "img-redundant-alt", "interactive-supports-focus",
    "label-has-associated-control", "media-has-caption", "mouse-events-have-key-events", "no-access-key",
    "no-autofocus", "no-distracting-elements", "no-interactive-element-to-noninteractive-role",
    "no-noninteractive-element-interactions", "no-noninteractive-element-to-interactive-role",
    "no-redundant-roles", "no-static-element-interactions", "role-has-required-aria-props",
    "role-supports-aria-props", "scope", "tabindex-no-positive",
  ].map((r) => [`jsx-a11y/${r}`, "error"]),
);

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: ["**/*.tsx"], rules: { ...a11yRules, "jsx-a11y/label-has-associated-control": ["error", { assert: "either" }] } },
  globalIgnores([".next/**", "out/**", "build/**", "coverage/**", "next-env.d.ts"]),
]);

export default eslintConfig;
