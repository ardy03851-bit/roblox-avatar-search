// roproxy mirrors Roblox's public APIs with CORS enabled, so they work from a static page.
const USERS = "https://users.roproxy.com";
const THUMBS = "https://thumbnails.roproxy.com";
const form = document.getElementById("form"),
  q = document.getElementById("q"),
  status = document.getElementById("status"),
  results = document.getElementById("results");

function setStatus(msg, err) { status.textContent = msg; status.className = err ? "err" : ""; }

async function avatars(ids) {
  const url = `${THUMBS}/v1/users/avatar?userIds=${ids.join(",")}&size=420x420&format=Png&isCircular=false`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("Avatar request failed");
  const map = {};
  (await r.json()).data.forEach(d => map[d.targetId] = d.imageUrl);
  return map;
}

async function search(name) {
  setStatus("Searching...");
  results.innerHTML = "";
  try {
    const r = await fetch(`${USERS}/v1/users/search?keyword=${encodeURIComponent(name)}&limit=10`);
    if (!r.ok) throw new Error(r.status === 429 ? "Rate limited, try again in a moment." : "Search failed.");
    const users = (await r.json()).data;
    if (!users.length) return setStatus(`No users found for "${name}".`, true);
    const imgs = await avatars(users.map(u => u.id));
    users.forEach(u => {
      const c = document.createElement("div");
      c.className = "card";
      const img = document.createElement("img");
      img.src = imgs[u.id] || ""; img.alt = `${u.name} avatar`;
      const h = document.createElement("h3"); h.textContent = u.displayName || u.name;
      const s = document.createElement("small"); s.textContent = "@" + u.name;
      const a = document.createElement("a");
      a.href = `https://www.roblox.com/users/${u.id}/profile`; a.target = "_blank"; a.rel = "noopener";
      a.textContent = "View profile";
      c.append(img, h, s, a);
      results.appendChild(c);
    });
    setStatus(`${users.length} result${users.length > 1 ? "s" : ""}.`);
  } catch (e) { setStatus(e.message || "Something went wrong.", true); }
}

form.addEventListener("submit", e => { e.preventDefault(); const v = q.value.trim(); if (v) search(v); });
