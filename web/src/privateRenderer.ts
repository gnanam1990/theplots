// Keep the OpenUI development inspector from auto-mounting, so the page loads no CDN scripts.
// Imported before @openuidev/react-lang.
Reflect.set(globalThis, Symbol.for("openui.devtools.autoMount"), true);

export {};
