// One fault for each check: what to look for in the built file, and what to put there.
export const BREAKS = {
  list: ["Word wrap", "Wrap"],
  words: ["Wrap long lines", "Wrap ${long} lines"],
  press: ["testMic:", "testMicGone:"],
  search: ["Check spelling while typing", "Mark wrong words"],
  keys: ['"Escape"', '"Esc"'],
  question: ["</style>", "#paper .sure .btns{visibility:hidden}</style>"],
  layout: ["</style>", "#paper .set{min-width:70rem}</style>"],
  jump: ["#paper{position:relative;", "#paper{"],
  axe: ["--dim:#5d5a53", "--dim:#b5b2ab"],
  console: ["</body>", '<script>setTimeout(() => { throw Error("a fault on purpose"); });</script></body>'],
};
