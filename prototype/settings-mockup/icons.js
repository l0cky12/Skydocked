import { PATHS } from "../chat-mockup/app.js";
import { paths } from "../../app/src/lib/icon-paths.ts";
Object.assign(PATHS, { ...paths, ...PATHS }, {
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.8"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3M12 14.5v2"/>',
  warn: '<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.2h.01"/>', info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.8h.01"/>',
  plugin: '<path d="M9 3v5M15 3v5M6.5 8h11v3.5a5.5 5.5 0 0 1-11 0zM12 17v4"/>', box: '<rect x="3.5" y="4.5" width="17" height="6.5" rx="2"/><rect x="3.5" y="13" width="17" height="6.5" rx="2"/><path d="M7 7.75h.01M7 16.25h.01"/>', memory: '<path d="M5 4.5h11.5A2.5 2.5 0 0 1 19 7v13l-4.5-3H5zM8.5 9h7M8.5 12.5h4.5"/>',
});
