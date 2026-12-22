export type StatusPageInput = {
  origin: string;
  authConfigured: boolean;
  storageConfigured: boolean;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function checkRow(label: string, ok: boolean, yes: string, no: string): string {
  return `<li>${label}<b class=${ok ? "g" : "a"}>${ok ? yes : no}</b></li>`;
}

export function renderStatusPage(input: StatusPageInput): string {
  const { authConfigured, storageConfigured } = input;
  const ready = authConfigured && storageConfigured;
  const origin = escapeHtml(input.origin);
  const sub = ready
    ? "Self-hosted encrypted sync backend is ready to connect."
    : "Action needed before connecting your devices.";
  const checks =
    checkRow("Worker Access Key (AUTH_VALUE)", authConfigured, "Configured", "Missing") +
    checkRow("R2 Storage (SNAPSHOTS)", storageConfigured, "Bound", "Not bound");

  return [
    "<!doctype html><html lang=en><head><meta charset=utf-8>",
    "<meta name=viewport content=\"width=device-width,initial-scale=1\">",
    "<title>Vibe Prompt Worker · Sync Status</title><style>",
    ":root{color-scheme:light dark;--b:#eef4fc;--c:#fff;--d:#d7e1ef;--k:#1d293b;--m:#5b6b82;",
    "--l:#2b67c0;--g:#166534;--e:#dcfce7;--a:#92400e;--w:#fef3c7}",
    "@media(prefers-color-scheme:dark){:root{--b:#0d1320;--c:#1c2535;--d:#2e3b52;",
    "--k:#edf2fa;--m:#8f9eb5;--l:#7cb1ff;--g:#86efac;--e:#133524;--a:#fcd34d;--w:#3b290c}}",
    "*{box-sizing:border-box}body,h1,ul,ol{margin:0}",
    "body{min-height:100svh;display:grid;place-items:center;padding:20px 16px;",
    "background:linear-gradient(var(--b),var(--c));color:var(--k);",
    "font:15px/1.5 system-ui,sans-serif}",
    "main,ul li,.p,code{border:1px solid var(--d)}",
    "main{width:100%;max-width:480px;padding:24px;border-radius:20px;background:var(--c);",
    "box-shadow:0 14px 32px #162a5018}",
    ".h,ul li,.u,nav{display:flex;gap:10px}.h,ul li,.u,nav,b{align-items:center}",
    ".h,ul li{justify-content:space-between}h1{font-size:1.2rem}h2{margin:18px 0 8px}",
    "h2,ul li,ol{font-size:.9rem}.p,code{font:12px/1.3 ui-monospace,monospace}",
    ".p,b{border-radius:99px}.p{padding:4px 9px;color:var(--l);font-weight:600}",
    ".s{margin:8px 0 16px;color:var(--m)}ul,ol{display:grid;gap:7px}ul{list-style:none;padding:0}",
    "ul li,code,button{border-radius:10px;padding:9px 12px}",
    "b{display:inline-flex;gap:6px;padding:3px 9px;font-size:.78rem}b,button{flex:none}",
    "b:before{content:\"\";width:7px;height:7px;border-radius:9px;background:currentColor}",
    ".g{color:var(--g);background:var(--e)}.a{color:var(--a);background:var(--w)}",
    ".u{margin-top:14px}code{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;",
    "white-space:nowrap;background:var(--b)}button{cursor:pointer;border:0;background:var(--k);",
    "color:var(--c);font:600 13px/1.2 inherit}",
    ":is(button,a):focus-visible{outline:2px solid var(--l);outline-offset:2px}",
    "#m,footer{font-size:.8rem;color:var(--m)}#m{margin:6px 0 0;min-height:1em}",
    "ol{padding-left:18px}footer{margin-top:16px;padding-top:12px;border-top:1px solid var(--d)}",
    "nav{margin-bottom:5px}a{color:var(--l)}</style></head><body><main>",
    "<div class=h><h1>Vibe Prompt Worker</h1><span class=p>Protocol v2</span></div>",
    `<p class=s>${sub}</p><ul>${checks}</ul>`,
    `<div class=u><code id=u>${origin}</code>`,
    "<button id=c type=button>Copy Worker URL</button></div>",
    "<p id=m aria-live=polite></p><h2>Connect Mac &amp; Android</h2><ol>",
    "<li>Paste this Worker URL into Vibe Prompt on macOS or Android.</li>",
    "<li>Enter your AUTH_VALUE as the Worker Access Key (or scan the pairing QR from macOS).</li>",
    "<li>Set the same Encryption Password on every device, then run Sync now.</li></ol>",
    "<footer><nav><a href=/v2/health>Health JSON (/v2/health)</a>",
    "<a href=https://github.com/occcat/vibe-prompt-worker target=_blank rel=noopener>",
    "Source on GitHub</a></nav>",
    "End-to-end encrypted before upload · Zero plaintext stored</footer></main><script>",
    "(()=>{let t,f=i=>document.getElementById(i),b=f('c'),u=f('u'),m=f('m'),d=b.textContent,",
    "o=location.origin,v=o&&o!='null'?o:u.textContent;u.textContent=v;b.onclick=()=>{",
    "let k=()=>{b.textContent='Copied URL';m.textContent='';clearTimeout(t);",
    "t=setTimeout(()=>b.textContent=d,1800)},e=()=>m.textContent='Copy the address bar URL.';",
    "navigator.clipboard?.writeText(v).then(k,e)??e()}})()</script></body></html>",
  ].join("");
}
