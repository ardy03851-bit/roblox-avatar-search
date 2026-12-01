import { mountViewer } from "./viewer.js?v=6";

// roproxy mirrors Roblox's public web APIs with CORS enabled for static pages.
const API = (s) => `https://${s}.roproxy.com`;
const $ = (id) => document.getElementById(id);
const form = $("form"), q = $("q"), statusEl = $("status"), results = $("results");
const overlay = $("overlay"), info = $("info"), renderImg = $("render"), viewerEl = $("viewer");
let viewer = null;

const cache = new Map();
const j = async (url, tries = 4) => {
  if (cache.has(url)) return cache.get(url);
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url);
    if (r.status === 429 && i < tries - 1) { await new Promise((s) => setTimeout(s, 700 * (i + 1) + Math.random() * 400)); continue; }
    if (!r.ok) throw new Error(r.status === 429 ? "Rate limited. Try again shortly." : `Request failed (${r.status})`);
    const d = await r.json(); cache.set(url, d); return d;
  }
};
const setStatus = (m, e) => { statusEl.textContent = m; statusEl.className = e ? "err" : ""; };
const IMG = { friends: "friends", heart: "followers", follow: "following", cal: "calendar", id: "id", cube: "cube", user: "user" };
const icon = (n, c = "ico") => IMG[n] ? `<img class="${c}" src="icons/${IMG[n]}.png" alt="">` : `<svg class="${c}"><use href="#i-${n}"/></svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = (n) => n == null ? "-" : n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, "") + "K" : String(n);

async function thumbs(ids, kind = "avatar-headshot", size = "150x150") {
  const d = await j(`${API("thumbnails")}/v1/users/${kind}?userIds=${ids.join(",")}&size=${size}&format=Png&isCircular=false`);
  return Object.fromEntries(d.data.map((x) => [x.targetId, x.imageUrl]));
}

async function search(name) {
  setStatus("Searching..."); results.innerHTML = "";
  try {
    const { data: users } = await j(`${API("users")}/v1/users/search?keyword=${encodeURIComponent(name)}&limit=10`);
    if (!users.length) return setStatus(`No users found for "${name}".`, true);
    const imgs = await thumbs(users.map((u) => u.id), "avatar", "420x420");
    users.forEach((u, i) => {
      const c = document.createElement("button");
      c.className = "card glass"; c.style.animationDelay = i * 45 + "ms";
      c.innerHTML = `<div class="av"><img src="${esc(imgs[u.id] || "")}" alt="${esc(u.name)} avatar" loading="lazy" onerror="this.style.visibility='hidden'"></div>
        <h3>${esc(u.displayName || u.name)}${u.hasVerifiedBadge ? icon("check", "ico sm") : ""}</h3><small>@${esc(u.name)}</small>`;
      c.onclick = () => openUser(u, imgs[u.id]);
      results.appendChild(c);
    });
    setStatus("");
  } catch (e) { setStatus(e.message || "Something went wrong.", true); }
}

function accountAge(d) {
  const ms = Date.now() - new Date(d); const y = Math.floor(ms / 31557600000), m = Math.floor((ms % 31557600000) / 2629800000);
  return y ? `${y}y ${m}m` : `${m}m`;
}

async function openUser(u, img) {
  overlay.hidden = false; document.body.style.overflow = "hidden";
  renderImg.src = img || ""; setView("3d");
  info.innerHTML = `<p class="skeleton">Loading profile...</p>`;
  $("hint").textContent = "Loading 3D model...";
  const id = u.id;
  const safe = (p) => p.catch(() => null);
  const [detail, fr, fo, fg, av, big] = await Promise.all([
    safe(j(`${API("users")}/v1/users/${id}`)),
    safe(j(`${API("friends")}/v1/users/${id}/friends/count`)),
    safe(j(`${API("friends")}/v1/users/${id}/followers/count`)),
    safe(j(`${API("friends")}/v1/users/${id}/followings/count`)),
    safe(j(`${API("avatar")}/v1/users/${id}/avatar`)),
    safe(thumbs([id], "avatar", "420x420")),
  ]);
  if (big?.[id]) renderImg.src = big[id];
  const d = detail || u;
  const joined = d.created ? new Date(d.created) : null;
  const items = (av?.assets || []).map((a) => a.name);
  info.innerHTML = `
    <div><h2 class="name">${esc(d.displayName || d.name)}${d.hasVerifiedBadge ? icon("check") : ""}</h2><p class="handle">@${esc(d.name)}</p></div>
    <div class="stats">
      <div class="stat">${icon("friends")}<b>${fmt(fr?.count)}</b><span>Friends</span></div>
      <div class="stat">${icon("heart")}<b>${fmt(fo?.count)}</b><span>Followers</span></div>
      <div class="stat">${icon("follow")}<b>${fmt(fg?.count)}</b><span>Following</span></div>
    </div>
    <div class="rows">
      <div class="row">${icon("id")}<em>User ID</em><span>${id}</span><button id="copy">Copy</button></div>
      ${joined ? `<div class="row">${icon("cal")}<em>Joined</em><span>${joined.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} (${accountAge(d.created)})</span></div>` : ""}
      ${av ? `<div class="row">${icon("cube")}<em>Avatar type</em><span>${esc(av.playerAvatarType)}</span></div>` : ""}
      ${d.isBanned ? `<div class="row">${icon("user")}<em>Status</em><span>Banned</span></div>` : ""}
    </div>
    ${d.description ? `<div><h4>About</h4><p class="about">${esc(d.description)}</p></div>` : ""}
    ${items.length ? `<div><h4>Wearing</h4><div class="chips">${items.map((n) => `<span class="chip">${esc(n)}</span>`).join("")}</div></div>` : ""}`;
  const cp = $("copy"); if (cp) cp.onclick = () => { navigator.clipboard?.writeText(String(id)); cp.textContent = "Copied"; };
  const hint = $("hint");
  if (viewer && av) {
    hint.textContent = "Building 3D avatar...";
    const st = await viewer.load(av, (d, t) => (hint.textContent = `Loading avatar items ${Math.min(d, t)}/${t}...`));
    if (st) hint.textContent = st.ok < st.total ? `Drag to rotate. ${st.ok} of ${st.total} items could be loaded (the rest are restricted by Roblox).` : "Drag to rotate, scroll to zoom";
  } else hint.textContent = "Avatar data unavailable";
}

function setView(v) {
  document.querySelectorAll(".tab").forEach((t) => t.classList.toggle("active", t.dataset.view === v));
  viewerEl.hidden = v !== "3d"; renderImg.hidden = v === "3d"; $("hint").hidden = v !== "3d";
  if (v === "3d") { if (!viewer) viewer = mountViewer(viewerEl); viewer.resize(); }
}
document.querySelectorAll(".tab").forEach((t) => (t.onclick = () => setView(t.dataset.view)));
function closeModal() { overlay.hidden = true; document.body.style.overflow = ""; viewer?.clear(); }
$("close").onclick = closeModal;
overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) closeModal(); });
addEventListener("keydown", (e) => { if (e.key === "Escape" && !overlay.hidden) closeModal(); });
form.addEventListener("submit", (e) => { e.preventDefault(); const v = q.value.trim(); if (v) search(v); });
