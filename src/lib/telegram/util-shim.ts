import { inspect as browserInspect } from "util/";

// The trailing slash bypasses Vite's exact bare-"util" alias.
export const inspect = Object.assign(browserInspect, {
  custom: Symbol.for("nodejs.util.inspect.custom"),
});
